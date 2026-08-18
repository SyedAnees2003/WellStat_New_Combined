# ─────────────────────────────────────────────────────────────────────────────
# YOLO PEOPLE COUNTER
# Processes a video file and counts people crossing a virtual line
# Outputs an occupancy time-series (same format as live CCTV would produce)
# First run: downloads YOLOv8 model automatically (~6MB)
#
# HOW TO USE:
#   python people_counter.py --video path/to/video.mp4
#   python people_counter.py --demo   (uses generated dummy data instead)
# ─────────────────────────────────────────────────────────────────────────────

import cv2
import argparse
from ultralytics import YOLO
from datetime import datetime, timedelta
import random

def count_people_in_video(video_path, sample_every_n_frames=30):
    """
    Runs YOLO on a video file, samples every N frames,
    counts people detected per sample.
    Returns a time-series list of occupancy counts.
    """
    model = YOLO('yolov8n.pt')   # 'n' = nano — smallest, fastest, good enough for counting
    cap   = cv2.VideoCapture(video_path)
    
    if not cap.isOpened():
        print(f"Error: Could not open video {video_path}")
        return []
    
    fps          = cap.get(cv2.CAP_PROP_FPS)
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    results_list = []
    frame_count  = 0
    
    print(f"Processing video: {total_frames} frames at {fps:.1f} fps")
    
    while cap.isOpened():
        ret, frame = cap.read()
        if not ret:
            break
        
        frame_count += 1
        
        # Only process every Nth frame for speed
        if frame_count % sample_every_n_frames != 0:
            continue
        
        # Run YOLO detection — class 0 is 'person' in COCO dataset
        detections   = model(frame, classes=[0], verbose=False)
        person_count = len(detections[0].boxes)
        
        # Timestamp this count (relative to video start)
        seconds_in  = frame_count / fps
        timestamp   = datetime.now() - timedelta(seconds=(total_frames / fps) - seconds_in)
        
        results_list.append({
            'timestamp':     timestamp.strftime('%Y-%m-%d %H:%M:%S'),
            'person_count':  person_count,
            'frame':         frame_count,
            'source':        'YOLO_CCTV',
            'zone':          'MAIN_ENTRANCE',
        })
        
        if frame_count % (sample_every_n_frames * 10) == 0:
            pct = round((frame_count / total_frames) * 100)
            print(f"  Progress: {pct}% — current count: {person_count} people")
    
    cap.release()
    print(f"Done. {len(results_list)} samples collected.")
    return results_list


def generate_demo_occupancy():
    """
    Generates a realistic occupancy time-series without a video.
    Use this for Phase A and B when no video file is available yet.
    """
    data   = []
    now    = datetime.now().replace(hour=0, minute=0, second=0)
    
    for hour in range(24):
        for minute in [0, 15, 30, 45]:
            t = now.replace(hour=hour, minute=minute)
            
            # Realistic office occupancy pattern
            if hour < 7 or hour >= 20:
                count = random.randint(0, 2)          # night — near empty
            elif 7 <= hour < 9:
                count = random.randint(2, 30)          # morning arrival ramp
            elif 9 <= hour <= 11:
                count = random.randint(60, 90)         # morning peak
            elif hour == 12 or hour == 13:
                count = random.randint(20, 50)         # lunch dip
            elif 14 <= hour <= 17:
                count = random.randint(55, 85)         # afternoon
            elif 17 < hour < 20:
                count = random.randint(5, 30)          # exit ramp
            else:
                count = random.randint(0, 3)
            
            data.append({
                'timestamp':    t.strftime('%Y-%m-%d %H:%M'),
                'person_count': count,
                'source':       'GENERATED',
                'zone':         'BUILDING_TOTAL',
            })
    
    return data


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--video', type=str, help='Path to video file')
    parser.add_argument('--demo',  action='store_true', help='Use generated demo data')
    args = parser.parse_args()
    
    if args.demo or not args.video:
        print("Using generated demo occupancy data...")
        data = generate_demo_occupancy()
    else:
        print(f"Processing video: {args.video}")
        data = count_people_in_video(args.video)
    
    print(f"\nOccupancy time-series: {len(data)} data points")
    print("Peak count:", max(d['person_count'] for d in data))
    print("Sample:", data[8])   # 9am reading