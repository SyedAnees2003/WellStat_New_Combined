# ─────────────────────────────────────────────────────────────────────────────
# AGENT 5 — DEVICE HEALTH MONITOR
# Checks device registry for faults, dropouts, and anomalies
# Works independently of IAQ agent — owns device health, not air quality
# Provides device status to all other agents and the orchestrator
# ─────────────────────────────────────────────────────────────────────────────

from datetime import datetime, timedelta
import os
from anthropic import Anthropic

client = Anthropic(api_key=os.environ.get("ANTHROPIC_API_KEY"))

def analyse_devices(device_registry):
    """
    Evaluates all devices and returns health summary + tickets for faulty ones.
    """
    results = {
        'healthy':  [],
        'warnings': [],
        'faults':   [],
        'tickets':  [],
        'summary': {}
    }
    
    for device in device_registry:
        status = device['status']
        
        if status == 'HEALTHY':
            results['healthy'].append(device['device_id'])
        
        elif status == 'FAULT':
            results['faults'].append(device)
            results['tickets'].append({
                'ticket_id':    f"TKT-{device['device_id']}-{datetime.now().strftime('%H%M')}",
                'device_id':    device['device_id'],
                'location':     device['location_label'],
                'fault_type':   device['fault_type'],
                'priority':     'HIGH',
                'action':       _get_fault_action(device),
                'raised_at':    datetime.now().strftime('%Y-%m-%d %H:%M'),
                'raised_by':    'DEVICE_HEALTH_MONITOR',
            })
        
        elif status == 'OFFLINE':
            results['warnings'].append(device)
            results['tickets'].append({
                'ticket_id':    f"TKT-{device['device_id']}-{datetime.now().strftime('%H%M')}",
                'device_id':    device['device_id'],
                'location':     device['location_label'],
                'fault_type':   'NO_HEARTBEAT',
                'priority':     'MEDIUM',
                'action':       f"Check network connectivity and power supply for {device['location_label']}. Last seen: {device['last_ping']}.",
                'raised_at':    datetime.now().strftime('%Y-%m-%d %H:%M'),
                'raised_by':    'DEVICE_HEALTH_MONITOR',
            })
    
    results['summary'] = {
        'total':        len(device_registry),
        'healthy':      len(results['healthy']),
        'warnings':     len(results['warnings']),
        'faults':       len(results['faults']),
        'health_score': round((len(results['healthy']) / len(device_registry)) * 100),
        'open_tickets': len(results['tickets']),
    }
    
    return results


def _get_fault_action(device):
    """Rule-based fault action — no AI needed for device faults"""
    fault = device['fault_type']
    location = device['location_label']
    
    if fault == 'FLATLINE':
        return f"Device at {location} is producing a constant stuck reading. Inspect physically — sensor may be blocked, covered, or require recalibration. Do not treat as real air quality data."
    elif fault == 'NO_HEARTBEAT':
        return f"Device at {location} has not transmitted for over 15 minutes. Check network connection and power supply."
    elif fault == 'DRIFT':
        return f"Device at {location} is showing gradual reading drift. Schedule recalibration within 14 days. Not an emergency."
    else:
        return f"Unknown fault at {location}. Physical inspection required."


def get_device_map_data(device_registry):
    """
    Returns data formatted for the 2D building map UI.
    Each device becomes a pin with colour based on health status.
    """
    color_map = {'HEALTHY': 'green', 'FAULT': 'red', 'OFFLINE': 'amber'}
    
    return [{
        'device_id':    d['device_id'],
        'floor':        d['floor'],
        'room':         d['room'],
        'status':       d['status'],
        'color':        color_map.get(d['status'], 'grey'),
        'label':        d['location_label'],
        'last_ping':    d['last_ping'],
        'tooltip':      f"{d['device_id']} — {d['status']}" + (f" ({d['fault_type']})" if d['fault_type'] else ""),
    } for d in device_registry]


if __name__ == '__main__':
    from data.generate_devices import get_device_registry
    
    registry = get_device_registry()
    results  = analyse_devices(registry)
    
    print(f"\nDevice Health Summary:")
    print(f"  Total: {results['summary']['total']}")
    print(f"  Healthy: {results['summary']['healthy']}")
    print(f"  Warnings: {results['summary']['warnings']}")
    print(f"  Faults: {results['summary']['faults']}")
    print(f"  Health Score: {results['summary']['health_score']}%")
    print(f"\nOpen Tickets: {results['summary']['open_tickets']}")
    for t in results['tickets']:
        print(f"  [{t['priority']}] {t['ticket_id']} — {t['fault_type']}")
        print(f"  Action: {t['action']}\n")