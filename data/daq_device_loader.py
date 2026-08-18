# ─────────────────────────────────────────────────────────────────────────────
# DEVICE DATA LOADER — REAL IAQ DEVICE INTEGRATION
# Reads live readings from physical IAQ sensors over whichever protocol the
# device actually speaks (REST, MQTT, Modbus TCP, Serial/USB, a vendor cloud
# API, or a network file export). The active protocol is chosen entirely by
# .env config — nothing in this file needs to change per deployment.
#
# Every load_from_*() function below returns the SAME list-of-dicts format
# as data/generate_iaq.py, so agents/iaq_agent.py works against real hardware
# with zero code changes. See section 6 at the bottom of this file for the
# exact one-line swap.
# ─────────────────────────────────────────────────────────────────────────────

# ═══════════════════════════════════════════════════════════════════════════
# 1. IMPORTS AND CONFIG
# ═══════════════════════════════════════════════════════════════════════════

import os
import csv
import json
import time
import base64
import logging
from datetime import datetime
from io import StringIO

# python-dotenv loads .env into os.environ. It's a very common, lightweight
# dependency — if it's missing for some reason we still work as long as the
# same variables are already present in the process environment.
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

logging.basicConfig(level=logging.INFO, format='[%(levelname)s] %(message)s')
logger = logging.getLogger('daq_device_loader')

# ── Config read from .env (with sane defaults for local/demo use) ───────────

IAQ_PROTOCOL = os.environ.get('IAQ_PROTOCOL', 'FILE').strip().upper()

IAQ_DEVICE_IP       = os.environ.get('IAQ_DEVICE_IP', '192.168.1.50')
IAQ_DEVICE_PORT     = int(os.environ.get('IAQ_DEVICE_PORT', '80'))
IAQ_DEVICE_USERNAME = os.environ.get('IAQ_DEVICE_USERNAME', '')
IAQ_DEVICE_PASSWORD = os.environ.get('IAQ_DEVICE_PASSWORD', '')

IAQ_MQTT_BROKER = os.environ.get('IAQ_MQTT_BROKER', '192.168.1.10')
IAQ_MQTT_TOPIC  = os.environ.get('IAQ_MQTT_TOPIC', 'wellstat/iaq/#')

IAQ_MODBUS_PORT = int(os.environ.get('IAQ_MODBUS_PORT', '502'))
IAQ_MODBUS_UNIT = int(os.environ.get('IAQ_MODBUS_UNIT', '1'))

IAQ_SERIAL_PORT = os.environ.get('IAQ_SERIAL_PORT', 'COM3')
IAQ_SERIAL_BAUD = int(os.environ.get('IAQ_SERIAL_BAUD', '9600'))

IAQ_CLOUD_API_KEY = os.environ.get('IAQ_CLOUD_API_KEY', '')
IAQ_CLOUD_API_URL = os.environ.get('IAQ_CLOUD_API_URL', 'https://api.vendor.com/v1/devices')

IAQ_FILE_PATH = os.environ.get('IAQ_FILE_PATH', r'C:\iaq_export\latest.csv')

REQUEST_TIMEOUT_SECONDS = 10
MQTT_COLLECT_SECONDS    = 5
SERIAL_COLLECT_SECONDS  = 5


# ═══════════════════════════════════════════════════════════════════════════
# 2. STANDARD OUTPUT FORMAT
# ═══════════════════════════════════════════════════════════════════════════
#
# Every protocol function returns a list of dicts shaped EXACTLY like this,
# which is identical to data/generate_iaq.py's output:
#
# [{
#     'device_id':   str,
#     'floor':       int,
#     'room':        int,
#     'timestamp':   str,     # 'YYYY-MM-DD HH:MM'
#     'co2':         float,   # ppm
#     'pm25':        float,   # µg/m³
#     'temperature': float,   # Celsius
#     'humidity':    float,   # % RH
#     'voc':         float,   # ppb
#     'source':      str,     # protocol name, e.g. 'REST', 'MQTT', 'MODBUS'
# }]
#
# If a device doesn't report a given metric, set it to None rather than
# guessing or omitting the key — downstream code (iaq_agent.py) expects
# every key to be present.

