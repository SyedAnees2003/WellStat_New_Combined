# ─────────────────────────────────────────────────────────────────────────────
# AGENT 2 — EMS PREDICTOR
# Monitors electricity load against the 500 kW sanctioned limit
# Raises WARNING alerts at 80% of limit, CRITICAL alerts at 95% of limit
# Also produces per-floor breakdowns and an energy/civil compliance score
# ─────────────────────────────────────────────────────────────────────────────

from datetime import datetime, timedelta
from data.generate_ems import generate_ems_data, get_current_total_load, predict_tomorrow_peak

SANCTIONED_LIMIT_KW = 500
WARNING_PCT  = 80
CRITICAL_PCT = 95


def analyse_ems(ems_data):
    """
    Checks current total building load against the 500 kW sanctioned limit.
    Raises a WARNING alert at 80% of the limit, CRITICAL at 95%.
    Returns a list of alert dicts.
    """
    alerts = []

    current_load_kw = get_current_total_load(ems_data)
    pct_of_limit = round((current_load_kw / SANCTIONED_LIMIT_KW) * 100, 1)

    # Find the floor with the highest latest load — used for context in the alert
    latest_by_floor = {}
    for r in ems_data:
        key = r['floor']
        if key not in latest_by_floor or r['timestamp'] > latest_by_floor[key]['timestamp']:
            latest_by_floor[key] = r
    top_floor = max(latest_by_floor.values(), key=lambda x: x['load_kw'])['floor'] if latest_by_floor else None

    severity = None
    if pct_of_limit >= CRITICAL_PCT:
        severity = 'CRITICAL'
    elif pct_of_limit >= WARNING_PCT:
        severity = 'WARNING'

    if severity:
        alerts.append({
            'type':          'EMS',
            'severity':      severity,
            'load_kw':       current_load_kw,
            'pct_of_limit':  pct_of_limit,
            'load_pct':      pct_of_limit,   # alias — orchestrator reads this key
            'floor':         top_floor,
            'action':        _get_ems_action(severity, pct_of_limit, top_floor),
            'timestamp':     datetime.now().strftime('%Y-%m-%d %H:%M'),
            'source':        'EMS_PREDICTOR',
        })

    # ── Auto-trigger LOAD_BREACH notifications for severe breaches ───────────
    from agents.notification_agent import notify

    for alert in alerts:
        if alert.get('pct_of_limit', 0) > 90 and not alert.get('suppressed'):
            try:
                notify(
                    'LOAD_BREACH', None,
                    {
                        'load_kw':  alert.get('load_kw'),
                        'limit_kw': SANCTIONED_LIMIT_KW,
                        'pct':      alert.get('pct_of_limit'),
                    }
                )
            except Exception as exc:
                print(f"[ems_agent] notify() failed for LOAD_BREACH: {exc}")

    return alerts


def _get_ems_action(severity, pct_of_limit, top_floor):
    """Rule-based recommended action — no AI needed for EMS alerts"""
    if severity == 'CRITICAL':
        return (f"Load at {pct_of_limit}% of sanctioned limit — immediate load shedding required. "
                f"Shift non-essential HVAC/lighting on Floor {top_floor} to reduce draw now.")
    else:
        return (f"Load at {pct_of_limit}% of sanctioned limit — approaching threshold. "
                f"Stagger HVAC startup and monitor Floor {top_floor} over the next hour.")


def get_floor_breakdown(ems_data):
    """
    Returns the latest load reading per floor as a list of dicts,
    sorted by floor number.
    """
    latest_by_floor = {}
    for r in ems_data:
        key = r['floor']
        if key not in latest_by_floor or r['timestamp'] > latest_by_floor[key]['timestamp']:
            latest_by_floor[key] = r

    breakdown = [{
        'floor':               floor,
        'load_kw':             reading['load_kw'],
        'pct_of_limit':        reading['pct_of_limit'],
        'sanctioned_limit_kw': reading['sanctioned_limit_kw'],
        'timestamp':           reading['timestamp'],
    } for floor, reading in latest_by_floor.items()]

    breakdown.sort(key=lambda x: x['floor'])
    return breakdown


