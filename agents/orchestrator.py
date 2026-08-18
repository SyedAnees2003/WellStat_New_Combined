# ─────────────────────────────────────────────────────────────────────────────
# AGENT 6 — CENTRAL ORCHESTRATOR
# Collects all agent outputs, applies priority logic,
# detects cross-domain correlations, generates daily briefing
# This is the brain — it coordinates all other agents
# ─────────────────────────────────────────────────────────────────────────────

import os
from anthropic import Anthropic
from datetime import datetime
from agents.notification_agent import notify

client = Anthropic(api_key=os.environ.get("ANTHROPIC_API_KEY"))

PRIORITY = {'CRITICAL': 1, 'HIGH': 2, 'WARNING': 3, 'MEDIUM': 4, 'LOW': 5}


def orchestrate(iaq_alerts, ems_alerts, device_results, footfall_data, billing_alerts):
    """
    Main orchestration function.
    Combines all agent signals, applies cross-domain logic,
    returns prioritised action list and building health score.
    """
    all_alerts    = []
    correlations  = []
    
    # ── Merge IAQ alerts — suppress if device fault confirmed ─────────────────
    device_faults = {t['device_id'] for t in device_results.get('tickets', [])}
    
    for alert in iaq_alerts:
        if alert.get('suppress_iaq_alert') or alert['device_id'] in device_faults:
            alert['suppressed']          = True
            alert['suppression_reason']  = 'Device fault confirmed by Device Health Monitor'
            alert['severity']            = 'INFO'   # downgrade, don't remove
        all_alerts.append(alert)
    
    # ── Add EMS alerts ────────────────────────────────────────────────────────
    all_alerts.extend(ems_alerts)

    # ── Auto-trigger notifications for critical, non-suppressed alerts ───────
    for alert in all_alerts:
        if alert.get('severity') == 'CRITICAL' and not alert.get('suppressed'):
            if alert.get('type') == 'AIR_QUALITY':
                try:
                    notify(
                        'IAQ_CRITICAL', alert.get('floor'),
                        {
                            'co2':  alert.get('metrics', {}).get('co2'),
                            'pm25': alert.get('metrics', {}).get('pm25'),
                        }
                    )
                except Exception as exc:
                    print(f"[orchestrator] notify() failed for IAQ_CRITICAL: {exc}")

            if alert.get('type') == 'DEVICE_FAULT':
                try:
                    notify(
                        'DEVICE_FAULT', alert.get('floor'),
                        {
                            'device_id':  alert.get('device_id'),
                            'fault_type': alert.get('fault_type'),
                        }
                    )
                except Exception as exc:
                    print(f"[orchestrator] notify() failed for DEVICE_FAULT: {exc}")

    # ── Cross-domain correlation — empty floor + active HVAC ─────────────────
    if footfall_data:
        latest_count = footfall_data[-1]['person_count'] if footfall_data else 0

        # Check if building is near-empty but EMS shows significant load
        if latest_count < 5 and any(a.get('load_pct', 0) > 40 for a in ems_alerts):
            correlations.append({
                'type':        'CROSS_DOMAIN',
                'severity':    'WARNING',
                'source':      'ORCHESTRATOR',
                'description': f"Building occupancy is {latest_count} people but electricity load remains elevated.",
                'action':      "Review active HVAC zones. Consider reducing setpoints on unoccupied floors.",
                'agents':      ['FOOTFALL_INTELLIGENCE', 'EMS_PREDICTOR'],
                'timestamp':   datetime.now().strftime('%Y-%m-%d %H:%M'),
            })

    # ── Auto-trigger notifications for cross-domain correlations ──────────────
    for correlation in correlations:
        if correlation.get('type') == 'CROSS_DOMAIN':
            try:
                notify(
                    'OCCUPANCY_WASTE', correlation.get('floor'),
                    {'occupancy': 5, 'load_pct': 40},
                    saving_inr=1900
                )
            except Exception as exc:
                print(f"[orchestrator] notify() failed for OCCUPANCY_WASTE: {exc}")

    # ── Sort by priority ──────────────────────────────────────────────────────
    all_alerts.sort(key=lambda x: PRIORITY.get(x.get('severity', 'LOW'), 5))
    
    # ── Building health score ─────────────────────────────────────────────────
    health_score = _calculate_health_score(iaq_alerts, ems_alerts, device_results, footfall_data)
    
    return {
        'alerts':        all_alerts,
        'correlations':  correlations,
        'health_score':  health_score,
        'open_tickets':  device_results.get('tickets', []),
        'generated_at':  datetime.now().strftime('%Y-%m-%d %H:%M'),
    }


