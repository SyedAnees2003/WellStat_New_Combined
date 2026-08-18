"""
yolo_counter.py
================
WellStat Cognitive Building Platform (CBP) - POC
Footfall / people-counting from a local video file.

Pipeline:
  1. Read a video file frame-by-frame with OpenCV.
  2. Sample every Nth frame (default 30) for speed.
  3. Run YOLOv8 (ultralytics) person detection + counting on each sampled frame.
  4. Write per-sample results to vision/footfall_results.json.
  5. Print a summary (frames processed, peak count, average count).

Fallback:
  Python 3.14 + PyTorch can have compatibility issues (ultralytics depends on
  torch). If `torch`/`ultralytics` fails to import for ANY reason, this script
  automatically falls back to generating SYNTHETIC occupancy data in the exact
  same JSON schema, so downstream code (dashboards, ETL, etc.) never has to
  care which mode produced the file. A clear warning is printed either way.

Note on live cameras:
  A teammate already has an RTSP `CameraStream` / `CameraManager` reader
  (threaded, auto-reconnecting) for future live camera ingestion. That code
  is NOT used or duplicated here — this script only processes a local video
  file for now. When we move to live cameras, `CameraManager.get_frame(name)`
  can be substituted for the `cv2.VideoCapture(video_path)` frame source
  used below, and the same `process_frame_for_people_count()` /
  `build_sample_record()` logic can be reused per-camera as `zone`.

Usage:
  python yolo_counter.py <path_to_video> [--zone MAIN_ENTRANCE] [--sample-every 30]
                                          [--output vision/footfall_results.json]
                                          [--model yolov8n.pt]
"""

import argparse
import json
import os
import random
import sys
import traceback
from datetime import datetime, timedelta

# ---------------------------------------------------------------------------
# Constants / defaults
# ---------------------------------------------------------------------------

DEFAULT_SAMPLE_EVERY = 30
DEFAULT_ZONE = "MAIN_ENTRANCE"
DEFAULT_OUTPUT = os.path.join("vision", "footfall_results.json")
DEFAULT_MODEL = "yolov8n.pt"
YOLO_PERSON_CLASS_ID = 0  # COCO class 0 == "person"


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def parse_args():
    parser = argparse.ArgumentParser(
        description="Count people in a video using YOLOv8, sampling every N frames."
    )
    parser.add_argument(
        "video_path",
        help="Path to the input video file (e.g. vision/sample_video.mp4)",
    )
    parser.add_argument(
        "--zone",
        default=DEFAULT_ZONE,
        help=f"Zone label to attach to every sample (default: {DEFAULT_ZONE})",
    )
    parser.add_argument(
        "--sample-every",
        type=int,
        default=DEFAULT_SAMPLE_EVERY,
        help=f"Process every Nth frame (default: {DEFAULT_SAMPLE_EVERY})",
    )
    parser.add_argument(
        "--output",
        default=DEFAULT_OUTPUT,
        help=f"Path to write the JSON results (default: {DEFAULT_OUTPUT})",
    )
    parser.add_argument(
        "--model",
        default=DEFAULT_MODEL,
        help=f"Ultralytics YOLOv8 model weights to use (default: {DEFAULT_MODEL})",
    )
    parser.add_argument(
        "--confidence",
        type=float,
        default=0.35,
        help="Minimum detection confidence to count a person (default: 0.35)",
    )
    parser.add_argument(
        "--force-synthetic",
        action="store_true",
        help="Skip YOLO entirely and generate synthetic data (useful for testing).",
    )
    return parser.parse_args()


# ---------------------------------------------------------------------------
# YOLO availability check
# ---------------------------------------------------------------------------

def try_load_yolo(model_path):
    """
    Attempt to import torch + ultralytics and load the YOLO model.

    Returns (model, None) on success, or (None, error_message) on failure.
    Any failure (torch missing, torch/Python version incompatibility, CUDA
    init errors, corrupt weights, etc.) is caught here so the caller can
    cleanly fall back to synthetic data instead of crashing.
    """
    try:
        import torch  # noqa: F401  (imported to surface torch-level failures early)
        from ultralytics import YOLO

        model = YOLO(model_path)
        return model, None
    except Exception as exc:  # broad on purpose: any import/runtime issue -> fallback
        error_detail = "".join(
            traceback.format_exception_only(type(exc), exc)
        ).strip()
        return None, error_detail


