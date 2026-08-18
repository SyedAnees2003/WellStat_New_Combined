# ─────────────────────────────────────────────────────────────────────────────
# AGENT 1 — IAQ GUARDIAN
# Analyses air quality readings, detects threshold breaches and device faults
# Uses Claude API to generate natural language action items
# Returns structured alert objects to the orchestrator
# ─────────────────────────────────────────────────────────────────────────────

import os
from anthropic import Anthropic
from datetime import datetime
from data.generate_iaq import IAQ_THRESHOLDS

client = Anthropic(api_key=os.environ.get("ANTHROPIC_API_KEY"))

# ── Core detection logic ──────────────────────────────────────────────────────

def analyse_iaq(iaq_data, device_registry):
    """
    Runs all checks on the latest IAQ readings.
    Returns a list of alert dicts — one per issue found.
    """
    alerts = []
    
    # Get the most recent reading per device
    latest = {}
    for r in iaq_data:
        key = r['device_id']
        if key not in latest or r['timestamp'] > latest[key]['timestamp']:
            latest[key] = r
    
    device_status = {d['device_id']: d for d in device_registry}
    
    for device_id, reading in latest.items():
        device = device_status.get(device_id, {})
        
        # ── DEVICE FAULT CHECK ────────────────────────────────────────────────
        # If device is flagged as FAULT or OFFLINE in registry,
        # raise a device alert — NOT an air quality alert
        if device.get('status') in ['FAULT', 'OFFLINE']:
            alerts.append({
                'type':        'DEVICE_FAULT',
                'severity':    'WARNING',
                'device_id':   device_id,
                'floor':       reading['floor'],
                'room':        reading['room'],
                'fault_type':  device.get('fault_type'),
                'message':     f"Device {device_id} is {device.get('status')} — this is a hardware issue, not an air quality event.",
                'action':      f"Raise maintenance ticket for {device.get('location_label')}. Do not escalate as air quality alert.",
                'timestamp':   datetime.now().strftime('%Y-%m-%d %H:%M'),
                'source':      'IAQ_GUARDIAN',
                'suppress_iaq_alert': True,    # tells orchestrator to suppress air quality escalation
            })
            continue    # skip air quality checks for faulty devices
        
        # ── THRESHOLD BREACH CHECK ────────────────────────────────────────────
        issues = []
        
        co2 = reading['co2']
        if co2 > IAQ_THRESHOLDS['co2']['critical']:
            issues.append(('co2', co2, 'CRITICAL', f"CO₂ at {co2} ppm — well above critical threshold of 1,500 ppm"))
        elif co2 > IAQ_THRESHOLDS['co2']['warning']:
            issues.append(('co2', co2, 'WARNING', f"CO₂ at {co2} ppm — above warning threshold of 1,000 ppm"))
        
        pm25 = reading['pm25']
        if pm25 > IAQ_THRESHOLDS['pm25']['critical']:
            issues.append(('pm25', pm25, 'CRITICAL', f"PM2.5 at {pm25} µg/m³ — critical level"))
        elif pm25 > IAQ_THRESHOLDS['pm25']['warning']:
            issues.append(('pm25', pm25, 'WARNING', f"PM2.5 at {pm25} µg/m³ — elevated"))
        
        if issues:
            worst_severity = 'CRITICAL' if any(i[2] == 'CRITICAL' for i in issues) else 'WARNING'
            issue_summary  = '; '.join(i[3] for i in issues)
            
            alerts.append({
                'type':      'AIR_QUALITY',
                'severity':  worst_severity,
                'device_id': device_id,
                'floor':     reading['floor'],
                'room':      reading['room'],
                'metrics':   {k: reading[k] for k in ['co2','pm25','temperature','humidity','voc']},
                'issues':    issue_summary,
                'timestamp': datetime.now().strftime('%Y-%m-%d %H:%M'),
                'source':    'IAQ_GUARDIAN',
                'suppress_iaq_alert': False,
            })
    
    return alerts


def get_action_item(alert, use_ai=True):
    """
    Generates a human-readable action item for an alert.
    use_ai=True: calls Claude API for natural language output
    use_ai=False: returns rule-based fallback (used when tokens low)
    """
    if not use_ai:
        # Fallback — no AI needed, pure rule-based
        if alert['type'] == 'DEVICE_FAULT':
            return f"Dispatch engineer to {alert['floor']} Floor Room {alert['room']}. Device {alert['device_id']} is {alert['fault_type']}. Check power and network connection."
        else:
            return f"Increase fresh air intake to Floor {alert['floor']} Room {alert['room']}. {alert['issues']}. Check HVAC settings."
    
    # Claude generates a specific, actionable message
    prompt = f"""You are the IAQ Guardian agent for a smart building system.
    
Alert details:
- Type: {alert['type']}
- Floor: {alert['floor']}, Room: {alert['room']}
- Issue: {alert.get('issues') or alert.get('fault_type')}
- Device: {alert['device_id']}

Write ONE specific action item for the building manager. 
2 sentences maximum. Use exact floor and room numbers.
No bullet points. No markdown. Plain text only.
Start with the most urgent action."""

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=150,
        messages=[{"role": "user", "content": prompt}]
    )
    
    return response.content[0].text


if __name__ == '__main__':
    from data.generate_iaq import generate_iaq_data
    from data.generate_devices import get_device_registry
    
    iaq_data  = generate_iaq_data()
    devices   = get_device_registry()
    alerts    = analyse_iaq(iaq_data, devices)
    
    print(f"\nIAQ Guardian found {len(alerts)} alerts:\n")
    for alert in alerts:
        print(f"[{alert['severity']}] Floor {alert['floor']} Room {alert['room']} — {alert['type']}")
        action = get_action_item(alert, use_ai=False)   # set True to use Claude
        print(f"Action: {action}\n")