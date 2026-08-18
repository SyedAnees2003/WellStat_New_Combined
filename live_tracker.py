# ─────────────────────────────────────────────────────────────────────────────
# LIVE_TRACKER.PY
# WellStat Cognitive Building Platform (CBP)
#
# Standalone long-running process for live people-counting from a camera
# source (file loop today, RTSP later — see vision/camera_stream.py).
#
# Deliberately NOT auto-started by api/server.py — run this manually,
# separately, alongside main.py. Simpler and safer at POC stage.
#
# Writes vision/live_counts.json on every counted sample, in the schema
# already consumed by api/server.py's /api/footfall/live-camera route:
#   {
#     "source": "LIVE_CCTV",
#     "status": "online" | "offline" | "degraded",
#     "total": <int>,
#     "cameras": {"<zone>": <int>, ...},
#     "timestamp": "<Y-m-d H:M>",
#     "detection_mode": "YOLOv8 real detection" | "SYNTHETIC (fallback)"
#   }
#
# Also runs its own tiny Flask app on a SEPARATE port (5002) with one route,
# GET /stream, serving an MJPEG feed with person boxes drawn — isolated from
# the main API on port 5001. If the native torch/torchvision fault that can
# crash a Flask process happens here, the main API's endpoints are
# unaffected (see the LEGACY DEMO ROUTE comment in api/server.py for the
# incident this isolation is designed around).
#
# HOW TO RUN:
#   python live_tracker.py
#   (Ctrl+C or SIGTERM for graceful shutdown — writes a final
#   status="offline" record so the dashboard doesn't show stale "online"
#   after the process dies.)
# ─────────────────────────────────────────────────────────────────────────────

import json
import os
import signal
import sys
import threading
import time
from datetime import datetime

from dotenv import load_dotenv

load_dotenv()

from flask import Flask, Response  # noqa: E402  (after load_dotenv on purpose)

from vision.camera_stream import CameraManager  # noqa: E402
from vision.detection import (  # noqa: E402
    load_yolo_model,
    count_people_in_frame,
    draw_person_boxes,
)

# ── Config (from .env, with the same production defaults confirmed against
#    Sample_GWC_CCTV.mp4: yolov8s.pt @ confidence 0.15) ─────────────────────
ZONE          = os.environ.get('CAMERA_ZONE', 'MAIN_ENTRANCE').strip()
CONFIDENCE    = float(os.environ.get('CAMERA_CONFIDENCE', '0.15'))
MODEL_PATH    = os.environ.get('CAMERA_MODEL', 'yolov8s.pt').strip()
SAMPLE_EVERY  = int(os.environ.get('CAMERA_SAMPLE_EVERY', '5'))
STREAM_PORT   = 5002

VISION_DIR       = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vision')
LIVE_COUNTS_PATH = os.path.join(VISION_DIR, 'live_counts.json')

# ── Shared state between the counting loop and the /stream Flask route ─────
_state_lock = threading.Lock()
_latest_count = 0
_latest_boxes = []
_model = None
_model_error = None
_camera_manager = None
_stop_event = threading.Event()


def _write_live_counts(status, total, detection_mode):
    """Writes vision/live_counts.json in the exact schema server.py expects."""
    payload = {
        "source":         "LIVE_CCTV",
        "status":         status,
        "total":          total,
        "cameras":        {ZONE: total},
        "timestamp":      datetime.now().strftime("%Y-%m-%d %H:%M"),
        "detection_mode": detection_mode,
    }
    os.makedirs(VISION_DIR, exist_ok=True)
    tmp_path = LIVE_COUNTS_PATH + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    os.replace(tmp_path, LIVE_COUNTS_PATH)  # atomic on both POSIX and Windows


WRITE_INTERVAL_SECONDS = 2  # pace live_counts.json writes to ~once per 2s, not every sample


