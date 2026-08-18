# ─────────────────────────────────────────────────────────────────────────────
# PEOPLE COUNTER — SAFE VERSION (no YOLO, no torch dependency)
# Uses generated dummy occupancy data only
# Swap this for people_counter.py when Python version is compatible with torch
# Python 3.14 is too new for PyTorch — use Python 3.11 for full YOLO support
# ─────────────────────────────────────────────────────────────────────────────

import random
from datetime import datetime, timedelta


def generate_demo_occupancy():
    """
    Generates a realistic occupancy time-series for a full day.
    No camera, no YOLO needed — pure Python.
    Same output format as the live CCTV version would produce.
    """
    data = []
    now  = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)

    for hour in range(24):
        for minute in [0, 15, 30, 45]:
            t = now.replace(hour=hour, minute=minute)

            # Realistic office occupancy pattern
            if hour < 7 or hour >= 20:
                count = random.randint(0, 2)        # night — near empty
            elif 7 <= hour < 9:
                count = random.randint(5, 35)       # morning arrival ramp
            elif 9 <= hour <= 11:
                count = random.randint(60, 90)      # morning peak
            elif hour == 12 or hour == 13:
                count = random.randint(20, 50)      # lunch dip
            elif 14 <= hour <= 17:
                count = random.randint(55, 85)      # afternoon
            elif 17 < hour < 20:
                count = random.randint(5, 30)       # exit ramp
            else:
                count = random.randint(0, 3)

            data.append({
                'timestamp':    t.strftime('%Y-%m-%d %H:%M'),
                'person_count': count,
                'source':       'GENERATED',
                'zone':         'BUILDING_TOTAL',
            })

    return data


def get_current_occupancy(footfall_data):
    """Returns the most recent occupancy count."""
    if not footfall_data:
        return 0
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M')
    # Find closest timestamp to now
    closest = min(footfall_data, key=lambda x: abs(
        datetime.strptime(x['timestamp'], '%Y-%m-%d %H:%M') -
        datetime.now()
    ))
    return closest['person_count']


if __name__ == '__main__':
    data = generate_demo_occupancy()
    print(f"Generated {len(data)} occupancy readings")
    print(f"Current occupancy: {get_current_occupancy(data)} people")
    print(f"Peak: {max(d['person_count'] for d in data)} people")
    print(f"Sample 10am: {[d for d in data if '10:00' in d['timestamp']]}")