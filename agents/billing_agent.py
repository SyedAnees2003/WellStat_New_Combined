# ─────────────────────────────────────────────────────────────────────────────
# AGENT 4 — BILLING ANOMALY DETECTOR
# Generates its own dummy tenant utility bills (no external data dependency)
# Flags anomalous bills vs. last month / same month last year
# Produces per-tenant monthly summaries for the billing dashboard
# ─────────────────────────────────────────────────────────────────────────────

import random
from datetime import datetime

TENANTS    = ["GWC Data.AI", "ELCOT SEZ", "Meridian Finance"]
BILL_TYPES = ["electricity", "water", "government_levy"]

# Realistic monthly base ranges per bill type (in INR)
BASE_RANGES = {
    "electricity":      (80_000, 150_000),
    "water":            (15_000, 30_000),
    "government_levy":  (5_000, 12_000),
}

WARNING_YOY_PCT    = 40   # % above same month last year
WARNING_MOM_PCT    = 60   # % above last month
CRITICAL_MOM_PCT   = 150  # % above last month treated as CRITICAL


def _shift_month(dt, months_delta):
    """Shifts a datetime (day=1) by months_delta months, positive or negative."""
    total = dt.year * 12 + (dt.month - 1) + months_delta
    year  = total // 12
    month = total % 12 + 1
    return dt.replace(year=year, month=month, day=1)


def _shift_year(month_str, years_delta):
    """Shifts a 'YYYY-MM' string by years_delta years."""
    dt = datetime.strptime(month_str, '%Y-%m')
    return dt.replace(year=dt.year + years_delta).strftime('%Y-%m')


def generate_dummy_bills():
    """
    Creates 3 tenants x 3 months (current + previous 2) of utility bills,
    covering electricity, water, and government_levy.
    Injects one anomaly: GWC Data.AI's electricity bill for the
    current month is 3.4x last month's amount.
    """
    bills = []
    now = datetime.now().replace(day=1)
    months = [_shift_month(now, -i) for i in (2, 1, 0)]   # oldest -> newest

    for tenant in TENANTS:
        for bill_type in BILL_TYPES:
            low, high = BASE_RANGES[bill_type]
            base_amount = random.uniform(low, high)

            monthly_amounts = []
            for i, month in enumerate(months):
                # Small realistic month-to-month variation
                amount = round(base_amount * random.uniform(0.92, 1.08), 2)
                monthly_amounts.append(amount)

            # ── Inject anomaly ──────────────────────────────────────────────
            if tenant == "GWC Data.AI" and bill_type == "electricity":
                monthly_amounts[-1] = round(monthly_amounts[-2] * 3.4, 2)

            for month, amount in zip(months, monthly_amounts):
                bills.append({
                    'tenant':    tenant,
                    'bill_type': bill_type,
                    'month':     month.strftime('%Y-%m'),
                    'amount':    amount,
                })

    return bills


def analyse_billing(bills):
    """
    Detects anomalous bills.
    Flags a bill if it is >40% above the same month last year (when that
    data is available) or >60% above the previous month.
    Returns a list of anomaly dicts.
    """
    anomalies = []

    # Group bills by (tenant, bill_type), sorted by month
    grouped = {}
    for b in bills:
        key = (b['tenant'], b['bill_type'])
        grouped.setdefault(key, []).append(b)

    for (tenant, bill_type), records in grouped.items():
        records.sort(key=lambda r: r['month'])
        if len(records) < 2:
            continue

        current  = records[-1]
        previous = records[-2]

        pct_increase_mom = round(
            ((current['amount'] - previous['amount']) / previous['amount']) * 100, 1
        )

        # Same month last year — only checked if that data exists in this set
        yoy_record = next(
            (r for r in records if r['month'] == _same_month_last_year(current['month'])),
            None
        )
        pct_increase_yoy = None
        if yoy_record:
            pct_increase_yoy = round(
                ((current['amount'] - yoy_record['amount']) / yoy_record['amount']) * 100, 1
            )

        breach_mom = pct_increase_mom > WARNING_MOM_PCT
        breach_yoy = pct_increase_yoy is not None and pct_increase_yoy > WARNING_YOY_PCT

        if breach_mom or breach_yoy:
            severity = 'CRITICAL' if pct_increase_mom > CRITICAL_MOM_PCT else 'WARNING'

            anomalies.append({
                'tenant':          tenant,
                'bill_type':       bill_type,
                'current_amount':  current['amount'],
                'previous_amount': previous['amount'],
                'pct_increase':    pct_increase_mom,
                'pct_increase_yoy': pct_increase_yoy,
                'severity':        severity,
                'probable_cause':  _get_probable_cause(bill_type, pct_increase_mom),
                'action':          _get_action(tenant, bill_type, pct_increase_mom, severity),
                'month':           current['month'],
            })

    return anomalies


def _same_month_last_year(month_str):
    return _shift_year(month_str, -1)


def _get_probable_cause(bill_type, pct_increase):
    if bill_type == 'electricity':
        if pct_increase > 150:
            return "Sudden equipment/load change, meter fault, or unauthorised sub-metering draw."
        return "Increased HVAC/equipment usage or seasonal load increase."
    elif bill_type == 'water':
        return "Possible leak, increased occupancy, or billing meter misread."
    else:
        return "Government levy/tax rate revision or reassessment."


def _get_action(tenant, bill_type, pct_increase, severity):
    if severity == 'CRITICAL':
        return (f"Immediately verify {tenant}'s {bill_type} meter reading and inspect for faults "
                f"or unauthorised load — bill increased {pct_increase}% month-on-month.")
    return (f"Review {tenant}'s {bill_type} usage pattern and confirm the {pct_increase}% "
            f"increase against actual consumption before invoicing.")


def get_tenant_summary(bills):
    """Returns per-tenant, per-month totals across all bill types."""
    summary = {}
    for b in bills:
        tenant_summary = summary.setdefault(b['tenant'], {})
        month_total = tenant_summary.setdefault(b['month'], 0)
        tenant_summary[b['month']] = round(month_total + b['amount'], 2)

    result = []
    for tenant, months in summary.items():
        for month, total in sorted(months.items()):
            result.append({'tenant': tenant, 'month': month, 'total_amount': total})

    return result


if __name__ == '__main__':
    bills = generate_dummy_bills()
    print(f"Generated {len(bills)} bills across {len(TENANTS)} tenants\n")

    anomalies = analyse_billing(bills)
    print(f"Billing anomalies found: {len(anomalies)}")
    for a in anomalies:
        print(f"[{a['severity']}] {a['tenant']} — {a['bill_type']}: "
              f"₹{a['previous_amount']} -> ₹{a['current_amount']} ({a['pct_increase']}% MoM)")
        print(f"  Cause: {a['probable_cause']}")
        print(f"  Action: {a['action']}\n")

    print("Tenant monthly summary:")
    for row in get_tenant_summary(bills):
        print(f"  {row['tenant']} — {row['month']}: ₹{row['total_amount']}")
