# ─────────────────────────────────────────────────────────────────────────────
# NOTIFICATION AGENT
# Sends proactive notifications to building controllers when other agents
# detect an actionable event (occupancy waste, critical air quality, an
# electricity load breach, a device fault, or a billing anomaly).
# For the POC: Microsoft Teams via incoming webhook, with Email via SMTP
# as an alternate/fallback channel. Channel selection is entirely driven
# by .env — nothing here needs to change per deployment.
# ─────────────────────────────────────────────────────────────────────────────

import os
import json
import smtplib
from email.mime.text import MIMEText
from datetime import datetime

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

import requests

# ── Config read from .env ────────────────────────────────────────────────────

TEAMS_WEBHOOK_URL   = os.environ.get('TEAMS_WEBHOOK_URL', '')
NOTIFY_CHANNEL       = os.environ.get('NOTIFY_CHANNEL', 'NONE').strip().upper()
NOTIFICATION_EMAIL   = os.environ.get('NOTIFICATION_EMAIL', '')
SMTP_HOST            = os.environ.get('SMTP_HOST', 'smtp.gmail.com')
SMTP_PORT            = int(os.environ.get('SMTP_PORT', '465'))
SMTP_USER            = os.environ.get('SMTP_USER', '')
SMTP_PASSWORD        = os.environ.get('SMTP_PASSWORD', '')

REQUEST_TIMEOUT_SECONDS = 10

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOG_PATH     = os.path.join(PROJECT_ROOT, 'vision', 'notifications_log.json')

BUILDING_NAME = "WellStat CBP"   # no building context is passed into notify() yet —
                                  # this is the placeholder label used in every message


# ─────────────────────────────────────────────────────────────────────────────
# TRIGGER CONDITIONS
# These are the conditions upstream agents/orchestrator.py should use to
# decide when to call notify() with each event_type:
#
#   OCCUPANCY_WASTE  — occupancy < 10 people AND floor load > 40% of the
#                       per-floor sanctioned limit
#     e.g. "Floor 2 has only 8 people. HVAC running at 68%.
#           Recommend reducing AC setpoint. Saving: ₹1,200"
#
#   IAQ_CRITICAL     — CO2 > 1500 ppm OR PM2.5 > 55 µg/m³
#     e.g. "Floor 3 Room 2 air quality CRITICAL.
#           CO2 at 1,680 ppm. Immediate ventilation required."
#
#   LOAD_BREACH      — total building load > 90% of the sanctioned limit
#     e.g. "Building load at 92%. Breach risk in 15 minutes.
#           Stagger AC: Floor 4 reduce 3°C, Floor 5 reduce 2°C"
#
#   DEVICE_FAULT     — a device transitions to FAULT or OFFLINE status
#     e.g. "Device IAQ-F3R2 flatlined Floor 3 Room 2.
#           Dispatch engineer. Not an air quality event."
#
#   BILLING_ANOMALY  — a tenant bill is > 100% above the same bill type's
#                       amount last month
#     e.g. "GWC Technologies electricity bill: ₹3.5L
#           +240% vs last month. Verify meter immediately."
# ─────────────────────────────────────────────────────────────────────────────


def _fmt_inr(amount):
    """Formats a rupee amount, using L (lakh) shorthand for large bills."""
    if amount is None:
        return "N/A"
    if amount >= 100_000:
        return f"₹{amount / 100_000:.1f}L"
    return f"₹{amount:,.0f}"


