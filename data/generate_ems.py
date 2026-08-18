# ─────────────────────────────────────────────────────────────────────────────
# GENERATE DUMMY EMS DATA
# Simulates electricity load per floor, hourly, for last 7 days
# Sanctioned limit: 500 kW for the whole building
# Injects a predicted breach tomorrow at 11am (Monday after weekend pattern)
# ─────────────────────────────────────────────────────────────────────────────

import random
from datetime import datetime, timedelta

SANCTIONED_LIMIT_KW = 500
FLOORS = [1, 2, 3, 4, 5]

# ── Tamil Nadu industrial tariff (₹ per kWh) ──────────────────────────────────
TARIFF_RATES = {
    'peak':     7.50,   # Rs/kWh — 6am-10am and 6pm-10pm
    'offpeak':  5.20,   # Rs/kWh — 10am-6pm
    'night':    3.80,   # Rs/kWh — 10pm-6am
}


def get_tariff_rate(hour):
    if 22 <= hour or hour < 6:
        return TARIFF_RATES['night']
    elif 6 <= hour < 10 or 18 <= hour < 22:
        return TARIFF_RATES['peak']
    else:
        return TARIFF_RATES['offpeak']


def calculate_cost_inr(load_kw, hour):
    """Cost for 1 hour at given load"""
    rate = get_tariff_rate(hour)
    return round(load_kw * 1 * rate, 2)


def _build_reading(timestamp, floor, load_kw):
    """Builds one EMS reading dict, including its ₹ cost for that hour."""
    tariff_rate = get_tariff_rate(timestamp.hour)
    tariff_type = (
        'peak' if get_tariff_rate(timestamp.hour) == 7.50
        else 'offpeak' if get_tariff_rate(timestamp.hour) == 5.20
        else 'night'
    )

    return {
        'timestamp':          timestamp.strftime('%Y-%m-%d %H:%M'),
        'floor':              floor,
        'load_kw':            load_kw,
        'sanctioned_limit_kw': SANCTIONED_LIMIT_KW,
        'pct_of_limit':       round((load_kw / (SANCTIONED_LIMIT_KW / len(FLOORS))) * 100, 1),
        'cost_inr':           calculate_cost_inr(load_kw, timestamp.hour),
        'tariff_rate':        tariff_rate,
        'tariff_type':        tariff_type,
    }


def _load_for_hour(is_weekend, hour):
    """Same base-load pattern used for both historical and today's hours."""
    if is_weekend or hour < 7 or hour > 20:
        base_load = random.uniform(15, 30)   # low — mostly empty
    elif 8 <= hour <= 10 or 14 <= hour <= 16:
        base_load = random.uniform(60, 90)   # peak hours
    else:
        base_load = random.uniform(40, 65)   # normal hours

    return round(base_load + random.uniform(-5, 5), 1)


def generate_ems_data():
    data = []
    now = datetime.now()

    for day_back in range(7, 0, -1):
        day = now - timedelta(days=day_back)
        is_weekend = day.weekday() >= 5

        for hour in range(24):
            timestamp = day.replace(hour=hour, minute=0, second=0)
            for floor in FLOORS:
                load_kw = _load_for_hour(is_weekend, hour)
                data.append(_build_reading(timestamp, floor, load_kw))

    # ── Today, up to and including the current hour ──────────────────────────
    # (needed so "today's cost so far" / "current load" reflect the actual
    # elapsed hours of the current day, not just yesterday's last reading)
    today = now.replace(minute=0, second=0, microsecond=0)
    is_weekend_today = today.weekday() >= 5
    for hour in range(today.hour + 1):
        timestamp = today.replace(hour=hour)
        for floor in FLOORS:
            load_kw = _load_for_hour(is_weekend_today, hour)
            data.append(_build_reading(timestamp, floor, load_kw))

    return data


def get_current_total_load(ems_data):
    """Returns the most recent total building load across all floors"""
    latest = {}
    for r in ems_data:
        key = r['floor']
        if key not in latest or r['timestamp'] > latest[key]['timestamp']:
            latest[key] = r
    return round(sum(v['load_kw'] for v in latest.values()), 1)


def predict_tomorrow_peak():
    """
    Simple rule-based prediction for demo.
    In production this would use Prophet time-series model.
    Returns predicted peak load and time.
    """
    # Monday after weekend = higher load pattern
    tomorrow = datetime.now() + timedelta(days=1)
    is_monday_after_weekend = tomorrow.weekday() == 0
    
    if is_monday_after_weekend:
        predicted_peak_kw  = round(SANCTIONED_LIMIT_KW * 0.91, 1)
        predicted_peak_time = "11:00am"
        risk_level = "HIGH"
    else:
        predicted_peak_kw  = round(SANCTIONED_LIMIT_KW * 0.72, 1)
        predicted_peak_time = "10:30am"
        risk_level = "MODERATE"
    
    return {
        'predicted_peak_kw':   predicted_peak_kw,
        'predicted_peak_time': predicted_peak_time,
        'sanctioned_limit_kw': SANCTIONED_LIMIT_KW,
        'pct_of_limit':        round((predicted_peak_kw / SANCTIONED_LIMIT_KW) * 100, 1),
        'risk_level':          risk_level,
        'recommended_action':  "Stagger AC startup: Floor 1 at 8:45am, Floor 2 at 8:50am, Floor 3 at 8:55am, Floor 4 at 9:00am, Floor 5 at 9:05am"
    }


if __name__ == '__main__':
    data = generate_ems_data()
    print(f"Generated {len(data)} EMS readings")
    print("Current load:", get_current_total_load(data), "kW")
    print("Tomorrow forecast:", predict_tomorrow_peak())