# YOLOv8 Custom Device Training Guide — WellStat CBP

This guide walks through training a custom YOLOv8 model to detect WellStat
IAQ sensor devices from CCTV/camera footage, and wiring the trained model
into the existing `vision/yolo_counter.py` pipeline alongside person
detection.

---

## Overview

Right now, `yolo_counter.py` uses the stock `yolov8n.pt` model, which is
trained on the COCO dataset and only knows about generic objects like
"person," "chair," "laptop," etc. It has no idea what a WellStat IAQ device
looks like — because IAQ devices are not a COCO class.

To make the platform detect our own hardware automatically, we need to
train a **custom object detection model** on photos of the actual IAQ
device, using the same YOLOv8 architecture. Once trained, this custom model
can run either on its own, or side-by-side with the stock person-detection
model.

**End result:** point any camera (or the existing sample video) at a room,
and the system automatically detects and draws a bounding box around every
IAQ device it can see — no manual tagging, no floor plan lookup. Combined
with the existing person-counting pipeline, this gives WellStat a single
camera feed that reports both "how many people are in this room" and "how
many/which IAQ devices are visible and where."

---

## What You Need

- **50–100 photos of the IAQ device.** More is better, but 50 is a workable
  minimum for a proof-of-concept model. Photos should vary across:
  - Different **angles** (front, side, angled from above/below)
  - Different **distances** (close-up, medium, far — as a CCTV camera would
    actually see it mounted on a wall or ceiling)
  - Different **lighting** conditions (bright office lighting, dim/evening,
    near a window with glare)
  - **With and without people nearby** — so the model learns to recognise
    the device even when partially occluded by a person walking past, a
    hand near it, or someone standing in front of it