STANDARD_FIELDS = [
    'device_id', 'floor', 'room', 'timestamp',
    'co2', 'pm25', 'temperature', 'humidity', 'voc', 'source',
]


def _now_str():
    return datetime.now().strftime('%Y-%m-%d %H:%M')


def _build_reading(device_id, floor, room, source, co2=None, pm25=None,
                    temperature=None, humidity=None, voc=None, timestamp=None):
    """Assembles one reading in the standard output format."""
    return {
        'device_id':   str(device_id),
        'floor':       int(floor) if floor is not None else None,
        'room':        int(room) if room is not None else None,
        'timestamp':   timestamp or _now_str(),
        'co2':         _to_float(co2),
        'pm25':        _to_float(pm25),
        'temperature': _to_float(temperature),
        'humidity':    _to_float(humidity),
        'voc':         _to_float(voc),
        'source':      source,
    }


def _to_float(value):
    """Best-effort float conversion. Returns None if not convertible."""
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _first_match(record, candidate_keys):
    """
    Flexible field mapping — different vendors name the same metric
    differently (e.g. co2 / CO2 / carbon_dioxide / co2_ppm). Returns the
    first value found in `record` matching any candidate key, checked
    case-insensitively, or None if none match.
    """
    if not isinstance(record, dict):
        return None

    lowered = {str(k).lower(): v for k, v in record.items()}
    for key in candidate_keys:
        if key.lower() in lowered:
            return lowered[key.lower()]
    return None


# Flexible field-name candidates per metric — extend this as new vendors
# are onboarded. Order matters slightly (most common name first).
FIELD_ALIASES = {
    'co2':         ['co2', 'CO2', 'carbon_dioxide', 'co2_ppm', 'co2Level'],
    'pm25':        ['pm25', 'pm2_5', 'pm2.5', 'PM25', 'particulate_matter_2_5'],
    'temperature': ['temperature', 'temp', 'temp_c', 'temperatureC', 'airTemperature'],
    'humidity':    ['humidity', 'rh', 'relative_humidity', 'humidityPercent'],
    'voc':         ['voc', 'VOC', 'tvoc', 'voc_ppb', 'volatile_organic_compounds'],
    'device_id':   ['device_id', 'deviceId', 'id', 'serial', 'serialNumber', 'mac'],
    'floor':       ['floor', 'floor_number', 'level'],
    'room':        ['room', 'room_number', 'zone'],
    'timestamp':   ['timestamp', 'time', 'recorded_at', 'reading_time'],
}


def _map_record_to_reading(record, source, default_device_id='UNKNOWN', default_floor=1, default_room=1):
    """Maps an arbitrary vendor JSON record onto the standard reading format."""
    return _build_reading(
        device_id   = _first_match(record, FIELD_ALIASES['device_id']) or default_device_id,
        floor       = _first_match(record, FIELD_ALIASES['floor']) or default_floor,
        room        = _first_match(record, FIELD_ALIASES['room']) or default_room,
        source      = source,
        co2         = _first_match(record, FIELD_ALIASES['co2']),
        pm25        = _first_match(record, FIELD_ALIASES['pm25']),
        temperature = _first_match(record, FIELD_ALIASES['temperature']),
        humidity    = _first_match(record, FIELD_ALIASES['humidity']),
        voc         = _first_match(record, FIELD_ALIASES['voc']),
        timestamp   = _first_match(record, FIELD_ALIASES['timestamp']),
    )


# ═══════════════════════════════════════════════════════════════════════════
# 3. PROTOCOL IMPLEMENTATIONS
# ═══════════════════════════════════════════════════════════════════════════

# ── REST API ─────────────────────────────────────────────────────────────────

