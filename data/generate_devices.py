# ─────────────────────────────────────────────────────────────────────────────
# DEVICE REGISTRY
# Static list of all IoT devices in the building with their locations
# Used by Device Health Monitor agent (Agent 5)
# ─────────────────────────────────────────────────────────────────────────────

from datetime import datetime, timedelta
import random

def get_device_registry():
    devices = []
    device_id = 1
    
    for floor in range(1, 6):
        for room in range(1, 5):
            
            # Most devices are healthy
            # Floor 3 Room 2 is flatlined (demo scenario — matches IAQ dummy data)
            # Floor 1 Room 4 has no heartbeat for 20 mins (connectivity issue)
            
            now = datetime.now()
            
            if floor == 3 and room == 2:
                status = 'FAULT'
                fault_type = 'FLATLINE'
                last_ping = (now - timedelta(hours=3)).strftime('%Y-%m-%d %H:%M')
                last_good_reading = (now - timedelta(hours=3)).strftime('%Y-%m-%d %H:%M')
            elif floor == 1 and room == 4:
                status = 'OFFLINE'
                fault_type = 'NO_HEARTBEAT'
                last_ping = (now - timedelta(minutes=22)).strftime('%Y-%m-%d %H:%M')
                last_good_reading = (now - timedelta(minutes=22)).strftime('%Y-%m-%d %H:%M')
            else:
                status = 'HEALTHY'
                fault_type = None
                last_ping = now.strftime('%Y-%m-%d %H:%M')
                last_good_reading = now.strftime('%Y-%m-%d %H:%M')
            
            devices.append({
                'device_id':        f"IAQ-F{floor}R{room}",
                'type':             'IAQ_SENSOR',
                'floor':            floor,
                'room':             room,
                'location_label':   f"Floor {floor} — Room {room}",
                'install_date':     (now - timedelta(days=random.randint(90, 400))).strftime('%Y-%m-%d'),
                'last_maintenance': (now - timedelta(days=random.randint(30, 120))).strftime('%Y-%m-%d'),
                'last_ping':        last_ping,
                'last_good_reading': last_good_reading,
                'status':           status,
                'fault_type':       fault_type,
                'firmware_version': f"v2.{random.randint(1,4)}.{random.randint(0,9)}",
            })
            
            device_id += 1
    
    return devices


if __name__ == '__main__':
    registry = get_device_registry()
    print(f"Registered {len(registry)} devices")
    faults = [d for d in registry if d['status'] != 'HEALTHY']
    print(f"Devices with issues: {len(faults)}")
    for f in faults:
        print(f"  {f['device_id']} — {f['status']} — {f['fault_type']}")