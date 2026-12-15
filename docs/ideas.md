# Ideas on hold

Things Vincent considered and parked. Nothing here is built; pick one up only when he asks.

## Climbing rate (m/h) metrics — parked 15 Dec 2026

Why: FTP is a short-effort number, and there's no power meter on the MTB. The MB Race is decided by long climbs held at a given vertical speed, so climbing rate in metres per hour is the outdoor proxy. The DURA can show it live (Lap Vert. Speed on the climbing data page; press lap at the foot and top of a climb).

Two candidate metrics for the Progress tab:

- **A. Reference climbs (fitness).** Two or three fixed climbs, read from Strava segment efforts (`get_activity_performance`): m/h = elevation gain ÷ moving time, stored with average HR. Count an effort only if ridden without long stops (moving ≈ elapsed). Better = more m/h at the same or lower HR on the same climb. Only compare a climb with itself, and only on the same bike: steeper climbs give more m/h for the same power. Baselines already exist from Nov–Dec 2026 road rides (a long Jura climb of ~940 m at ~805 m/h, HR 161).
- **B. m/h fade (durability).** Outdoor rides of 3.5 h+ and 1,000 m+: from Strava streams (time, altitude, heart_rate, moving), smooth altitude, detect continuous climbs of ~100 m+, compare m/h and HR of climbs after hour 4 with those in the first 2 hours. Noisy per ride (early and late climbs differ in grade and surface); meaningful only as a trend.

Open decisions before building:

- Which climbs (A).
- Privacy: segment names and IDs reveal where he rides. Either make the repo private or keep only generic labels in the repo.
- Card budget: Progress already has benchmark, FTP, weekly dose and push-ups. Suggested start: A as a card; B as one line in the Monday report on long-ride weeks, promoted to a card after ~4 data points.
- Both would be information only: never inputs to the plan rules.

Race-day context (different number): reaching Megève (km 69) before the 14:00 barrier to continue to the 100 km needs ~375 m/h overall, descents and stops included.