def load_from_rest():
    """
    GETs live readings from a device's local REST API at
    http://IAQ_DEVICE_IP:IAQ_DEVICE_PORT/api/data

    Handles both HTTP Basic Auth and Bearer-token auth (whichever
    IAQ_DEVICE_USERNAME/IAQ_DEVICE_PASSWORD implies — if a password looks
    like a token and no username is set, it's sent as a Bearer token).

    No new pip install required — uses the `requests` library, which is
    already a dependency of this project (Flask itself depends on it via
    Werkzeug's ecosystem, and it's ubiquitous enough to assume present;
    if it's ever missing: pip install requests).
    """
    import requests

    url = f"http://{IAQ_DEVICE_IP}:{IAQ_DEVICE_PORT}/api/data"

    auth = None
    headers = {}
    if IAQ_DEVICE_USERNAME:
        auth = (IAQ_DEVICE_USERNAME, IAQ_DEVICE_PASSWORD)
    elif IAQ_DEVICE_PASSWORD:
        headers['Authorization'] = f"Bearer {IAQ_DEVICE_PASSWORD}"

    try:
        response = requests.get(url, auth=auth, headers=headers, timeout=REQUEST_TIMEOUT_SECONDS)
        response.raise_for_status()
    except requests.exceptions.Timeout:
        raise RuntimeError(f"REST device at {url} did not respond within {REQUEST_TIMEOUT_SECONDS}s.")
    except requests.exceptions.ConnectionError as exc:
        raise RuntimeError(f"Could not connect to REST device at {url}: {exc}")
    except requests.exceptions.HTTPError as exc:
        raise RuntimeError(f"REST device at {url} returned an error: {exc}")

    try:
        payload = response.json()
    except ValueError:
        raise RuntimeError(f"REST device at {url} did not return valid JSON.")

    # Devices commonly return either a single reading object, or a list of
    # readings (one per sensor/room), or a wrapper like {'devices': [...]}.
    if isinstance(payload, dict) and 'devices' in payload:
        records = payload['devices']
    elif isinstance(payload, list):
        records = payload
    elif isinstance(payload, dict):
        records = [payload]
    else:
        raise RuntimeError(f"REST device at {url} returned an unexpected JSON shape.")

    readings = [
        _map_record_to_reading(record, source='REST', default_device_id=f"REST-{i}")
        for i, record in enumerate(records)
    ]

    if not readings:
        raise RuntimeError(f"REST device at {url} returned zero readings.")

    return readings


# ── MQTT ─────────────────────────────────────────────────────────────────────

def load_from_mqtt():
    """
    Subscribes to IAQ_MQTT_TOPIC on IAQ_MQTT_BROKER, collects whatever
    messages arrive for MQTT_COLLECT_SECONDS, then disconnects.

    Requires: pip install paho-mqtt
    """
    try:
        import paho.mqtt.client as mqtt
    except ImportError:
        raise RuntimeError(
            "paho-mqtt is not installed. Run: pip install paho-mqtt"
        )

    collected = []

    def on_connect(client, userdata, flags, rc, properties=None):
        if rc == 0:
            client.subscribe(IAQ_MQTT_TOPIC)
        else:
            logger.warning(f"MQTT connect returned code {rc}")

    def on_message(client, userdata, msg):
        try:
            payload = json.loads(msg.payload.decode('utf-8'))
        except (ValueError, UnicodeDecodeError):
            return   # skip non-JSON payloads
        payload['_mqtt_topic'] = msg.topic
        collected.append(payload)

    client = mqtt.Client()
    client.on_connect = on_connect
    client.on_message = on_message

    try:
        client.connect(IAQ_MQTT_BROKER, keepalive=MQTT_COLLECT_SECONDS + 5)
    except Exception as exc:
        raise RuntimeError(f"Could not connect to MQTT broker {IAQ_MQTT_BROKER}: {exc}")

    client.loop_start()
    time.sleep(MQTT_COLLECT_SECONDS)
    client.loop_stop()
    client.disconnect()

    if not collected:
        raise RuntimeError(
            f"No MQTT messages received on topic '{IAQ_MQTT_TOPIC}' from "
            f"broker {IAQ_MQTT_BROKER} within {MQTT_COLLECT_SECONDS}s."
        )

    readings = []
    for i, record in enumerate(collected):
        topic = record.pop('_mqtt_topic', IAQ_MQTT_TOPIC)
        readings.append(_map_record_to_reading(
            record, source='MQTT', default_device_id=f"MQTT-{topic}-{i}"
        ))

    return readings