def _tracking_loop():
    """Background loop: pull a frame, count every SAMPLE_EVERY frames, write status."""
    global _latest_count, _latest_boxes

    frame_index = 0
    degraded = _model is None
    last_write_time = 0.0

    while not _stop_event.is_set():
        frame = _camera_manager.get_frame(ZONE)

        if frame is None:
            print(f"[live_tracker] {datetime.now():%Y-%m-%d %H:%M:%S} zone={ZONE} "
                  f"no frame available (camera unhealthy)")
            _write_live_counts(
                status="offline",
                total=0,
                detection_mode="SYNTHETIC (fallback)" if degraded else "YOLOv8 real detection",
            )
            time.sleep(1)
            continue

        frame_index += 1
        if frame_index % SAMPLE_EVERY != 0:
            time.sleep(0.01)
            continue

        if degraded:
            # torch/model failed to load at startup — no real detection possible.
            count, boxes = 0, []
        else:
            try:
                count, boxes = count_people_in_frame(_model, frame, confidence=CONFIDENCE)
            except Exception as exc:
                print(f"[live_tracker] inference failed on frame {frame_index}: {exc}")
                count, boxes = 0, []

        with _state_lock:
            _latest_count = count
            _latest_boxes = boxes

        # Keep reading/counting on the existing CAMERA_SAMPLE_EVERY cadence above,
        # but only write live_counts.json (and log) roughly once every
        # WRITE_INTERVAL_SECONDS, so the dashboard sees a steady "current
        # occupancy" instead of a value flickering many times per second.
        now = time.time()
        if now - last_write_time >= WRITE_INTERVAL_SECONDS:
            last_write_time = now

            healthy = _camera_manager.is_healthy(ZONE)
            status = "degraded" if degraded else ("online" if healthy else "offline")
            detection_mode = "SYNTHETIC (fallback)" if degraded else "YOLOv8 real detection"

            _write_live_counts(status=status, total=count, detection_mode=detection_mode)

            print(f"[live_tracker] {datetime.now():%Y-%m-%d %H:%M:%S} zone={ZONE} "
                  f"count={count} healthy={healthy} status={status} mode={detection_mode}")

        time.sleep(0.01)


def _generate_stream_frames():
    """MJPEG generator for the /stream route — reuses detection.draw_person_boxes()."""
    while not _stop_event.is_set():
        frame = _camera_manager.get_frame(ZONE)
        if frame is None:
            time.sleep(0.1)
            continue

        with _state_lock:
            boxes = list(_latest_boxes)
            count = _latest_count

        draw_person_boxes(frame, boxes)

        import cv2
        cv2.putText(
            frame, f"People: {count}", (10, 30),
            cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2
        )

        ok, buffer = cv2.imencode('.jpg', frame)
        if not ok:
            continue

        frame_bytes = buffer.tobytes()
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')
        time.sleep(0.04)  # ~25fps


app = Flask(__name__)


@app.route('/stream')
def stream():
    return Response(
        _generate_stream_frames(),
        mimetype='multipart/x-mixed-replace; boundary=frame'
    )


def _shutdown(signum=None, frame=None):
    """Graceful shutdown: stop the loop, release the camera, mark offline."""
    print(f"[live_tracker] shutting down (signal={signum})...")
    _stop_event.set()
    if _camera_manager is not None:
        _camera_manager.stop_all()
    _write_live_counts(status="offline", total=0, detection_mode="SYNTHETIC (fallback)")
    sys.exit(0)


def main():
    global _model, _model_error, _camera_manager

    print("=" * 60)
    print("WellStat live_tracker.py — live camera people counting")
    print("=" * 60)
    print(f"Zone:            {ZONE}")
    print(f"Model:           {MODEL_PATH}")
    print(f"Confidence:      {CONFIDENCE}")
    print(f"Sample every:    {SAMPLE_EVERY} frames")
    print(f"Source type:     {os.environ.get('CAMERA_SOURCE_TYPE', 'FILE')}")
    print(f"Stream:          http://localhost:{STREAM_PORT}/stream")
    print(f"Output:          {LIVE_COUNTS_PATH}")
    print("=" * 60)

    _model, _model_error = load_yolo_model(MODEL_PATH)
    if _model is None:
        print("=" * 60)
        print("[live_tracker] WARNING: could not load YOLO model. Running in")
        print("[live_tracker] DEGRADED mode — status will report 'degraded' and")
        print("[live_tracker] detection_mode 'SYNTHETIC (fallback)' so the")
        print("[live_tracker] dashboard can distinguish this from 'not running'.")
        print(f"[live_tracker] Underlying error: {_model_error}")
        print("=" * 60)

    _camera_manager = CameraManager().start_all()

    signal.signal(signal.SIGINT, _shutdown)
    signal.signal(signal.SIGTERM, _shutdown)

    tracker_thread = threading.Thread(target=_tracking_loop, daemon=True, name="live-tracker-loop")
    tracker_thread.start()

    try:
        # debug=False: this process must stay stable for long unattended runs;
        # the reloader/debugger are not appropriate here.
        app.run(host='0.0.0.0', port=STREAM_PORT, debug=False, use_reloader=False)
    except KeyboardInterrupt:
        _shutdown(signum='SIGINT')


if __name__ == '__main__':
    main()
