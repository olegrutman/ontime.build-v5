# Sasha video presenter

Adds the uploaded Sasha poses and animated GIFs to an existing real-screen recording, without opening the app or repeating financial actions. The original screen and captions remain full-size in a separate lane from the presenter.

Requirements: Python 3, Pillow, numpy, opencv-python-headless, ffmpeg, ffprobe. Install missing Python dependencies with `python3 -m pip install Pillow numpy opencv-python-headless`.

```sh
python3 scripts/sasha-video/render.py --input recording.mp4 --output /tmp/presented.mp4
```

Asset pointers resolve through the project asset service and download only into temporary storage. The renderer reads Ontime's semantic color tokens from global CSS. It preserves the recording duration, frame rate and any audio. Use `--cues cues.json` to provide timestamped step changes (`[{"time": 0, "step": 1}, ...]`), and `--celebration-start` for the timestamp of a verified successful endpoint. Without cues it uses introductory walking and directional pointing only. Never show a success celebration before the recorded successful endpoint.

The script does not access accounts, contracts, invoices or any application write endpoint. This change does not replace the in-app demo pages.