"""Non-destructive Sasha presenter for real-screen recordings; no app writes."""
import argparse
import json
import math
from pathlib import Path
import subprocess
import tempfile
import urllib.request

import cv2
import numpy as np
from PIL import Image, ImageSequence

ROOT = Path(__file__).resolve().parents[2]
ASSETS = Path(__file__).parent / "assets"

# Fingertips measured on the common-cropped uploaded artwork (not sprite centers).
FINGERTIPS = {"left": (0.085, 0.270), "right": (0.860, 0.225),
              "up": (0.735, 0.070), "down": (0.770, 0.480)}


def action_at(cues, elapsed):
    return next((cue for cue in cues if cue["time"] <= elapsed < cue["end"]), None)


def pointing_position(width, height, sprites, target, preferred=None):
    """Align a measured finger ray with the target; never clamp away from it."""
    gap = 24
    for pose in dict.fromkeys([preferred, "left", "right", "up", "down"]):
        if pose not in FINGERTIPS:
            continue
        h, w = sprites[pose][0][0].shape[:2]
        fx, fy = FINGERTIPS[pose]
        dx, dy = {"left": (gap, 0), "right": (-gap, 0),
                  "up": (0, gap), "down": (0, -gap)}[pose]
        if pose == "down":
            # A bottom control can be below the existing caption band. Keep the
            # character above captions while preserving the exact pointing ray.
            dy = -max(gap, target[1]-(height*0.80-h+fy*h))
        x, y = round(target[0]+dx-fx*w), round(target[1]+dy-fy*h)
        if x >= 8 and y >= 8 and x+w <= width-8 and y+h <= height*0.80:
            return pose, x, y
    raise ValueError(f"No unclipped pointing pose for target {target}")


def overlay_position(width, height, sprite_width, sprite_height, target, prefer_top=False):
    """Keep Sasha inside the recording, above captions and away from its pointer."""
    margin = max(8, round(min(width, height) * 0.02))
    caption_space = round(height * 0.20)
    bottom = max(margin, height - caption_space - sprite_height)
    right = width - margin - sprite_width
    candidates = [(right, bottom), (right, margin + round(height * 0.08)),
                  (margin, bottom)]
    if prefer_top:
        candidates[0], candidates[1] = candidates[1], candidates[0]
    padding = max(32, round(min(width, height) * 0.06))
    for x, y in candidates:
        if not (x-padding <= target[0] <= x+sprite_width+padding and
                y-padding <= target[1] <= y+sprite_height+padding):
            return x, y
    return max(candidates, key=lambda p: math.dist(
        (p[0]+sprite_width/2, p[1]+sprite_height/2), target))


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
            sprites[name] = sprite_frames(dest, round(width*0.15), round(height*0.30))
        silent = temp / "presenter.mp4"
        command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo",
                   "-pix_fmt", "bgr24", "-s", f"{width}x{height}", "-r", str(fps),
                   "-i", "pipe:0", "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "20",
                   "-threads", "2", "-pix_fmt", "yuv420p", str(silent)]
        process = subprocess.Popen(command, stdin=subprocess.PIPE)
        if process.stdin is None:
            raise RuntimeError("Video encoder unavailable")
        index = 0
        try:
            while True:
                ok, frame = capture.read()
                if not ok:
                    break
                elapsed = index / fps
                celebrating = args.celebration_start is not None and elapsed >= args.celebration_start
                canvas = frame.copy()
                cue = action_at(cues, elapsed)
                if celebrating:
                    sprite = animation_frame(sprites["jump"], elapsed-args.celebration_start)
                    x, y = overlay_position(width, height, sprite.shape[1], sprite.shape[0], (640,400))
                    composite(canvas, sprite, x, y)
                elif cue:
                    selected, x, y = pointing_position(width, height, sprites, cue["target"], cue.get("pose"))
                    sprite = animation_frame(sprites[selected], elapsed-cue["time"])
                    composite(canvas, sprite, x, y)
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
                          "presented_size": [width, height], "app_writes": 0}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--cues", type=Path)
    parser.add_argument("--celebration-start", type=float)
    render(parser.parse_args())