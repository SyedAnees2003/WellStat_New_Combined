from datetime import datetime
import random
def get_building_registry():
    """
    Returns dummy data for 3 buildings across WellStat client portfolio.
    In production each building runs its own agents and POSTs
    health data to the central hub every 5 minutes.
    """
    now = datetime.now().strftime('%Y-%m-%d %H:%M')
    return [
        {
            'building_id':    'BLD-001',
            'name':           'ELCOT SEZ Hosur',
            'client':         'ELCOT SEZ',
            'city':           'Hosur',
            'floors':         5,
            'total_devices':  20,
            'healthy_devices': 18,
            'status':         'online',
            'health_score':   88,
            'health_status':  'Healthy',
            'agents_running': 6,
            'active_alerts':  2,
            'critical_alerts': 0,
            'last_updated':   now,
            'load_pct':       24,
            'occupancy':      42,
        },
        {
            'building_id':    'BLD-002',
            'name':           'World Trade Centre Chennai',
            'client':         'GWC Data.AI',
            'city':           'Chennai',
            'floors':         8,
            'total_devices':  35,
            'healthy_devices': 30,
            'status':         'online',
            'health_score':   74,
            'health_status':  'At Risk',
            'agents_running': 6,
            'active_alerts':  5,
            'critical_alerts': 1,
            'last_updated':   now,
            'load_pct':       67,
            'occupancy':      128,
        },
        {
            'building_id':    'BLD-003',
            'name':           'Meridian Bangalore Tower',
            'client':         'Meridian Finance',
            'city':           'Bangalore',
            'floors':         12,
            'total_devices':  48,
            'healthy_devices': 38,
            'status':         'warning',
            'health_score':   61,
            'health_status':  'At Risk',
            'agents_running': 6,
            'active_alerts':  8,
            'critical_alerts': 2,
            'last_updated':   now,
            'load_pct':       81,
            'occupancy':      215,
        },
    ]
if __name__ == '__main__':
    buildings = get_building_registry()
    print(f"Buildings: {len(buildings)}")
    for b in buildings:
        print(f"  {b['building_id']} — {b['name']} — Score: {b['health_score']}/100 — Status: {b['health_status']}")
