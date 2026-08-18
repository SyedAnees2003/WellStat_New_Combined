# ─────────────────────────────────────────────────────────────────────────────
# GENERATE DUMMY IAQ DATA
# Simulates air quality sensor readings for 3 floors, 4 rooms per floor
# One reading every 15 minutes for the last 24 hours
# Output: list of dicts with timestamp, floor, room, and 5 metrics
# ─────────────────────────────────────────────────────────────────────────────

import random
from datetime import datetime, timedelta

def generate_iaq_data():
    data = []
    now = datetime.now()
    
    for floor in range(1, 4):           # Floors 1, 2, 3
        for room in range(1, 5):        # Rooms 1-4 per floor
            
            # Base values — realistic office building baseline
            base_co2      = random.randint(500, 700)
            base_pm25     = round(random.uniform(8, 15), 1)
            base_temp     = round(random.uniform(21, 24), 1)
            base_humidity = random.randint(45, 55)
            base_voc      = random.randint(150, 250)
            
            # Inject one anomaly — Floor 2 Room 3 has high CO2 (demo scenario)
            if floor == 2 and room == 3:
                base_co2 = 1200
            
            # Inject device fault — Floor 3 Room 2 flatlines (demo scenario)
            flatline = (floor == 3 and room == 2)
            
            for i in range(96):         # 96 readings = 24 hours at 15-min intervals
                timestamp = now - timedelta(minutes=15 * (96 - i))
                
                # Add realistic drift/variation unless device is flatlined
                if flatline:
                    co2 = 650   # stuck reading — device fault
                    pm25, temp, humidity, voc = 12.0, 22.5, 50, 200
                else:
                    # Occupancy pattern: low at night, peaks at 10am and 3pm
                    hour = timestamp.hour
                    occupancy_factor = 0.3 if hour < 8 or hour > 19 else \
                                       1.5 if 9 <= hour <= 11 or 14 <= hour <= 16 else 1.0
                    
                    co2      = int(base_co2 * occupancy_factor + random.randint(-30, 30))
                    pm25     = round(base_pm25 + random.uniform(-2, 2), 1)
                    temp     = round(base_temp + random.uniform(-0.5, 0.5), 1)
                    humidity = base_humidity + random.randint(-3, 3)
                    voc      = base_voc + random.randint(-20, 20)
                
                data.append({
                    'timestamp': timestamp.strftime('%Y-%m-%d %H:%M'),
                    'floor':     floor,
                    'room':      room,
                    'co2':       co2,
                    'pm25':      pm25,
                    'temperature': temp,
                    'humidity':  humidity,
                    'voc':       voc,
                    'device_id': f"IAQ-F{floor}R{room}",
                    'flatline':  flatline,
                })
    
    return data


# Thresholds for IAQ Guardian agent to reference
IAQ_THRESHOLDS = {
    'co2':         {'warning': 1000, 'critical': 1500},
    'pm25':        {'warning': 35,   'critical': 55},
    'temperature': {'warning_low': 19, 'warning_high': 26, 'critical_low': 16, 'critical_high': 30},
    'humidity':    {'warning_low': 30, 'warning_high': 70, 'critical_low': 20, 'critical_high': 80},
    'voc':         {'warning': 500,  'critical': 1000},
}

if __name__ == '__main__':
    readings = generate_iaq_data()
    print(f"Generated {len(readings)} IAQ readings")
    print("Sample:", readings[0])