# ── Modbus TCP ────────────────────────────────────────────────────────────────

def load_from_modbus():
    """
    Reads holding registers from a Modbus TCP IAQ device at
    IAQ_DEVICE_IP:IAQ_MODBUS_PORT, unit id IAQ_MODBUS_UNIT.

    Requires: pip install pymodbus

    NOTE ON REGISTER MAPS:
    There is no single universal Modbus register layout for IAQ sensors —
    every vendor publishes their own map in the device datasheet. The
    layout below is a common/typical pattern seen across several
    commercial CO2/temp/humidity Modbus sensors, provided as a sane
    starting point. ALWAYS verify against your specific device's datasheet
    before trusting these addresses in production:

        Register 0  -> CO2, ppm            (raw value, no scaling)
        Register 1  -> Temperature, °C     (raw value / 10, i.e. 235 -> 23.5°C)
        Register 2  -> Humidity, %RH       (raw value / 10, i.e. 455 -> 45.5%)
        Register 3  -> PM2.5, µg/m³        (raw value, no scaling)
        Register 4  -> VOC, ppb            (raw value, no scaling)

    If your device's datasheet specifies different addresses or scaling
    factors, update REGISTER_MAP and SCALE_FACTORS below accordingly.
    """
    try:
        from pymodbus.client import ModbusTcpClient
    except ImportError:
        raise RuntimeError(
            "pymodbus is not installed. Run: pip install pymodbus"
        )

    REGISTER_MAP = {
        'co2':         0,
        'temperature': 1,
        'humidity':    2,
        'pm25':        3,
        'voc':         4,
    }
    SCALE_FACTORS = {
        'co2':         1,
        'temperature': 0.1,
        'humidity':    0.1,
        'pm25':        1,
        'voc':         1,
    }

    client = ModbusTcpClient(IAQ_DEVICE_IP, port=IAQ_MODBUS_PORT)

    try:
        if not client.connect():
            raise RuntimeError(
                f"Could not connect to Modbus TCP device at {IAQ_DEVICE_IP}:{IAQ_MODBUS_PORT}."
            )

        highest_register = max(REGISTER_MAP.values())
        result = client.read_holding_registers(
            address=0, count=highest_register + 1, slave=IAQ_MODBUS_UNIT
        )

        if result is None or result.isError():
            raise RuntimeError(
                f"Modbus read_holding_registers failed for unit {IAQ_MODBUS_UNIT} "
                f"on {IAQ_DEVICE_IP}:{IAQ_MODBUS_PORT}."
            )

        registers = result.registers
        values = {}
        for metric, address in REGISTER_MAP.items():
            raw = registers[address] if address < len(registers) else None
            values[metric] = (raw * SCALE_FACTORS[metric]) if raw is not None else None

    finally:
        client.close()

    reading = _build_reading(
        device_id   = f"MODBUS-{IAQ_DEVICE_IP}-unit{IAQ_MODBUS_UNIT}",
        floor       = 1,
        room        = 1,
        source      = 'MODBUS',
        co2         = values.get('co2'),
        pm25        = values.get('pm25'),
        temperature = values.get('temperature'),
        humidity    = values.get('humidity'),
        voc         = values.get('voc'),
    )

    return [reading]


# ── Serial / USB ──────────────────────────────────────────────────────────────

