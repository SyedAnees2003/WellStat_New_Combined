# ─────────────────────────────────────────────────────────────────────────────
# FLASK API SERVER
# Serves all agent data to the React frontend via REST endpoints
# Run this first, then start the React app
# All endpoints return JSON
# ─────────────────────────────────────────────────────────────────────────────

from flask import Flask, jsonify, Response, request, make_response
from flask_cors import CORS
import json as json_lib
import sys, os
import cv2
import threading
import time
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from data.generate_iaq      import generate_iaq_data
from data.generate_ems      import generate_ems_data, get_current_total_load, predict_tomorrow_peak
from data.generate_devices  import get_device_registry
from agents.iaq_agent       import analyse_iaq
from agents.device_agent    import analyse_devices, get_device_map_data
from agents.orchestrator    import orchestrate, generate_morning_briefing
from vision.people_counter_safe import generate_demo_occupancy
from agents.ems_agent      import analyse_ems, get_floor_breakdown, get_energy_civil_score, get_cost_analysis, get_week_forecast
from agents.footfall_agent import analyse_footfall, get_occupancy_summary, predict_tomorrow_curve
from agents.billing_agent  import generate_dummy_bills, analyse_billing, get_tenant_summary
from data.generate_buildings import get_building_registry
from agents.notification_agent import get_notification_log, notify

app = Flask(__name__)
CORS(app, origins="*")   # allows React frontend on different port to call this API

# ── Load all data at startup (simulates real-time feeds) ──────────────────────
print("Loading data...")
iaq_data        = generate_iaq_data()
ems_data        = generate_ems_data()
device_registry = get_device_registry()
footfall_data   = generate_demo_occupancy()
bills           = generate_dummy_bills()

iaq_alerts      = analyse_iaq(iaq_data, device_registry)
device_results  = analyse_devices(device_registry)
ems_alerts      = analyse_ems(ems_data)
footfall_alerts = analyse_footfall(footfall_data, ems_data)
billing_alerts  = analyse_billing(bills)

orch_result     = orchestrate(iaq_alerts, ems_alerts, device_results, footfall_data, billing_alerts)
briefing        = generate_morning_briefing(orch_result, use_ai=False)

print(f"Ready. Building score: {orch_result['health_score']['composite']}/100")
print(f"EMS alerts: {len(ems_alerts)}, Billing alerts: {len(billing_alerts)}, Footfall alerts: {len(footfall_alerts)}")

# ── Video streaming globals ─────────────────────────────────────────────────────
ROOT_DIR     = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VIDEO_PATH   = os.path.join(ROOT_DIR, 'Sample_GWC_CCTV.mp4')
if not os.path.exists(VIDEO_PATH):
    VIDEO_PATH = os.path.join(ROOT_DIR, 'sample_video.mp4')
yolo_model   = None
stream_lock  = threading.Lock()

TEAL_BGR = (200, 181, 40)   # #28B5C8 in BGR


def get_yolo_model():
    """Lazily loads the YOLO model once and reuses it across streaming requests."""
    global yolo_model
    if yolo_model is None:
        try:
            from ultralytics import YOLO as YOLOModel
            model_file = os.path.join(ROOT_DIR, 'yolov8n.pt')
            if not os.path.exists(model_file):
                model_file = 'yolov8n.pt'
            yolo_model = YOLOModel(model_file)
        except Exception as e:
            print(f"YOLO load failed for streaming: {e}")
    return yolo_model


