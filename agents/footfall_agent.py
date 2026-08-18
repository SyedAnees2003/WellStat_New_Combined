# ─────────────────────────────────────────────────────────────────────────────
# AGENT 3 — FOOTFALL INTELLIGENCE
# Cross-references occupancy with EMS floor loads to catch energy waste
# Also summarises occupancy patterns and predicts tomorrow's footfall curve
# ─────────────────────────────────────────────────────────────────────────────

import random
from datetime import datetime, timedelta
from vision.people_counter_safe import generate_demo_occupancy, get_current_occupancy

EMPTY_OCCUPANCY_THRESHOLD = 10      # people
PER_FLOOR_LOAD_PCT_THRESHOLD = 40   # % of per-floor sanctioned limit
FLOORS = 5
SANCTIONED_LIMIT_KW = 500
PER_FLOOR_LIMIT_KW = SANCTIONED_LIMIT_KW / FLOORS   # 100 kW per floor


def analyse_footfall(footfall_data, ems_data):
    """
    Cross-domain analysis: if the building is near-empty but a floor's
    electricity load is still elevated, flag it as wasted energy spend.
    """
    alerts = []

    current_occupancy = get_current_occupancy(footfall_data)
    if current_occupancy >= EMPTY_OCCUPANCY_THRESHOLD:
        return alerts   # building occupied — nothing to flag

    hours_empty = _hours_below_threshold(footfall_data)

    # Latest load reading per floor
    latest_by_floor = {}
    for r in ems_data:
        key = r['floor']
        if key not in latest_by_floor or r['timestamp'] > latest_by_floor[key]['timestamp']:
            latest_by_floor[key] = r

    for floor, reading in latest_by_floor.items():
        load_kw = reading['load_kw']
        pct_of_floor_limit = round((load_kw / PER_FLOOR_LIMIT_KW) * 100, 1)

        if pct_of_floor_limit > PER_FLOOR_LOAD_PCT_THRESHOLD:
            cost_estimate = round(load_kw * 0.5 * hours_empty * 8, 2)

            alerts.append({
                'type':               'OCCUPANCY_WASTE',
                'severity':           'WARNING',
                'floor':              floor,
                'current_occupancy':  current_occupancy,
                'load_kw':            load_kw,
                'pct_of_floor_limit': pct_of_floor_limit,
                'hours_empty':        hours_empty,
                'estimated_waste_inr': cost_estimate,
                'action':             (f"Floor {floor} is drawing {load_kw} kW with only "
                                       f"{current_occupancy} people in the building. "
                                       f"Reduce HVAC/lighting setpoints on Floor {floor} — "
                                       f"estimated waste so far: ₹{cost_estimate}."),
                'timestamp':          datetime.now().strftime('%Y-%m-%d %H:%M'),
                'source':             'FOOTFALL_INTELLIGENCE',
            })

    return alerts


def _hours_below_threshold(footfall_data):
    """
    Rough estimate of how many hours occupancy has stayed below the
    'empty' threshold, walking backwards from the most recent reading.
    Each reading represents a 15-minute interval.
    """
    if not footfall_data:
        return 0

    sorted_data = sorted(footfall_data, key=lambda x: x['timestamp'])
    now = datetime.now()
    past_readings = [
        r for r in sorted_data
        if datetime.strptime(r['timestamp'], '%Y-%m-%d %H:%M') <= now
    ] or sorted_data

    count = 0
    for r in reversed(past_readings):
        if r['person_count'] < EMPTY_OCCUPANCY_THRESHOLD:
            count += 1
        else:
            break

    return round(count * 0.25, 2)   # 15-minute intervals -> hours


def get_occupancy_summary(footfall_data):
    """Returns current, peak, average occupancy and the time of peak."""
    if not footfall_data:
        return {'current': 0, 'peak': 0, 'average': 0, 'peak_time': None}

    current = get_current_occupancy(footfall_data)
    peak_reading = max(footfall_data, key=lambda x: x['person_count'])
    average = round(sum(r['person_count'] for r in footfall_data) / len(footfall_data), 1)

    return {
        'current':   current,
        'peak':      peak_reading['person_count'],
        'average':   average,
        'peak_time': peak_reading['timestamp'],
    }


def predict_tomorrow_curve():
    """
    Simple rule-based prediction for demo — mirrors the office occupancy
    pattern used in generate_demo_occupancy, one point per hour.
    In production this would use a time-series model trained on history.
    """
    curve = []
    for hour in range(24):
        if hour < 7 or hour >= 20:
            predicted_count = random.randint(0, 2)
        elif 7 <= hour < 9:
            predicted_count = random.randint(5, 35)
        elif 9 <= hour <= 11:
            predicted_count = random.randint(60, 90)
        elif hour in (12, 13):
            predicted_count = random.randint(20, 50)
        elif 14 <= hour <= 17:
            predicted_count = random.randint(55, 85)
        elif 17 < hour < 20:
            predicted_count = random.randint(5, 30)
        else:
            predicted_count = random.randint(0, 3)

        curve.append({'hour': hour, 'predicted_count': predicted_count})

    return curve


if __name__ == '__main__':
    from data.generate_ems import generate_ems_data

    footfall_data = generate_demo_occupancy()
    ems_data      = generate_ems_data()

    alerts = analyse_footfall(footfall_data, ems_data)
    print(f"\nFootfall Intelligence found {len(alerts)} waste alerts:")
    for a in alerts:
        print(f"[{a['severity']}] Floor {a['floor']} — {a['load_kw']} kW, "
              f"{a['current_occupancy']} people. Est. waste: ₹{a['estimated_waste_inr']}")
        print(f"Action: {a['action']}\n")

    print("Occupancy summary:")
    print(get_occupancy_summary(footfall_data))

    print("\nTomorrow's predicted curve (first 6 hours):")
    print(predict_tomorrow_curve()[:6])