def load_from_serial():
    """
    Opens IAQ_SERIAL_PORT at IAQ_SERIAL_BAUD baud, reads lines for
    SERIAL_COLLECT_SECONDS, and parses each line as JSON first, falling
    back to CSV if JSON parsing fails.

    Requires: pip install pyserial

    Expected CSV format (no header assumed by default — adjust the column
    order below to match your device's actual output):
        device_id,co2,pm25,temperature,humidity,voc
    """
    try:
        import serial
    except ImportError:
        raise RuntimeError(
            "pyserial is not installed. Run: pip install pyserial"
        )

    CSV_COLUMNS = ['device_id', 'co2', 'pm25', 'temperature', 'humidity', 'voc']

    try:
        ser = serial.Serial(IAQ_SERIAL_PORT, IAQ_SERIAL_BAUD, timeout=1)
    except Exception as exc:
        raise RuntimeError(f"Could not open serial port {IAQ_SERIAL_PORT}: {exc}")

    lines = []
    start = time.time()
    try:
        while time.time() - start < SERIAL_COLLECT_SECONDS:
            raw_line = ser.readline()
            if raw_line:
                decoded = raw_line.decode('utf-8', errors='ignore').strip()
                if decoded:
                    lines.append(decoded)
    finally:
        ser.close()

    if not lines:
        raise RuntimeError(
            f"No data received on serial port {IAQ_SERIAL_PORT} within "
            f"{SERIAL_COLLECT_SECONDS}s."
        )

    readings = []
    for i, line in enumerate(lines):
        record = None

        # Try JSON first
        try:
            record = json.loads(line)
        except ValueError:
            pass

        # Fall back to CSV
        if record is None:
            try:
                row = next(csv.reader(StringIO(line)))
                record = dict(zip(CSV_COLUMNS, row))
            except Exception:
                continue   # unparseable line — skip it

        readings.append(_map_record_to_reading(
            record, source='SERIAL', default_device_id=f"SERIAL-{IAQ_SERIAL_PORT}-{i}"
        ))

    if not readings:
        raise RuntimeError(f"Received data on {IAQ_SERIAL_PORT} but none of it could be parsed.")

    return readings


# ── Vendor Cloud API ──────────────────────────────────────────────────────────

def load_from_cloud():
    """
    GETs IAQ_CLOUD_API_URL using IAQ_CLOUD_API_KEY as a Bearer token.

    Handles the common response shapes used by Airthings, Kaiterra, Awair,
    and generic REST-style vendor cloud APIs via the same flexible field
    mapping used elsewhere in this file. No new pip install required
    (uses `requests`, already available).
    """
    import requests

    if not IAQ_CLOUD_API_KEY:
        raise RuntimeError("IAQ_CLOUD_API_KEY is not set — cannot call the cloud API.")

    headers = {'Authorization': f'Bearer {IAQ_CLOUD_API_KEY}'}

    try:
        response = requests.get(IAQ_CLOUD_API_URL, headers=headers, timeout=REQUEST_TIMEOUT_SECONDS)
        response.raise_for_status()
    except requests.exceptions.Timeout:
        raise RuntimeError(f"Cloud API at {IAQ_CLOUD_API_URL} did not respond within {REQUEST_TIMEOUT_SECONDS}s.")
    except requests.exceptions.ConnectionError as exc:
        raise RuntimeError(f"Could not connect to cloud API at {IAQ_CLOUD_API_URL}: {exc}")
    except requests.exceptions.HTTPError as exc:
        raise RuntimeError(f"Cloud API at {IAQ_CLOUD_API_URL} returned an error: {exc}")

    try:
        payload = response.json()
    except ValueError:
        raise RuntimeError(f"Cloud API at {IAQ_CLOUD_API_URL} did not return valid JSON.")

    # Known vendor response shapes:
    #   Airthings: {'results': [{'sensors': {...}, 'serialNumber': ...}, ...]}
    #   Kaiterra:  {'data': [{'param': {'co2': {'value': ...}, ...}}, ...]}
    #   Awair:     {'data': [{'sensors': [{'comp': 'co2', 'value': ...}, ...]}]}
    #   Generic:   a list of flat reading dicts, or {'devices': [...]}
    if isinstance(payload, dict) and 'results' in payload:            # Airthings-style
        records = payload['results']
    elif isinstance(payload, dict) and 'data' in payload:              # Kaiterra/Awair-style
        records = payload['data']
    elif isinstance(payload, dict) and 'devices' in payload:           # generic wrapper
        records = payload['devices']
    elif isinstance(payload, list):
        records = payload
    elif isinstance(payload, dict):
        records = [payload]
    else:
        raise RuntimeError(f"Cloud API at {IAQ_CLOUD_API_URL} returned an unexpected JSON shape.")

    readings = []
    for i, record in enumerate(records):
        # Flatten Airthings-style {'sensors': {...}} and Awair-style
        # {'sensors': [{'comp': 'co2', 'value': X}, ...]} into a flat dict
        # before running it through the standard flexible mapper.
        flat = dict(record) if isinstance(record, dict) else {}

        nested_sensors = flat.pop('sensors', None)
        if isinstance(nested_sensors, dict):
            flat.update(nested_sensors)
        elif isinstance(nested_sensors, list):
            for sensor in nested_sensors:
                comp = sensor.get('comp') or sensor.get('type')
                val  = sensor.get('value')
                if comp:
                    flat[comp] = val

        readings.append(_map_record_to_reading(
            flat, source='CLOUD', default_device_id=f"CLOUD-{i}"
        ))

    if not readings:
        raise RuntimeError(f"Cloud API at {IAQ_CLOUD_API_URL} returned zero readings.")

    return readings


