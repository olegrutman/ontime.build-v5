"""Non-destructive Sasha presenter for real-screen recordings; no app writes."""
import argparse
import colorsys
import json
import math
from pathlib import Path
import re
import subprocess
import tempfile
import urllib.request

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageSequence

ROOT = Path(__file__).resolve().parents[2]
ASSETS = Path(__file__).parent / "assets"


def token(name):
    css = (ROOT / "src/index.css").read_text()
    match = re.search(r"--" + re.escape(name) + r":\s*(\d+)\s+(\d+)%\s+(\d+)%;", css)
    if not match:
        raise ValueError(f"Missing semantic color: {name}")
    h, s, light = map(int, match.groups())
    return tuple(round(v * 255) for v in colorsys.hls_to_rgb(h / 360, light / 100, s / 100))


def sprite_frames(path, max_width, max_height):
    source = Image.open(path)
    frames, times = [], []
    # One common crop preserves the original animation's movement and scale.
    originals = [frame.convert("RGBA") for frame in ImageSequence.Iterator(source)]
    boxes = [im.getbbox() for im in originals if im.getbbox()]
    crop = (min(b[0] for b in boxes), min(b[1] for b in boxes),
            max(b[2] for b in boxes), max(b[3] for b in boxes))
    for index, im in enumerate(originals):
        source.seek(index)
        times.append(max(0.02, source.info.get("duration", 100) / 1000))
        im = im.crop(crop)
        im.thumbnail((max_width, max_height), Image.Resampling.LANCZOS)
        frames.append(np.asarray(im))
    return frames, times


def animation_frame(sprite, elapsed):
    frames, durations = sprite
    t = elapsed % sum(durations)
    for frame, duration in zip(frames, durations):
        if t < duration:
            return frame
        t -= duration
    return frames[-1]


def composite(canvas, rgba, x, y):
    h, w = rgba.shape[:2]
    x, y = int(x), int(y)
    if x < 0 or y < 0 or x + w > canvas.shape[1] or y + h > canvas.shape[0]:
        raise ValueError("Sasha would be clipped")
    alpha = rgba[:, :, 3:4].astype(np.float32) / 255
    canvas[y:y+h, x:x+w] = (rgba[:, :, :3][:, :, ::-1] * alpha +
                                  canvas[y:y+h, x:x+w] * (1-alpha)).astype(np.uint8)