- A **free Roboflow account** — sign up at [roboflow.com](https://roboflow.com)
- **Python 3.x** with `ultralytics` installed (`pip install ultralytics`)
- A machine with a reasonably modern CPU (GPU optional — a GPU makes
  training much faster, but 50 epochs on CPU is still workable for a
  small single-class dataset)

**Time estimate:**
| Task | Time |
|---|---|
| Photo collection | 1–2 hours |
| Labelling in Roboflow | 1–2 hours |
| Training | 20–30 minutes |

---

## Step 1 — Collect Device Photos

1. Use a phone camera or the same CCTV camera that will be used in
   production, if possible — training on photos similar to the deployment
   camera's quality/angle gives better real-world results.
2. Photograph the **entire IAQ device housing**, not just a close-up of the
   label or a single sensor port. The bounding box you'll draw later should
   capture the whole physical unit.
3. **Minimum photo requirements:**
   - At least 50 photos total (aim for 80–100 if you have time)
   - At least 4–5 distinct angles represented across the set
   - At least 3 distinct distances (near/medium/far)
   - A mix of lighting conditions — don't shoot all 50 photos under the
     same office light
   - At least 10–15 photos where a person is partially in frame near the
     device, to teach the model the device still counts even when partially
     blocked
4. **How to vary conditions for robust detection:**
   - Move around the room/building — different rooms, different wall
     colours and backgrounds, so the model doesn't accidentally learn "wall
     colour" as a feature instead of "device shape"
   - Take some photos slightly blurred/motion-blurred, since CCTV footage is
     rarely as crisp as a still photo
   - Include a few photos where the device is at the edge of the frame, not
     just centred
5. Save all photos in a single folder, e.g. `D:\2026\Wellstat\CBP\training\raw_photos\`,
   as `.jpg` or `.png`.

---

## Step 2 — Create Roboflow Project

1. Go to [roboflow.com](https://roboflow.com) and sign up for a free account
   (the free tier is sufficient for this dataset size).
2. Click **Create New Project**.
3. Choose project type: **Object Detection**.
4. Set:
   - **Project name:** `WellStat-IAQ-Device`
   - **Class name (annotation group):** `IAQ_DEVICE`
5. Click **Create Public/Private Project** (private is fine, and keeps the
   dataset restricted to your account).

---

## Step 3 — Upload and Label Images

1. On the project's **Upload** page, drag in all the photos collected in
   Step 1 (all 50–100 at once is fine — Roboflow accepts bulk upload).
2. Click **Save and Continue** to move into the annotation/labelling tool.
3. **Drawing bounding boxes:**
   - Open each image in the annotation tool.
   - Draw a tight rectangle around the entire visible extent of the device
     — as close to the physical edges as possible, without cutting off part
     of the housing.
   - Assign the box the class `IAQ_DEVICE` (Roboflow will remember this
     class after the first image, so subsequent boxes default to it).
   - If a photo shows the device partially occluded by a person or object,
     still box the *visible* portion — don't skip the image.
4. **Tips for good labelling:**
   - Be consistent — always box the whole unit, not just a corner or logo
   - Don't leave large empty margins inside the box; a loose box teaches the
     model imprecise edges
   - If the device appears twice in one photo, box it twice
   - Double-check every image before moving to the next — mislabeled boxes
     are the #1 cause of poor training results
5. Once every image has at least one box, click **Generate** to create a
   dataset version.
6. On the **Generate** screen, add **augmentation**:
   - Enable **Flip** (horizontal)
   - Enable **Rotation** (small range, e.g. ±15°)
   - Enable **Brightness** variation
   - These augmentations synthetically multiply your training data and make
     the model more robust to real-world camera conditions, without needing
     more raw photos.
7. Click **Create**, then on the **Export** screen choose:
   - **Format:** `YOLOv8`
   - **Download** as a `.zip` file (choose "download zip to computer," not
     the code-snippet/API option, unless you prefer to script the download)
8. Save the downloaded file as `dataset.zip`.

---

## Step 4 — Prepare Training

1. Create the training folder structure if it doesn't already exist:
   ```
   D:\2026\Wellstat\CBP\training\
   D:\2026\Wellstat\CBP\training\dataset\
   ```
2. Unzip `dataset.zip` directly into `D:\2026\Wellstat\CBP\training\dataset\`.

3. **Expected folder structure after unzip:**
   ```
   D:\2026\Wellstat\CBP\training\dataset\
   ├── data.yaml
   ├── train\
   │   ├── images\
   │   └── labels\
   ├── valid\
   │   ├── images\
   │   └── labels\
   └── test\           (optional — Roboflow includes this if you set aside a test split)
       ├── images\
       └── labels\
   ```
   - `data.yaml` tells YOLO where the train/validation images live and lists
     the class names (it should contain `names: ['IAQ_DEVICE']`).
   - `images\` folders hold the `.jpg`/`.png` files.
   - `labels\` folders hold one `.txt` file per image, with the bounding
     box coordinates in YOLO format.

If `data.yaml` references relative paths that don't match this exact
folder layout, open it in a text editor and fix the `train:`/`val:` paths
to point at the correct `train/images` and `valid/images` folders.

---

## Step 5 — Run Training

From a terminal, run:

```
cd D:\2026\Wellstat\CBP
yolo train model=yolov8n.pt data=training\dataset\data.yaml epochs=50 imgsz=640 batch=8 project=training name=daq_device
```

**Parameter explanation:**
| Parameter | Meaning |
|---|---|
| `model=yolov8n.pt` | Start from the pretrained YOLOv8-nano weights (fastest, smallest model — good for a POC) rather than training from scratch |
| `data=training\dataset\data.yaml` | Path to the dataset config generated by Roboflow, listing classes and image locations |
| `epochs=50` | Number of full passes over the training data. 50 is a reasonable starting point for a single-class, ~100-image dataset |
| `imgsz=640` | Resize all training images to 640×640 pixels — YOLOv8's standard input size, balancing accuracy and speed |
| `batch=8` | Number of images processed per training step. 8 is safe for most CPUs/modest GPUs; lower it to 4 if you run out of memory |
| `project=training` | Root output folder for training runs |
| `name=daq_device` | Names this specific run's subfolder (so results land in `training\daq_device\`) |

**Expected output during training:**
- The console prints one line per epoch, showing loss values (box loss,
  class loss) decreasing over time, along with validation metrics like
  `mAP50` (mean average precision at 50% overlap) — this number should
  trend upward as training progresses, ideally into the 0.7–0.95+ range for
  a clean, well-labelled dataset by the final epochs.
- Training on CPU with this dataset size and epoch count typically takes
  somewhere between 15 minutes and a couple of hours depending on hardware
  — the 20–30 minute estimate above assumes a GPU or a fast modern CPU.

**Where the trained model is saved:**
```
D:\2026\Wellstat\CBP\training\daq_device\weights\best.pt
D:\2026\Wellstat\CBP\training\daq_device\weights\last.pt
```
- `best.pt` — the checkpoint with the best validation performance across all
  epochs. **This is the file you want to use going forward.**
- `last.pt` — the checkpoint from the final epoch (useful mainly for
  resuming training later).

A `results.png` and `confusion_matrix.png` will also be saved in
`training\daq_device\` — worth a quick look to sanity-check the model
before deploying it.

---

## Step 6 — Test the Trained Model

Create `training\test_model.py`:

```python
"""
test_model.py
=============
Loads the custom-trained IAQ_DEVICE model (best.pt) and runs it on a
test image or video, saving the output with bounding boxes drawn.

Usage:
  python training\test_model.py --source path\to\test_image.jpg
  python training\test_model.py --source path\to\test_video.mp4
  python training\test_model.py --source ..\sample_video.mp4 --model training\daq_device\weights\best.pt
"""

import argparse
import os
from ultralytics import YOLO


def parse_args():
    parser = argparse.ArgumentParser(description="Test the custom IAQ_DEVICE YOLOv8 model.")
    parser.add_argument(
        "--source",
        required=True,
        help="Path to a test image or video file.",
    )
    parser.add_argument(
        "--model",
        default=os.path.join("training", "daq_device", "weights", "best.pt"),
        help="Path to the trained model weights (default: training/daq_device/weights/best.pt).",
    )
    parser.add_argument(
        "--confidence",
        type=float,
        default=0.35,
        help="Minimum detection confidence to draw a box (default: 0.35).",
    )
    parser.add_argument(
        "--output",
        default=os.path.join("training", "test_output"),
        help="Folder to save annotated output into (default: training/test_output).",
    )
    return parser.parse_args()


def main():
    args = parse_args()

    if not os.path.exists(args.model):
        print(f"[error] Model weights not found at: {args.model}")
        print("        Make sure training finished and produced best.pt.")
        return

    if not os.path.exists(args.source):
        print(f"[error] Test source not found at: {args.source}")
        return

    print(f"[info] Loading model: {args.model}")
    model = YOLO(args.model)

    print(f"[info] Running inference on: {args.source}")
    results = model.predict(
        source=args.source,
        conf=args.confidence,
        save=True,
        project=args.output,
        name="run",
        exist_ok=True,
    )

    detections_total = sum(len(r.boxes) for r in results if r.boxes is not None)
    print(f"[info] Total IAQ_DEVICE detections across all frames: {detections_total}")
    print(f"[info] Annotated output saved under: {os.path.join(args.output, 'run')}")


if __name__ == "__main__":
    main()
```

Run it against a still photo first (fastest way to sanity-check the model
before testing on video):

```
cd D:\2026\Wellstat\CBP
python training\test_model.py --source training\dataset\test\images\some_test_photo.jpg
```

Then try it on the existing sample video:

```
python training\test_model.py --source sample_video.mp4
```

The annotated output (image or video, with `IAQ_DEVICE` boxes drawn) will
be saved under `training\test_output\run\`.

---

## Step 7 — Integrate with WellStat CBP

1. **Where to copy `best.pt`:**
   Copy the trained weights into the `vision\` folder so the running app
   doesn't depend on the `training\` folder staying in place:
   ```
   copy training\daq_device\weights\best.pt vision\iaq_device_model.pt
   ```

2. **How to modify `vision\yolo_counter.py` to use it:**
   `yolo_counter.py` currently loads a single model (`yolov8n.pt`) and
   counts only COCO class `0` ("person") via `count_people_in_frame()` and
   `YOLO_PERSON_CLASS_ID = 0`. To add device detection, load a **second**
   model alongside the existing one, since the custom `IAQ_DEVICE` model was
   trained separately from the stock person model:

   - Near the top of the file, add a second default model constant:
     ```python
     DEFAULT_DEVICE_MODEL = os.path.join("vision", "iaq_device_model.pt")
     ```
   - In `try_load_yolo()` (or a new `try_load_device_model()` following the
     same try/except pattern), load the second model the same defensive way
     so a missing/broken device model doesn't crash person counting:
     ```python
     def try_load_device_model(model_path):
         try:
             from ultralytics import YOLO
             return YOLO(model_path), None
         except Exception as exc:
             return None, str(exc)
     ```
   - Add a `count_devices_in_frame(device_model, frame, confidence)` function
     mirroring `count_people_in_frame()`, but iterating over all boxes
     returned by the device model (since it's single-class, every box IS an
     `IAQ_DEVICE` — no class-ID filtering needed):
     ```python
     def count_devices_in_frame(device_model, frame, confidence):
         results = device_model.predict(frame, verbose=False, conf=confidence)
         boxes = []
         for result in results:
             if result.boxes is not None:
                 boxes.extend(result.boxes.xyxy.tolist())
         return len(boxes), boxes
     ```
   - Inside `process_video_with_yolo()`, call both counters on each sampled
     frame and add the device count/boxes into `build_sample_record()`.

3. **How to add `IAQ_DEVICE` as a second detection class alongside person
   detection:**
   - Extend `build_sample_record()` to also accept `device_count` (and
     optionally device box coordinates) so `footfall_results.json` carries
     both signals per sample:
     ```python
     def build_sample_record(timestamp, person_count, frame_index, zone, device_count=0):
         return {
             "timestamp": timestamp.strftime("%Y-%m-%d %H:%M"),
             "person_count": int(person_count),
             "device_count": int(device_count),
             "frame": int(frame_index),
             "zone": zone,
         }
     ```
   - This keeps the existing `person_count`/`zone`/`frame` schema fully
     backward-compatible with everything already reading
     `footfall_results.json` (the API's `/api/footfall/live` endpoint,
     dashboards, etc.) — `device_count` is simply a new field, defaulting to
     `0` for any code path that doesn't pass it.
   - Longer term, if you want a single unified model instead of two separate
     ones, you can re-train from scratch on a combined dataset containing
     both `person` and `IAQ_DEVICE` labelled images — but running two
     lightweight models side-by-side (as above) is the faster path for the
     POC and avoids having to re-label thousands of person examples.

---

## Troubleshooting

| Problem | Likely Cause | Fix |
|---|---|---|
| `ModuleNotFoundError: No module named 'ultralytics'` | Package not installed in the active Python environment | `pip install ultralytics` |
| `yolo` command not recognized in terminal | `ultralytics` CLI entry point not on PATH, or wrong virtual environment active | Run `python -m ultralytics train ...` instead, or activate the correct venv/conda environment |
| Training loss doesn't improve / mAP stays near 0 | Too few images, inconsistent/incorrect labelling, or wrong `data.yaml` paths | Re-check bounding boxes for accuracy, add more varied photos, confirm `data.yaml` `train:`/`val:` paths match the actual folder layout |
| `FileNotFoundError` referencing `data.yaml` or image folders | Dataset unzipped to the wrong location, or `data.yaml` uses paths relative to a different working directory | Confirm the exact folder structure in Step 4, and run the `yolo train` command from `D:\2026\Wellstat\CBP` as shown |
| Training runs out of memory (`CUDA out of memory` or system freeze) | `batch` size too high for available GPU/RAM | Lower `batch=8` to `batch=4` or `batch=2` |
| Model detects false positives on things that aren't the device | Not enough negative/varied background training data | Add more photos with the device in different rooms/backgrounds, and a few "hard negative" photos of similar-looking objects (if any) with no bounding box |
| Model misses the device when a person is standing in front of it | Not enough occlusion examples in training data | Add more photos where a person partially blocks the device, as described in Step 1 |
| `best.pt` gives good results on training photos but poor results on live camera/video | Training/validation images too different from real deployment conditions (angle, distance, lighting) | Add more photos taken from the actual camera position and lighting that will be used in production, then re-train |
| Video playback in `test_model.py` runs but produces no visible boxes | Confidence threshold too high, or model overfit to a narrow set of conditions | Lower `--confidence` (e.g. to `0.2`) to check if detections exist just below the current threshold, then decide whether to retrain or accept a lower threshold |
| `RuntimeError: OpenCV could not open video file` | Video path incorrect, or codec not supported by the installed OpenCV build | Double-check the path is correct and relative to the current working directory; try converting the video to standard H.264 MP4 if it was recorded in an unusual codec |