# ── File export ───────────────────────────────────────────────────────────────

def load_from_file():
    """
    Reads IAQ_FILE_PATH, auto-detecting CSV vs JSON by file extension
    (falling back to content sniffing if the extension is ambiguous).
    Useful for devices/gateways that periodically export readings to a
    local file or network share instead of exposing a live API.
    """
    if not os.path.exists(IAQ_FILE_PATH):
        raise RuntimeError(f"IAQ export file not found: {IAQ_FILE_PATH}")

    ext = os.path.splitext(IAQ_FILE_PATH)[1].lower()

    try:
        with open(IAQ_FILE_PATH, 'r', encoding='utf-8-sig') as f:
            content = f.read()
    except OSError as exc:
        raise RuntimeError(f"Could not read IAQ export file {IAQ_FILE_PATH}: {exc}")

    records = None

    if ext == '.json':
        records = _parse_json_content(content, IAQ_FILE_PATH)
    elif ext == '.csv':
        records = _parse_csv_content(content)
    else:
        # Unknown extension — sniff content
        stripped = content.strip()
        if stripped.startswith('{') or stripped.startswith('['):
            records = _parse_json_content(content, IAQ_FILE_PATH)
        else:
            records = _parse_csv_content(content)

    if not records:
        raise RuntimeError(f"IAQ export file {IAQ_FILE_PATH} contained no readable rows.")

    readings = [
        _map_record_to_reading(record, source='FILE', default_device_id=f"FILE-{i}")
        for i, record in enumerate(records)
    ]

    return readings


def _parse_json_content(content, file_path):
    try:
        payload = json.loads(content)
    except ValueError as exc:
        raise RuntimeError(f"IAQ export file {file_path} is not valid JSON: {exc}")

    if isinstance(payload, list):
        return payload
    elif isinstance(payload, dict) and 'devices' in payload:
        return payload['devices']
    elif isinstance(payload, dict):
        return [payload]
    return []


def _parse_csv_content(content):
    reader = csv.DictReader(StringIO(content))
    return list(reader)


# ═══════════════════════════════════════════════════════════════════════════
# 4. MAIN FUNCTION — load_iaq_data()
# ═══════════════════════════════════════════════════════════════════════════
#
# This is the ONLY function agents/iaq_agent.py (or anything else) needs to
# call. It reads IAQ_PROTOCOL from .env, dispatches to the matching
# load_from_*() function, and — if that fails for ANY reason (device
# offline, wrong credentials, library not installed, network unreachable,
# etc.) — falls back to the dummy data generator so the rest of the
# platform keeps working during development or a hardware outage.