def _detected_and_action(event_type, floor, details):
    """
    Builds the "what was detected" line and the recommended-action line
    for a given event_type, using whatever fields are present in
    `details`. Falls back to generic wording for any missing field so a
    partially-populated details dict still produces a sensible message.
    """
    floor_label = f"Floor {floor}" if floor is not None else "Building-wide"

    if event_type == 'OCCUPANCY_WASTE':
        occupancy = details.get('occupancy', '?')
        load_pct  = details.get('load_pct', details.get('floor_load_pct', '?'))
        detected  = f"{floor_label} has only {occupancy} people. HVAC running at {load_pct}%."
        action    = details.get('recommended_action', 'Recommend reducing AC setpoint.')

    elif event_type == 'IAQ_CRITICAL':
        room = details.get('room')
        location = f"{floor_label} Room {room}" if room is not None else floor_label
        co2  = details.get('co2')
        pm25 = details.get('pm25')
        if co2 is not None and co2 > 1500:
            metric_text = f"CO2 at {co2:,.0f} ppm."
        elif pm25 is not None and pm25 > 55:
            metric_text = f"PM2.5 at {pm25} µg/m³."
        else:
            metric_text = "Air quality reading is critical."
        detected = f"{location} air quality CRITICAL. {metric_text}"
        action   = details.get('recommended_action', 'Immediate ventilation required.')

    elif event_type == 'LOAD_BREACH':
        pct     = details.get('pct_of_limit', details.get('load_pct', '?'))
        minutes = details.get('minutes_to_breach', 15)
        detected = f"Building load at {pct}%. Breach risk in {minutes} minutes."
        action   = details.get('recommended_action', 'Stagger AC startup across floors to reduce load.')

    elif event_type == 'DEVICE_FAULT':
        device_id  = details.get('device_id', 'UNKNOWN')
        room       = details.get('room')
        fault_type = details.get('fault_type', 'FAULT')
        location   = f"{floor_label} Room {room}" if room is not None else floor_label
        verb = 'flatlined' if fault_type.upper() == 'FLATLINE' else fault_type.lower()
        detected = f"Device {device_id} {verb} {location}."
        action   = details.get('recommended_action', 'Dispatch engineer. Not an air quality event.')

    elif event_type == 'BILLING_ANOMALY':
        tenant     = details.get('tenant', 'Tenant')
        bill_type  = details.get('bill_type', 'electricity')
        amount     = details.get('current_amount')
        pct        = details.get('pct_increase')
        pct_text   = f"+{pct}% vs last month" if pct is not None else "significantly above last month"
        detected   = f"{tenant} {bill_type} bill: {_fmt_inr(amount)} {pct_text}."
        action     = details.get('recommended_action', 'Verify meter immediately.')

    else:
        detected = f"{floor_label}: {event_type.replace('_', ' ').title()} detected."
        action   = details.get('recommended_action', 'Review and take appropriate action.')

    return detected, action


def build_message(event_type, floor, details, saving_inr):
    """
    Builds the full formatted plain-text notification message for a
    trigger event.
    """
    details = details or {}
    detected, action = _detected_and_action(event_type, floor, details)
    now_str = datetime.now().strftime('%Y-%m-%d %I:%M %p')

    floor_label = f"Floor {floor}" if floor is not None else "Building-wide"

    lines = [
        f"⚠️ {BUILDING_NAME} Alert",
        "",
        floor_label,
        "",
        detected,
        "",
        f"Recommended action: {action}",
    ]

    if saving_inr is not None:
        lines.append(f"Estimated saving: ₹{saving_inr:,.0f}")

    lines.append("")
    lines.append(now_str)
    lines.append("— WellStat Cognitive Building Platform")

    return "\n".join(lines)


def send_teams(message):
    """
    POSTs a plain-text message to the configured Teams incoming webhook.
    Returns {success: bool, status_code: int|None, error: str|None}.
    """
    if not TEAMS_WEBHOOK_URL:
        return {'success': False, 'status_code': None, 'error': 'TEAMS_WEBHOOK_URL is not configured.'}

    try:
        response = requests.post(
            TEAMS_WEBHOOK_URL,
            json={'text': message},
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        success = 200 <= response.status_code < 300
        return {
            'success':     success,
            'status_code': response.status_code,
            'error':       None if success else f"Teams webhook returned status {response.status_code}: {response.text[:300]}",
        }
    except requests.exceptions.Timeout:
        return {'success': False, 'status_code': None, 'error': f"Teams webhook did not respond within {REQUEST_TIMEOUT_SECONDS}s."}
    except requests.exceptions.MissingSchema:
        return {'success': False, 'status_code': None, 'error': f"TEAMS_WEBHOOK_URL is not a valid URL: {TEAMS_WEBHOOK_URL!r}"}
    except requests.exceptions.ConnectionError as exc:
        return {'success': False, 'status_code': None, 'error': f"Could not connect to Teams webhook: {exc}"}
    except requests.exceptions.RequestException as exc:
        return {'success': False, 'status_code': None, 'error': f"Teams webhook request failed: {exc}"}


def send_email(subject, message):
    """
    Sends `message` as the body of an email with `subject`, via SMTP_SSL,
    to NOTIFICATION_EMAIL. Returns {success: bool, error: str|None}.
    """
    if not NOTIFICATION_EMAIL:
        return {'success': False, 'error': 'NOTIFICATION_EMAIL is not configured.'}
    if not SMTP_USER or not SMTP_PASSWORD:
        return {'success': False, 'error': 'SMTP_USER / SMTP_PASSWORD are not configured.'}

    mime_message = MIMEText(message, 'plain', 'utf-8')
    mime_message['Subject'] = subject
    mime_message['From']    = SMTP_USER
    mime_message['To']      = NOTIFICATION_EMAIL

    try:
        with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=REQUEST_TIMEOUT_SECONDS) as server:
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.sendmail(SMTP_USER, [NOTIFICATION_EMAIL], mime_message.as_string())
        return {'success': True, 'error': None}
    except smtplib.SMTPAuthenticationError as exc:
        return {'success': False, 'error': f"SMTP authentication failed: {exc}"}
    except (smtplib.SMTPException, OSError) as exc:
        return {'success': False, 'error': f"SMTP send failed: {exc}"}


