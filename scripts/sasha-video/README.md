# Sasha video presenter

Overlays the uploaded transparent Sasha poses and animated GIFs directly onto an existing real-screen recording, without opening the app or repeating financial actions. The original video dimensions remain unchanged: no extra side lane, border, or panel. Sasha normally stands at the lower right above the caption area and relocates when the highlighted control is near her.

Requirements: Python 3, Pillow, numpy, opencv-python-headless, ffmpeg, ffprobe. Install missing Python dependencies with `python3 -m pip install Pillow numpy opencv-python-headless`.

```sh
python3 scripts/sasha-video/render.py --input recording.mp4 --output /tmp/presented.mp4
```

Asset pointers resolve through the project asset service and download only into temporary storage. It preserves the recording duration, frame rate and any audio. Sasha occupies at most 15% of the screen width and 30% of its height; the bottom 20% remains reserved for existing captions. Use `--cues cues.json` to provide timestamped step changes (`[{"time": 0, "step": 1}, ...]`), and `--celebration-start` for the timestamp of a verified successful endpoint. Without cues it uses introductory walking and directional pointing only. Never show a success celebration before the recorded successful endpoint.

The script does not access accounts, contracts, invoices or any application write endpoint. This change does not replace the in-app demo pages.

For the recorded contract invoice walkthrough, use `--cues scripts/sasha-video/invoice-overlay-cues.json`. These verified scene timings move Sasha above the table while financial columns are visible. A cue may include `"corner": "top-right"` or `"bottom-right"`; pointer avoidance still applies. The verified Paid endpoint permits `--celebration-start 215` on this recording only.