PROTOCOL_HANDLERS = {
    'REST':   load_from_rest,
    'MQTT':   load_from_mqtt,
    'MODBUS': load_from_modbus,
    'SERIAL': load_from_serial,
    'CLOUD':  load_from_cloud,
    'FILE':   load_from_file,
}


def load_iaq_data():
    """
    Loads real IAQ data using whichever protocol IAQ_PROTOCOL selects.
    Falls back to generate_iaq.py's dummy data generator if the real
    device is unreachable or the protocol fails for any reason.
    Always returns data in the standard format described in section 2.
    """
    handler = PROTOCOL_HANDLERS.get(IAQ_PROTOCOL)

    if handler is None:
        logger.warning(
            f"Unknown IAQ_PROTOCOL '{IAQ_PROTOCOL}' — expected one of "
            f"{list(PROTOCOL_HANDLERS.keys())}. Falling back to dummy data."
        )
        return _dummy_fallback()

    try:
        readings = handler()
        logger.info(f"Loaded {len(readings)} readings via {IAQ_PROTOCOL}.")
        return readings
    except Exception as exc:
        logger.warning(f"Real IAQ device unavailable — using dummy data. ({IAQ_PROTOCOL} error: {exc})")
        return _dummy_fallback()


def _dummy_fallback():
    from data.generate_iaq import generate_iaq_data
    return generate_iaq_data()


# ═══════════════════════════════════════════════════════════════════════════
# 5. TEST BLOCK
# ═══════════════════════════════════════════════════════════════════════════

if __name__ == '__main__':
    print(f"Configured IAQ_PROTOCOL: {IAQ_PROTOCOL}")
    print(f"Attempting to load IAQ data...\n")

    data = load_iaq_data()

    if data:
        used_dummy = data[0].get('source') not in PROTOCOL_HANDLERS
        print(f"Readings loaded: {len(data)}")
        print(f"Source of first reading: {data[0].get('source')}")
        print(f"First reading: {json.dumps(data[0], indent=2)}")

        if used_dummy:
            print(
                "\nNOTE: Real IAQ device unavailable — the readings above are "
                "SYNTHETIC placeholder data from data/generate_iaq.py, not a "
                "live device. Check IAQ_PROTOCOL and the matching connection "
                "settings in .env, and confirm the device is reachable."
            )
    else:
        print("No readings were returned (unexpected — even the dummy fallback should return data).")


# ═══════════════════════════════════════════════════════════════════════════
# 6. HOW TO SWITCH FROM DUMMY TO REAL DATA
# ═══════════════════════════════════════════════════════════════════════════
#
# 1. In .env, set IAQ_PROTOCOL to match your actual device type:
#      IAQ_PROTOCOL=REST      (or MQTT, MODBUS, SERIAL, CLOUD, FILE)
#
# 2. Set the connection details for that protocol in .env — device IP,
#    port, credentials, broker address, serial port, cloud API key, etc.
#    (see the full list of variables at the top of this file).
#
# 3. Test the connection in isolation before touching the rest of the app:
#      python data\daq_device_loader.py
#    If it prints real sensor values (not the "SYNTHETIC placeholder data"
#    note), the connection is working.
#
# 4. Once step 3 succeeds, switch the whole platform to live data by
#    editing agents/iaq_agent.py:
#
#      Change:  from data.generate_iaq import generate_iaq_data
#      To:      from data.daq_device_loader import load_iaq_data as generate_iaq_data
#
#    That single import change is all that's needed — analyse_iaq() and
#    everything downstream of it consumes the exact same data shape either
#    way, so no other code has to change. If the real device ever goes
#    offline, load_iaq_data() automatically falls back to dummy data rather
#    than crashing the platform.