# ---------------------------------------------------------------------------
# Real (YOLO-based) processing
# ---------------------------------------------------------------------------

def count_people_in_frame(model, frame, confidence):
    """Run YOLOv8 inference on a single frame and return the person count."""
    results = model.predict(frame, verbose=False, conf=confidence)
    count = 0
    for result in results:
        boxes = result.boxes
        if boxes is None:
            continue
        for cls_id in boxes.cls.tolist():
            if int(cls_id) == YOLO_PERSON_CLASS_ID:
                count += 1
    return count


def process_video_with_yolo(video_path, model, sample_every, zone, confidence):
    """
    Read the video frame by frame with OpenCV, run YOLO person-counting on
    every `sample_every`-th frame, and return a list of sample records plus
    the total number of frames seen in the video.
    """
    capture = cv2.VideoCapture(video_path)
    if not capture.isOpened():
        raise RuntimeError(f"OpenCV could not open video file: {video_path}")

    fps = capture.get(cv2.CAP_PROP_FPS) or 0
    if fps <= 0:
        fps = 30.0  # sane fallback if the container doesn't report FPS
        print(f"[warn] Video did not report a valid FPS; assuming {fps} fps for timestamps.")

    video_start_time = datetime.now()
    samples = []
    frame_index = 0

    try:
        while True:
            ok, frame = capture.read()
            if not ok:
                break  # end of video (or unreadable frame)

            if frame_index % sample_every == 0:
                person_count = count_people_in_frame(model, frame, confidence)
                seconds_into_video = frame_index / fps
                sample_timestamp = video_start_time + timedelta(seconds=seconds_into_video)
                samples.append(
                    build_sample_record(
                        timestamp=sample_timestamp,
                        person_count=person_count,
                        frame_index=frame_index,
                        zone=zone,
                    )
                )
                print(
                    f"[frame {frame_index}] {sample_timestamp:%Y-%m-%d %H:%M} "
                    f"-> {person_count} person(s) detected"
                )

            frame_index += 1
    finally:
        capture.release()

    return samples, frame_index


# ---------------------------------------------------------------------------
# Synthetic fallback processing
# ---------------------------------------------------------------------------

def process_video_synthetic(video_path, sample_every, zone):
    """
    Fallback path used when YOLO/torch cannot be loaded.

    We still open the video with OpenCV (if possible) to get a realistic
    frame count / FPS so the synthetic timestamps and frame numbers line up
    with what a real run would have produced. If OpenCV itself can't open
    the file either, we generate a fixed number of synthetic samples so the
    script still produces usable output for downstream testing.
    """
    frame_count = None
    fps = 30.0

    try:
        capture = cv2.VideoCapture(video_path)
        if capture.isOpened():
            frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT)) or None
            fps = capture.get(cv2.CAP_PROP_FPS) or fps
        capture.release()
    except Exception as exc:
        print(f"[warn] Could not read video metadata for synthetic mode: {exc}")

    if not frame_count or frame_count <= 0:
        # No usable video metadata at all -> just synthesize a reasonable
        # number of samples (10 minutes worth at 30fps, sampled every 30 frames).
        frame_count = sample_every * 20
        print(
            f"[warn] Falling back to a fixed synthetic frame count of {frame_count} "
            "(video metadata unavailable)."
        )

    video_start_time = datetime.now()
    samples = []

    # A slowly drifting "true" occupancy so the synthetic data looks like a
    # plausible foot-traffic curve rather than pure random noise.
    baseline = random.randint(3, 10)

    for frame_index in range(0, frame_count, sample_every):
        drift = random.randint(-2, 2)
        baseline = max(0, min(40, baseline + drift))
        person_count = max(0, baseline + random.randint(-1, 1))

        seconds_into_video = frame_index / fps
        sample_timestamp = video_start_time + timedelta(seconds=seconds_into_video)

        samples.append(
            build_sample_record(
                timestamp=sample_timestamp,
                person_count=person_count,
                frame_index=frame_index,
                zone=zone,
            )
        )

    return samples, frame_count