def generate_video_frames(video_path, draw_boxes=True):
    """
    Generator that yields MJPEG frames from a video file.
    Loops the video continuously so it never ends.
    Draws YOLO person bounding boxes on each frame if draw_boxes=True.
    Each person box is drawn in teal colour (#28B5C8 = BGR 200,181,40).
    Label shows "Person" and confidence score.
    Yields bytes in multipart/x-mixed-replace format for browser display.
    Samples every 2nd frame for performance.
    Resizes frame to max width 800px before streaming.
    """
    if not os.path.exists(video_path):
        # Yield nothing — caller/route handles the missing-file case up front,
        # but guard here too in case the file disappears mid-stream.
        return

    model = get_yolo_model() if draw_boxes else None
    frame_index = 0

    with stream_lock:
        cap = cv2.VideoCapture(video_path)

    try:
        while True:
            success, frame = cap.read()

            if not success:
                # Reached end of video — loop by reopening the capture
                cap.release()
                cap = cv2.VideoCapture(video_path)
                success, frame = cap.read()
                if not success:
                    break   # video truly unreadable — stop the generator

            frame_index += 1
            if frame_index % 2 != 0:
                continue   # sample every 2nd frame for performance

            # Resize to max width 800px, preserving aspect ratio
            height, width = frame.shape[:2]
            if width > 800:
                scale = 800 / width
                frame = cv2.resize(frame, (800, int(height * scale)))

            person_count = 0

            if draw_boxes and model is not None:
                try:
                    results = model(frame, verbose=False)[0]
                    for box in results.boxes:
                        cls_id = int(box.cls[0])
                        label  = model.names.get(cls_id, str(cls_id))
                        if label != 'person':
                            continue

                        person_count += 1
                        conf = float(box.conf[0])
                        x1, y1, x2, y2 = map(int, box.xyxy[0])

                        cv2.rectangle(frame, (x1, y1), (x2, y2), TEAL_BGR, 2)
                        cv2.putText(
                            frame, f"Person {conf:.2f}", (x1, max(y1 - 8, 0)),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.5, TEAL_BGR, 2
                        )
                except Exception as e:
                    print(f"YOLO inference failed on frame: {e}")

            # Count overlay — white text, top-left
            cv2.putText(
                frame, f"People: {person_count}", (10, 30),
                cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2
            )

            ok, buffer = cv2.imencode('.jpg', frame)
            if not ok:
                continue

            frame_bytes = buffer.tobytes()
            yield (b'--frame\r\n'
                   b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')
            time.sleep(0.04)   # ~25fps — browsers handle MJPEG better at this rate
    finally:
        cap.release()


# ── API Endpoints ─────────────────────────────────────────────────────────────

@app.route('/api/health')
def health():
    """Overall building health score and status"""
    return jsonify(orch_result['health_score'])

@app.route('/api/alerts')
def alerts():
    """All active alerts sorted by priority"""
    return jsonify(orch_result['alerts'])

@app.route('/api/devices')
def devices():
    """Device registry with health status for building map"""
    return jsonify(get_device_map_data(device_registry))

@app.route('/api/device-summary')
def device_summary():
    """Device health summary counts"""
    return jsonify(device_results['summary'])

@app.route('/api/tickets')
def tickets():
    """Open maintenance tickets"""
    return jsonify(orch_result['open_tickets'])

@app.route('/api/footfall')
def footfall():
    """Occupancy time-series for today"""
    return jsonify(footfall_data)

@app.route('/api/ems/current')
def ems_current():
    """Current total building load"""
    return jsonify({
        'current_load_kw':     get_current_total_load(ems_data),
        'sanctioned_limit_kw': 500,
        'pct_of_limit':        round((get_current_total_load(ems_data) / 500) * 100, 1),
    })

@app.route('/api/ems/forecast')
def ems_forecast():
    """Tomorrow's load forecast"""
    return jsonify(predict_tomorrow_peak())

@app.route('/api/briefing')
def morning_briefing():
    """Daily morning briefing from orchestrator"""
    return jsonify({'briefing': briefing, 'generated_at': orch_result['generated_at']})

@app.route('/api/correlations')
def correlations():
    """Cross-domain correlations from orchestrator"""
    return jsonify(orch_result['correlations'])

@app.route('/api/iaq/latest')
def iaq_latest():
    """Latest IAQ reading per device"""
    latest = {}
    for r in iaq_data:
        key = r['device_id']
        if key not in latest or r['timestamp'] > latest[key]['timestamp']:
            latest[key] = r
    return jsonify(list(latest.values()))

@app.route('/api/ems/alerts')
def ems_alerts_endpoint():
    return jsonify(ems_alerts)

@app.route('/api/ems/floors')
def ems_floors():
    return jsonify(get_floor_breakdown(ems_data))

@app.route('/api/ems/civil-score')
def civil_score():
    return jsonify(get_energy_civil_score(ems_data))

@app.route('/api/ems/cost')
def ems_cost():
    return jsonify(get_cost_analysis(ems_data))

@app.route('/api/ems/forecast/week')
def ems_forecast_week():
    return jsonify(get_week_forecast(ems_data))

@app.route('/api/footfall/alerts')
def footfall_alerts_endpoint():
    return jsonify(footfall_alerts)

@app.route('/api/footfall/summary')
def footfall_summary():
    return jsonify(get_occupancy_summary(footfall_data))

@app.route('/api/billing/alerts')
def billing_alerts_endpoint():
    return jsonify(billing_alerts)

@app.route('/api/billing/summary')
def billing_summary():
    return jsonify(get_tenant_summary(bills))

@app.route('/api/footfall/live')
def footfall_live():
    """Serves real YOLO-processed footfall from video file."""
    results_path = os.path.join('vision', 'footfall_results.json')
    try:
        with open(results_path) as f:
            data = json_lib.load(f)
    except (FileNotFoundError, OSError, ValueError):
        return jsonify({'error': 'Run yolo_counter.py first', 'data': [],
                         'peak': 0, 'average': 0, 'count': 0})

    source = data[0].get('source', 'YOLOv8') if data else 'UNKNOWN'
    peak   = max(d['person_count'] for d in data) if data else 0
    avg    = round(sum(d['person_count'] for d in data) / len(data), 1) if data else 0
    return jsonify({
        'source':         'YOLOv8 (real detection)',
        'count':          len(data),
        'peak':           peak,
        'average':        avg,
        'zone':           'MAIN_ENTRANCE',
        'data':           data,
        'video_file':     'Sample_GWC_CCTV.mp4',
        'detection_mode': 'YOLOv8 real detection',
    })

def generate_synthetic_video_frames():
    """Generates synthetic CCTV MJPEG frames with simulated YOLO bounding boxes if no video file is present."""
    import numpy as np
    import math
    w, h = 640, 360
    angle = 0.0
    while True:
        frame = np.zeros((h, w, 3), dtype=np.uint8)
        frame[:, :] = (20, 24, 30)
        cv2.putText(frame, "LIVE CCTV - MAIN ENTRANCE [SYNTHETIC FEED]", (20, 30),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (200, 181, 40), 1)
        ts_str = time.strftime("%Y-%m-%d %H:%M:%S")
        cv2.putText(frame, ts_str, (20, h - 20),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.45, (160, 175, 190), 1)

        angle += 0.08
        box1_x = int(180 + math.sin(angle) * 80)
        box1_y = int(120 + math.cos(angle * 0.7) * 30)
        cv2.rectangle(frame, (box1_x, box1_y), (box1_x + 50, box1_y + 120), (200, 181, 40), 2)
        cv2.putText(frame, "Person 0.89", (box1_x, box1_y - 8),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.45, (200, 181, 40), 1)

        box2_x = int(380 + math.cos(angle * 0.9) * 60)
        box2_y = int(140 + math.sin(angle * 0.5) * 20)
        cv2.rectangle(frame, (box2_x, box2_y), (box2_x + 45, box2_y + 110), (200, 181, 40), 2)
        cv2.putText(frame, "Person 0.94", (box2_x, box2_y - 8),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.45, (200, 181, 40), 1)

        ok, buffer = cv2.imencode('.jpg', frame)
        if ok:
            yield (b'--frame\r\n'
                   b'Content-Type: image/jpeg\r\n\r\n' + buffer.tobytes() + b'\r\n')
        time.sleep(0.06)


@app.route('/api/video/stream')
def video_stream():
    """Stream video with YOLO bounding boxes as MJPEG."""
    generator = generate_video_frames(VIDEO_PATH, draw_boxes=True) if os.path.exists(VIDEO_PATH) else generate_synthetic_video_frames()

    response = Response(
        generator,
        mimetype='multipart/x-mixed-replace; boundary=frame'
    )
    response.headers['Access-Control-Allow-Origin'] = '*'
    response.headers['Access-Control-Allow-Headers'] = '*'
    response.headers['Cache-Control'] = 'no-cache, no-store'
    response.headers['Pragma'] = 'no-cache'
    response.headers['X-Accel-Buffering'] = 'no'
    return response


@app.route('/api/video/stream-plain')
def video_stream_plain():
    """Stream video WITHOUT bounding boxes (raw video)."""
    generator = generate_video_frames(VIDEO_PATH, draw_boxes=False) if os.path.exists(VIDEO_PATH) else generate_synthetic_video_frames()

    response = Response(
        generator,
        mimetype='multipart/x-mixed-replace; boundary=frame'
    )
    response.headers['Access-Control-Allow-Origin'] = '*'
    response.headers['Access-Control-Allow-Headers'] = '*'
    response.headers['Cache-Control'] = 'no-cache, no-store'
    response.headers['Pragma'] = 'no-cache'
    response.headers['X-Accel-Buffering'] = 'no'
    return response


@app.route('/api/video/stream', methods=['OPTIONS'])
@app.route('/api/video/stream-plain', methods=['OPTIONS'])
def video_stream_options():
    response = make_response()
    response.headers['Access-Control-Allow-Origin'] = '*'
    response.headers['Access-Control-Allow-Methods'] = 'GET, OPTIONS'
    return response


@app.route('/api/video/info')
def video_info():
    """Returns video metadata as JSON."""
    if not os.path.exists(VIDEO_PATH):
        return jsonify({'exists': False, 'path': VIDEO_PATH})

    with stream_lock:
        cap = cv2.VideoCapture(VIDEO_PATH)
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        fps         = cap.get(cv2.CAP_PROP_FPS) or 0
        width       = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height      = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        cap.release()

    duration_seconds = round(frame_count / fps, 2) if fps else 0

    return jsonify({
        'exists':           True,
        'path':             VIDEO_PATH,
        'frame_count':      frame_count,
        'fps':              round(fps, 2),
        'width':            width,
        'height':           height,
        'duration_seconds': duration_seconds,
    })


@app.route('/api/footfall/live-camera')
def footfall_live_camera():
    """Serves live CCTV people counts from live_tracker.py output."""
    path = os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
        'vision', 'live_counts.json'
    )
    if not os.path.exists(path):
        return jsonify({
            'source':  'LIVE_CCTV',
            'status':  'offline',
            'total':   0,
            'cameras': {},
            'message': 'Run live_tracker.py on the camera laptop'
        })
    with open(path) as f:
        data = json_lib.load(f)
    return jsonify(data)


@app.route('/api/buildings')
def buildings():
    """Returns all buildings in the WellStat portfolio."""
    return jsonify(get_building_registry())


@app.route('/api/buildings/<building_id>')
def building_detail(building_id):
    """Returns a single building by ID."""
    all_buildings = get_building_registry()
    match = next((b for b in all_buildings if b['building_id'] == building_id), None)
    if not match:
        return jsonify({'error': f'Building {building_id} not found'}), 404
    return jsonify(match)


@app.route('/api/notifications')
def notifications():
    return jsonify(get_notification_log(50))

@app.route('/api/notifications/test', methods=['POST'])
def test_notification():
    body = request.get_json() or {}
    event_type = body.get('event_type', 'OCCUPANCY_WASTE')
    floor = body.get('floor', 2)
    details = body.get('details', {'occupancy': 8, 'load_pct': 68})
    result = notify(event_type, floor, details, saving_inr=1200)
    return jsonify(result)


if __name__ == '__main__':
    app.run(debug=True, port=5001)
    # Frontend calls: http://localhost:5001/api/...