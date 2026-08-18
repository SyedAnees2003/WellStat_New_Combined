# ─────────────────────────────────────────────────────────────────────────────
# MAIN ENTRY POINT
# Run this to start the WellStat CBP POC
# Starts the Flask API server which serves all agent data to the frontend
# Keep this running while the React frontend is open
#
# HOW TO RUN:
#   1. cd C:\WellStat\CBP
#   2. python main.py
#   3. Open a second terminal, navigate to frontend/, run: npm run dev
#   4. Open browser at http://localhost:5173
# ─────────────────────────────────────────────────────────────────────────────

import os
from dotenv import load_dotenv
load_dotenv()   # loads ANTHROPIC_API_KEY from .env file

from api.server import app

if __name__ == '__main__':
    port = int(os.environ.get("PORT", 5001))
    print("\n" + "="*50)
    print("WellStat Cognitive Building Platform — POC")
    print("="*50)
    print(f"API running at: http://0.0.0.0:{port}")
    print("Endpoints:")
    print("  /api/health       — building health score")
    print("  /api/alerts       — all active alerts")
    print("  /api/devices      — device map data")
    print("  /api/footfall     — occupancy time-series")
    print("  /api/ems/current  — current load")
    print("  /api/ems/forecast — tomorrow forecast")
    print("  /api/briefing     — morning briefing")
    print("="*50 + "\n")
    
    app.run(host="0.0.0.0", port=port)