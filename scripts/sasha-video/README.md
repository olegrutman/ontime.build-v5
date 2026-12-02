# Sasha video presenter

Overlays the uploaded transparent Sasha poses and animated GIFs directly onto an existing real-screen recording, without opening the app or repeating financial actions. The original video dimensions remain unchanged: no extra side lane, border, or panel. Timestamped action cues position her measured fingertip beside the recorded cursor or active control. Sasha is hidden between mapped actions rather than pointing at unrelated space.

Requirements: Python 3, Pillow, numpy, opencv-python-headless, ffmpeg, ffprobe. Install missing Python dependencies with `python3 -m pip install Pillow numpy opencv-python-headless`.

```sh
python3 scripts/sasha-video/render.py --input recording.mp4 --output /tmp/presented.mp4
```

Asset pointers resolve through the project asset service and download only into temporary storage. It preserves the recording duration, frame rate and any audio. Sasha occupies at most 15% of the screen width and 30% of its height; the bottom 20% remains reserved for existing captions. Use `--cues cues.json` for verified action windows (`[{"time": 38, "end": 42, "target": [1176,381], "pose": "right"}]`). Coordinates are original recording pixels. Each fingertip aligns with a 24px gap along its pointing direction; another pose is selected if necessary to avoid clipping. No automatic cursor guessing is used in rendering. Never show a success celebration before the recorded successful endpoint.

The script does not access accounts, contracts, invoices or any application write endpoint. This change does not replace the in-app demo pages.

For the recorded contract invoice walkthrough, use `--cues scripts/sasha-video/invoice-overlay-cues.json`. Targets were mapped from the clean recording's cursor highlights and control bounds; the file includes creation, submission, approval and payment. The verified Paid endpoint permits `--celebration-start 215` on this recording only.