def font(size):
    paths = [ROOT / "node_modules/@fontsource/dm-sans/files/dm-sans-latin-600-normal.woff",
             Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")]
    for path in paths:
        if path.exists():
            try:
                return ImageFont.truetype(str(path), size)
            except OSError:
                pass
    return ImageFont.load_default()


def find_pointer(frame, previous):
    mask = cv2.inRange(cv2.cvtColor(frame, cv2.COLOR_BGR2HSV),
                       (16, 155, 200), (37, 255, 255))
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    candidates = []
    for contour in contours:
        x, y, w, h = cv2.boundingRect(contour)
        # Exclude the sidebar's numbered badges and caption text.
        if not (14 <= w <= 35 and 14 <= h <= 35 and 0.75 < w/h < 1.33):
            continue
        if x < 200 or y < 60 or y > frame.shape[0] - 160:
            continue
        area = cv2.contourArea(contour)
        if area < 0.15 * w * h:
            continue
        candidates.append((x+w/2, y+h/2))
    return min(candidates, key=lambda p: math.dist(p, previous)) if candidates else previous


def render(args):
    if args.input.resolve() == args.output.resolve():
        raise ValueError("Never overwrite the original recording")
    capture = cv2.VideoCapture(str(args.input))
    if not capture.isOpened():
        raise ValueError("Cannot open recording")
    fps = capture.get(cv2.CAP_PROP_FPS)
    width, height = (int(capture.get(key)) for key in [cv2.CAP_PROP_FRAME_WIDTH, cv2.CAP_PROP_FRAME_HEIGHT])
    lane = 240
    navy, white, amber, muted = [token(n) for n in ["navy", "navy-fg", "primary", "navy-fg-muted"]]
    panel = Image.new("RGB", (lane, height), navy)
    draw = ImageDraw.Draw(panel)
    draw.text((24, 34), "ONTIME.BUILD", font=font(18), fill=amber)
    draw.text((24, 77), "Sasha", font=font(34), fill=white)
    draw.text((24, 127), "Your invoice guide", font=font(17), fill=muted)
    draw.line((24, 167, lane-24, 167), fill=token("navy-line"), width=1)
    draw.text((24, height-165), "Follow the", font=font(18), fill=white)
    draw.text((24, height-137), "highlighted control", font=font(18), fill=white)
    draw.text((24, height-70), "REAL APP SCREENS", font=font(12), fill=muted)
    panel_bgr = np.asarray(panel)[:, :, ::-1]
    cues = json.loads(args.cues.read_text()) if args.cues else []
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="sasha-render-") as temporary:
        temp = Path(temporary)
        sprites = {}
        for name in ["up", "right", "left", "down", "walk", "jump"]:
            pointer_file = ASSETS / f"{name}.asset.json"
            pointer = json.loads(pointer_file.read_text())
            dest = temp / name
            if pointer["url"].startswith("/"):
                subprocess.run(["lovable-assets", "get", "--file", str(pointer_file),
                                "--output", str(dest)], check=True, stdout=subprocess.DEVNULL)
            else:
                urllib.request.urlretrieve(pointer["url"], dest)
            sprites[name] = sprite_frames(dest, lane-38, 330)
        silent = temp / "presenter.mp4"
        command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo",
                   "-pix_fmt", "bgr24", "-s", f"{width+lane}x{height}", "-r", str(fps),
                   "-i", "pipe:0", "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "20",
                   "-threads", "2", "-pix_fmt", "yuv420p", str(silent)]
        process = subprocess.Popen(command, stdin=subprocess.PIPE)
        if process.stdin is None:
            raise RuntimeError("Video encoder unavailable")
        index, previous, pose, move_start = 0, (width/2, height/2), "left", 0.0
        try:
            while True:
                ok, frame = capture.read()
                if not ok:
                    break
                elapsed = index / fps
                if index % 5 == 0:
                    target = find_pointer(frame, previous)
                    pose = "up" if target[1] < height*0.36 else "down" if target[1] > height*0.66 else "left"
                    if math.dist(target, previous) > 120:
                        move_start = elapsed
                    previous = target
                cue_time = max((cue["time"] for cue in cues if cue["time"] <= elapsed), default=move_start)
                phase_start = max(cue_time, move_start)
                celebrating = args.celebration_start is not None and elapsed >= args.celebration_start
                walking = elapsed < 3 or elapsed-phase_start < 0.9
                selected = "jump" if celebrating else "walk" if walking else "right" if elapsed < 6 else pose
                sprite = animation_frame(sprites[selected], elapsed-phase_start)
                canvas = np.empty((height, width+lane, 3), dtype=np.uint8)
                canvas[:, :width] = frame
                canvas[:, width:] = panel_bgr
                x = width + (lane-sprite.shape[1])/2
                if walking:
                    x += 8 * math.sin(elapsed*2)
                composite(canvas, sprite, x, 230+(330-sprite.shape[0]))
                process.stdin.write(canvas.tobytes())
                index += 1
        finally:
            capture.release()
            process.stdin.close()
        if process.wait() != 0:
            raise RuntimeError("Video encoding failed")
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(silent),
                        "-i", str(args.input), "-map", "0:v:0", "-map", "1:a?", "-c:v", "copy",
                        "-c:a", "aac", "-movflags", "+faststart", str(args.output)], check=True)
        print(json.dumps({"output": str(args.output), "frames": index, "fps": fps,
                          "duration": index/fps, "original_screen": [width, height],
                          "presented_size": [width+lane, height], "app_writes": 0}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--cues", type=Path)
    parser.add_argument("--celebration-start", type=float)
    render(parser.parse_args())