def _calculate_health_score(iaq_alerts, ems_alerts, device_results, footfall_data):
    """
    Composite 0-100 building health score.
    Weighted from 5 components matching the architecture document.
    """
    # IAQ score: 100 minus deductions per alert severity
    iaq_deductions  = sum(20 if a.get('severity') == 'CRITICAL' else 10 for a in iaq_alerts if not a.get('suppressed'))
    iaq_score       = max(0, 100 - iaq_deductions)
    
    # EMS score: based on current load vs limit
    ems_score = 85  # default if no alerts
    for alert in ems_alerts:
        pct = alert.get('load_pct', 0)
        if pct > 95:   ems_score = 20
        elif pct > 80: ems_score = 55
        elif pct > 65: ems_score = 75
    
    # Device score: from Device Health Monitor summary
    device_score = device_results.get('summary', {}).get('health_score', 100)
    
    # Occupancy efficiency: placeholder — full logic in footfall agent
    occupancy_score = 80
    
    # Open items score: deduct per open ticket
    open_tickets  = len(device_results.get('tickets', []))
    items_score   = max(0, 100 - (open_tickets * 15))
    
    # Weighted composite
    composite = round(
        iaq_score       * 0.30 +
        ems_score       * 0.25 +
        occupancy_score * 0.20 +
        device_score    * 0.15 +
        items_score     * 0.10
    )
    
    return {
        'composite':        composite,
        'status':           'Healthy' if composite >= 75 else 'At Risk' if composite >= 50 else 'Critical',
        'components': {
            'iaq':          iaq_score,
            'ems':          ems_score,
            'occupancy':    occupancy_score,
            'device':       device_score,
            'open_items':   items_score,
        }
    }


def generate_morning_briefing(orchestration_result, use_ai=True):
    """
    Generates the daily morning briefing from orchestrated results.
    use_ai=True: Claude writes the briefing in natural language
    use_ai=False: rule-based template (token-safe fallback)
    """
    result = orchestration_result
    score  = result['health_score']['composite']
    alerts = [a for a in result['alerts'] if not a.get('suppressed')]
    
    if not use_ai:
        # Token-safe fallback
        return f"""MORNING BRIEFING — {result['generated_at']}
Building Health Score: {score}/100 ({result['health_score']['status']})
Active alerts: {len(alerts)}
Open maintenance tickets: {len(result['open_tickets'])}
Cross-domain correlations: {len(result['correlations'])}
Recommended focus: {'Address Critical alerts first.' if any(a.get('severity')=='CRITICAL' for a in alerts) else 'No critical issues. Monitor ongoing warnings.'}"""
    
    # Claude generates the briefing
    context = f"""Building health score: {score}/100 ({result['health_score']['status']})
Active alerts: {len(alerts)} (Critical: {sum(1 for a in alerts if a.get('severity')=='CRITICAL')}, Warning: {sum(1 for a in alerts if a.get('severity')=='WARNING')})
Open maintenance tickets: {len(result['open_tickets'])}
Suppressed alerts (device faults, not real events): {sum(1 for a in result['alerts'] if a.get('suppressed'))}
Cross-domain correlations found: {len(result['correlations'])}"""
    
    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=200,
        messages=[{"role": "user", "content": f"""You are the WellStat building orchestrator. 
Write a morning briefing for the building manager. 3-4 sentences. 
Plain text only. No markdown. Be specific and direct.

Data: {context}"""}]
    )
    
    return response.content[0].text


if __name__ == '__main__':
    # Run full orchestration test
    from data.generate_iaq import generate_iaq_data
    from data.generate_devices import get_device_registry
    from agents.iaq_agent import analyse_iaq
    from agents.device_agent import analyse_devices
    from vision.people_counter import generate_demo_occupancy
    
    print("Running orchestration test...\n")
    
    iaq_data  = generate_iaq_data()
    devices   = get_device_registry()
    footfall  = generate_demo_occupancy()
    
    iaq_alerts     = analyse_iaq(iaq_data, devices)
    device_results = analyse_devices(devices)
    
    result = orchestrate(iaq_alerts, [], device_results, footfall, [])
    
    print(f"Building Health Score: {result['health_score']['composite']}/100")
    print(f"Total alerts: {len(result['alerts'])}")
    print(f"Correlations: {len(result['correlations'])}")
    print(f"\nMorning Briefing (rule-based):")
    print(generate_morning_briefing(result, use_ai=False))