# ---------------------------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------------------------

def build_sample_record(timestamp, person_count, frame_index, zone):
    return {
        "timestamp": timestamp.strftime("%Y-%m-%d %H:%M"),
        "person_count": int(person_count),
        "frame": int(frame_index),
        "zone": zone,
    }


def summarize(samples):
    counts = [s["person_count"] for s in samples]
    if not counts:
        return {"peak": 0, "average": 0.0}
    return {
        "peak": max(counts),
        "average": sum(counts) / len(counts),
    }


def save_results(samples, output_path):
    output_dir = os.path.dirname(output_path)
    if output_dir:
        os.makedirs(output_dir, exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(samples, f, indent=2)


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    args = parse_args()

    if not os.path.isfile(args.video_path):
        print(f"[error] Video file not found: {args.video_path}")
        sys.exit(1)

    global cv2
    try:
        import cv2  # noqa: F401  (module-level so helper functions can use it)
    except Exception as exc:
        print(f"[fatal] OpenCV (cv2) is required and could not be imported: {exc}")
        sys.exit(1)

    used_synthetic = False
    model = None

    if args.force_synthetic:
        print("[info] --force-synthetic passed; skipping YOLO and generating synthetic data.")
        used_synthetic = True
    else:
        print(f"[info] Attempting to load YOLOv8 model '{args.model}' (torch + ultralytics)...")
        model, load_error = try_load_yolo(args.model)
        if model is None:
            used_synthetic = True
            print("=" * 70)
            print("[warn] Could not load torch/ultralytics YOLOv8 model.")
            print("[warn] This is commonly caused by PyTorch not yet supporting")
            print("[warn] the installed Python version (e.g. Python 3.14).")
            print(f"[warn] Underlying error: {load_error}")
            print("[warn] Falling back to SYNTHETIC occupancy data with the")
            print("[warn] same JSON schema so downstream systems are unaffected.")
            print("=" * 70)
        else:
            print("[info] YOLOv8 model loaded successfully. Running real detection.")

    try:
        if used_synthetic:
            samples, total_frames = process_video_synthetic(
                args.video_path, args.sample_every, args.zone
            )
        else:
            samples, total_frames = process_video_with_yolo(
                args.video_path, model, args.sample_every, args.zone, args.confidence
            )
    except Exception as exc:
        # Last-resort safety net: if real processing blows up mid-run for any
        # other reason (corrupt frame, GPU error, etc.), still try to hand
        # back usable synthetic data rather than crashing the whole POC demo.
        print(f"[error] Video processing failed unexpectedly: {exc}")
        traceback.print_exc()
        if not used_synthetic:
            print("[warn] Attempting synthetic fallback after processing failure...")
            used_synthetic = True
            samples, total_frames = process_video_synthetic(
                args.video_path, args.sample_every, args.zone
            )
        else:
            samples, total_frames = [], 0

    save_results(samples, args.output)
    stats = summarize(samples)

    print()
    print("=" * 40)
    print("FOOTFALL SUMMARY")
    print("=" * 40)
    print(f"Mode:               {'SYNTHETIC (fallback)' if used_synthetic else 'YOLOv8 (real detection)'}")
    print(f"Video file:         {args.video_path}")
    print(f"Zone:               {args.zone}")
    print(f"Total frames seen:  {total_frames}")
    print(f"Frames processed:   {len(samples)} (every {args.sample_every} frames)")
    print(f"Peak person count:  {stats['peak']}")
    print(f"Average person count: {stats['average']:.2f}")
    print(f"Results written to: {args.output}")
    print("=" * 40)

    if used_synthetic:
        print(
            "\nNOTE: Output above is SYNTHETIC placeholder data, not real "
            "detections. Fix the torch/ultralytics environment (e.g. use a "
            "Python version PyTorch officially supports, such as 3.11 or "
            "3.12) to get real YOLOv8 person counts."
        )


if __name__ == "__main__":
    main()