def _append_log_entry(entry):
    """Appends `entry` to vision/notifications_log.json, creating the file/folder if needed."""
    os.makedirs(os.path.dirname(LOG_PATH), exist_ok=True)

    existing = []
    if os.path.exists(LOG_PATH):
        try:
            with open(LOG_PATH, 'r', encoding='utf-8') as f:
                existing = json.load(f)
            if not isinstance(existing, list):
                existing = []
        except (json.JSONDecodeError, OSError):
            existing = []

    existing.append(entry)

    try:
        with open(LOG_PATH, 'w', encoding='utf-8') as f:
            json.dump(existing, f, indent=2)
    except OSError as exc:
        print(f"[notification_agent] Warning: could not write {LOG_PATH}: {exc}")


def notify(event_type, floor=None, details={}, saving_inr=None):
    """
    Main entry point — called whenever an agent/orchestrator detects one
    of the actionable events listed in TRIGGER CONDITIONS above.

      1. Builds the notification message.
      2. Sends it via whichever channel(s) NOTIFY_CHANNEL selects
         (TEAMS, EMAIL, BOTH, or NONE).
      3. Appends the attempt to vision/notifications_log.json.
      4. Returns {sent, channel, message, success}.
    """
    details = details or {}
    message = build_message(event_type, floor, details, saving_inr)
    subject = f"{BUILDING_NAME} Alert — {event_type.replace('_', ' ').title()}"

    channel = NOTIFY_CHANNEL if NOTIFY_CHANNEL in ('TEAMS', 'EMAIL', 'BOTH', 'NONE') else 'NONE'

    success = False
    errors = []

    if channel in ('TEAMS', 'BOTH'):
        teams_result = send_teams(message)
        success = success or teams_result['success']
        if not teams_result['success']:
            errors.append(f"Teams: {teams_result['error']}")

    if channel in ('EMAIL', 'BOTH'):
        email_result = send_email(subject, message)
        success = success or email_result['success']
        if not email_result['success']:
            errors.append(f"Email: {email_result['error']}")

    if channel == 'NONE':
        errors.append('NOTIFY_CHANNEL is set to NONE — no notification was sent.')

    sent = channel != 'NONE'   # an attempt was made, regardless of whether it succeeded

    _append_log_entry({
        'timestamp':  datetime.now().strftime('%Y-%m-%d %H:%M'),
        'event_type': event_type,
        'floor':      floor,
        'message':    message,
        'channel':    channel,
        'success':    success,
        'errors':     errors if errors else None,
    })

    return {'sent': sent, 'channel': channel, 'message': message, 'success': success}


def get_notification_log(limit=50):
    """Reads vision/notifications_log.json and returns the last `limit` entries (empty list if missing)."""
    if not os.path.exists(LOG_PATH):
        return []

    try:
        with open(LOG_PATH, 'r', encoding='utf-8') as f:
            data = json.load(f)
    except (json.JSONDecodeError, OSError):
        return []

    if not isinstance(data, list):
        return []

    return data[-limit:]


if __name__ == '__main__':
    print(f"NOTIFY_CHANNEL: {NOTIFY_CHANNEL}")
    print("Sending test OCCUPANCY_WASTE notification...\n")

    result = notify(
        'OCCUPANCY_WASTE',
        floor=2,
        details={'occupancy': 8, 'load_pct': 68},
        saving_inr=1200,
    )

    print("Message:")
    print(result['message'])
    print()
    print(f"Channel: {result['channel']}")
    print(f"Sent (attempted): {result['sent']}")
    print(f"Success: {result['success']}")

    if not result['success']:
        print(
            "\nNOTE: No notification actually went out — check that "
            "NOTIFY_CHANNEL, TEAMS_WEBHOOK_URL, and/or SMTP_* settings are "
            f"configured in .env. The attempt was still logged to {LOG_PATH}."
        )