def get_energy_civil_score(ems_data):
    """
    Composite 0-100 compliance score for the last 7 days.
    Deducts 10 points per WARNING breach, 20 points per CRITICAL breach.
    """
    cutoff = datetime.now() - timedelta(days=7)

    # Bucket readings by timestamp -> total building load at that time
    totals_by_timestamp = {}
    for r in ems_data:
        ts = datetime.strptime(r['timestamp'], '%Y-%m-%d %H:%M')
        if ts < cutoff:
            continue
        totals_by_timestamp.setdefault(r['timestamp'], 0)
        totals_by_timestamp[r['timestamp']] += r['load_kw']

    warning_breaches  = 0
    critical_breaches = 0

    for total_kw in totals_by_timestamp.values():
        pct = (total_kw / SANCTIONED_LIMIT_KW) * 100
        if pct >= CRITICAL_PCT:
            critical_breaches += 1
        elif pct >= WARNING_PCT:
            warning_breaches += 1

    deductions = (warning_breaches * 10) + (critical_breaches * 20)
    score = max(0, 100 - deductions)

    if score >= 80:
        rating = 'Good'
    elif score >= 50:
        rating = 'Moderate'
    else:
        rating = 'Poor'

    return {
        'score':              score,
        'rating':             rating,
        'breaches_this_month': warning_breaches + critical_breaches,
        'warning_breaches':   warning_breaches,
        'critical_breaches':  critical_breaches,
    }


def get_cost_analysis(ems_data):
    """
    Aggregates the cost_inr field (added in data/generate_ems.py) into
    today/yesterday/month-to-date totals, a per-floor breakdown for today,
    the most expensive floor, peak vs. off-peak cost split, and a simple
    30-day projection.
    """
    now = datetime.now()
    today_str     = now.strftime('%Y-%m-%d')
    yesterday_str = (now - timedelta(days=1)).strftime('%Y-%m-%d')
    month_prefix  = now.strftime('%Y-%m')

    today_cost     = 0.0
    yesterday_cost = 0.0
    mtd_cost       = 0.0
    peak_hour_cost    = 0.0
    offpeak_hour_cost = 0.0
    per_floor_cost_today = {}

    for r in ems_data:
        date_part = r['timestamp'][:10]
        cost = r.get('cost_inr', 0) or 0

        if date_part == today_str:
            today_cost += cost
            per_floor_cost_today[r['floor']] = per_floor_cost_today.get(r['floor'], 0) + cost

            if r.get('tariff_type') == 'peak':
                peak_hour_cost += cost
            elif r.get('tariff_type') == 'offpeak':
                offpeak_hour_cost += cost

        if date_part == yesterday_str:
            yesterday_cost += cost
        if date_part.startswith(month_prefix):
            mtd_cost += cost

    per_floor_cost_today = {floor: round(cost, 2) for floor, cost in per_floor_cost_today.items()}

    most_expensive_floor = None
    most_expensive_floor_cost = None
    if per_floor_cost_today:
        most_expensive_floor = max(per_floor_cost_today, key=per_floor_cost_today.get)
        most_expensive_floor_cost = per_floor_cost_today[most_expensive_floor]

    return {
        'today_cost_inr':            round(today_cost, 2),
        'yesterday_cost_inr':        round(yesterday_cost, 2),
        'mtd_cost_inr':              round(mtd_cost, 2),
        'per_floor_cost_today':      per_floor_cost_today,
        'most_expensive_floor':      most_expensive_floor,
        'most_expensive_floor_cost': most_expensive_floor_cost,
        'peak_hour_cost':            round(peak_hour_cost, 2),
        'offpeak_hour_cost':         round(offpeak_hour_cost, 2),
        'projected_month_cost':      round(today_cost * 30, 2),
        'currency':                  'INR',
        'tariff_zone':               'Tamil Nadu Industrial',
    }


# ── Demo holiday calendar ──────────────────────────────────────────────────────
# Hardcoded for the POC — extend/replace with a real calendar feed later.
HARDCODED_HOLIDAYS = ['2026-08-15']   # Independence Day (demo placeholder)


