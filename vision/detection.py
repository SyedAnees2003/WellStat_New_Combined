"""
vision/detection.py
====================
WellStat Cognitive Building Platform (CBP)
Shared YOLOv8 person-detection logic.

Used by:
  - yolo_counter.py     (offline batch processing of a video file)
  - live_tracker.py     (standalone long-running live camera process)
  - api/server.py       (legacy demo /api/video/stream route)

Production defaults (validated against Sample_GWC_CCTV.mp4, confirmed via
visual bounding-box check against actual frames — Peak 25, Avg 14.53):
  model:      yolov8s.pt
  confidence: 0.15
These differ from yolo_counter.py's own defaults (yolov8n.pt / 0.35), which
were tuned for a different use case and are NOT correct for this camera
angle. Callers that need the production defaults should pass them
explicitly or read them from CAMERA_MODEL / CAMERA_CONFIDENCE in .env.
"""

import traceback

TEAL_BGR = (200, 181, 40)   # #28B5C8 in BGR — matches api/server.py's existing box color
YOLO_PERSON_CLASS_ID = 0    # COCO class 0 == "person"


def load_yolo_model(model_path='yolov8s.pt'):
    """
    Attempt to import torch + ultralytics and load a YOLOv8 model.

    Same try/except pattern as yolo_counter.py's try_load_yolo(): any
    failure (torch missing, torch/Python version incompatibility, CUDA
    init errors, corrupt weights, etc.) is caught here so the caller can
    cleanly fall back to synthetic/degraded behaviour instead of crashing.

    Returns:
        (model, None) on success
        (None, error_string) on failure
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


def count_people_in_frame(model, frame, confidence=0.15):
    """
    Run YOLOv8 inference on a single frame.

    Returns:
        (count, boxes) where boxes is a list of (x1, y1, x2, y2, conf)
        tuples (int, int, int, int, float) for every detected person,
        suitable for draw_person_boxes() or any other caller that wants
        to render them (server.py's demo view, live_tracker.py's own
        MJPEG stream).
    """
    results = model.predict(frame, verbose=False, conf=confidence)
    boxes = []

    for result in results:
        result_boxes = result.boxes
        if result_boxes is None:
            continue
        for box in result_boxes:
            cls_id = int(box.cls[0])
            if cls_id != YOLO_PERSON_CLASS_ID:
                continue
            conf = float(box.conf[0])
            x1, y1, x2, y2 = map(int, box.xyxy[0])
            boxes.append((x1, y1, x2, y2, conf))

    return len(boxes), boxes


def draw_person_boxes(frame, boxes):
    """
    Draw person bounding boxes + confidence labels onto `frame` in place.

    Same visual style already used in api/server.py's generate_video_frames():
    teal rectangle (#28B5C8 / BGR 200,181,40), label "Person {conf:.2f}"
    above the box.

    Returns the frame (mutated in place, also returned for convenience).
    """
    import cv2  # local import: keeps this module importable even if cv2
                # isn't installed in an environment that only needs
                # load_yolo_model()/count_people_in_frame() elsewhere.

    for (x1, y1, x2, y2, conf) in boxes:
        cv2.rectangle(frame, (x1, y1), (x2, y2), TEAL_BGR, 2)
        cv2.putText(
            frame, f"Person {conf:.2f}", (x1, max(y1 - 8, 0)),
            cv2.FONT_HERSHEY_SIMPLEX, 0.5, TEAL_BGR, 2
        )

    return frame