def get_week_forecast(ems_data):
    """
    Predicts the next 7 days' peak building load using historical EMS data
    plus calendar awareness (weekday pattern, weekends, Mondays, Fridays,
    and a hardcoded demo holiday calendar).

    Base prediction = average historical peak load for that weekday,
    adjusted by a multiplier for the day's calendar context.
    """
    now = datetime.now()

    # ── Aggregate historical readings into per-date peak load + peak hour ────
    hourly_totals = {}   # (date_str, hour) -> summed load_kw across floors
    for r in ems_data:
        ts = datetime.strptime(r['timestamp'], '%Y-%m-%d %H:%M')
        key = (ts.strftime('%Y-%m-%d'), ts.hour)
        hourly_totals[key] = hourly_totals.get(key, 0) + r['load_kw']

    daily_peak      = {}   # date_str -> peak total load that day
    daily_peak_hour = {}   # date_str -> hour that peak occurred
    for (date_str, hour), total in hourly_totals.items():
        if date_str not in daily_peak or total > daily_peak[date_str]:
            daily_peak[date_str]      = total
            daily_peak_hour[date_str] = hour

    today_str = now.strftime('%Y-%m-%d')
    historical_dates = [d for d in daily_peak if d != today_str]   # exclude today — it's a partial day

    weekday_peaks      = {}   # weekday(0-6) -> [peak_kw, ...]
    weekday_peak_hours = {}   # weekday(0-6) -> [hour, ...]
    for date_str in historical_dates:
        wd = datetime.strptime(date_str, '%Y-%m-%d').weekday()
        weekday_peaks.setdefault(wd, []).append(daily_peak[date_str])
        weekday_peak_hours.setdefault(wd, []).append(daily_peak_hour[date_str])

    overall_avg_peak = (
        sum(daily_peak[d] for d in historical_dates) / len(historical_dates)
        if historical_dates else 0
    )

    def _avg_peak_for_weekday(wd):
        values = weekday_peaks.get(wd)
        return (sum(values) / len(values)) if values else overall_avg_peak

    def _typical_peak_hour_for_weekday(wd):
        hours = weekday_peak_hours.get(wd)
        return round(sum(hours) / len(hours)) if hours else 11   # 11am sane fallback

    def _format_hour_label(hour):
        hour = int(hour) % 24
        period = 'AM' if hour < 12 else 'PM'
        display_hour = hour % 12 or 12
        return f"{display_hour}:00 {period}"

    forecast = []

    for i in range(1, 8):   # next 7 days, starting tomorrow
        day = now + timedelta(days=i)
        date_str = day.strftime('%Y-%m-%d')
        wd = day.weekday()

        is_weekend    = wd >= 5
        is_holiday    = date_str in HARDCODED_HOLIDAYS
        prev_day_str  = (day - timedelta(days=1)).strftime('%Y-%m-%d')
        is_day_after_holiday = prev_day_str in HARDCODED_HOLIDAYS
        is_monday_after_weekend = wd == 0   # Monday always follows the weekend
        is_friday     = wd == 4

        if is_holiday:
            multiplier = 0.25
            event_note = "Public holiday — reduced load expected"
        elif is_day_after_holiday:
            multiplier = 1.40
            event_note = "Day after holiday — rebound spike expected"
        elif is_monday_after_weekend:
            multiplier = 1.35
            event_note = "Monday spike expected"
        elif is_friday:
            multiplier = 0.85
            event_note = "Early exits expected"
        elif is_weekend:
            multiplier = 0.40
            event_note = "Weekend — skeleton staff"
        else:
            multiplier = 1.0
            event_note = ""

        predicted_peak_kw = round(_avg_peak_for_weekday(wd) * multiplier, 1)

        if predicted_peak_kw > 450:
            risk_level = 'HIGH'
        elif predicted_peak_kw > 360:
            risk_level = 'MODERATE'
        else:
            risk_level = 'LOW'

        forecast.append({
            'date':                date_str,
            'day_label':           day.strftime('%a'),
            'predicted_peak_kw':   predicted_peak_kw,
            'predicted_peak_time': _format_hour_label(_typical_peak_hour_for_weekday(wd)),
            'risk_level':          risk_level,
            'is_weekend':          is_weekend,
            'is_holiday':          is_holiday,
            'event_note':          event_note,
        })

    return forecast


if __name__ == '__main__':
    ems_data = generate_ems_data()

    alerts = analyse_ems(ems_data)
    print(f"\nEMS Predictor found {len(alerts)} alerts:")
    for a in alerts:
        print(f"[{a['severity']}] Load {a['load_kw']} kW ({a['pct_of_limit']}% of limit)")
        print(f"Action: {a['action']}\n")

    print("Floor breakdown:")
    for f in get_floor_breakdown(ems_data):
        print(f"  Floor {f['floor']}: {f['load_kw']} kW ({f['pct_of_limit']}%)")

    print("\nEnergy/Civil compliance score:")
    print(get_energy_civil_score(ems_data))

    print("\nCost analysis:")
    print(get_cost_analysis(ems_data))

    print("\nTomorrow's forecast:")
    print(predict_tomorrow_peak())

    print("\n7-day load forecast:")
    for day in get_week_forecast(ems_data):
        print(f"  {day['date']} ({day['day_label']}): {day['predicted_peak_kw']} kW @ "
              f"{day['predicted_peak_time']} — {day['risk_level']}"
              f"{' — ' + day['event_note'] if day['event_note'] else ''}")
