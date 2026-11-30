#!/usr/bin/env python3
"""Build the US mainland inventory (48 states, Alaska, DC) from Nathan's Google
Takeout export, plus the favorites ledger. Offline: no Google, no network.

    python3 scripts/us-places.py [places-all.json] [out-dir]

Input: ~/Documents/Code/maps-export/places-all.json (every saved row:
list, title, note, url, lat, lng, fid). Output, both in ~/Documents/Code/mockups/:
- us-places-inventory-<date>.json  one row per Google place id
- us-favorites-ledger-<date>.csv   every US Favorite places save (the record
  that none get lost), checked against the export's Favorite places rows
Nothing is written into public/ yet; the map JSON comes in a later step.

Rules (Nathan, 2026-11-29):
- Work lists are dropped without a trace; Chargers and Car Wash are counted only.
- Hawaii, Canada and Mexico are out of scope (the world pass has them).
- States come from point-in-polygon on hand-drawn simplified outlines (S);
  state_unsure marks points near a drawn line or the Canada/Mexico border.
- Metro or area: nearest METROS entry within its radius, then PARKS, else
  "Elsewhere in <state>". Home cities: San Diego, Chicago, Dallas-Fort Worth,
  Phoenix, Ann Arbor.
- fav is true for every place in Favorite places and is never dropped: a place
  saved in several lists ORs its lists, and where two saves share a name the
  pair carries dupe_group_has_fav so a later merge keeps the star.
- Map pins: favorites starred, everything else (Want to go included) plain;
  keep_off_public rows never go on a public map.
- Address-only saves are looked up on the Google pass and shown only if they
  are businesses; homes stay private.
- category is his existing category list; filing the rest is done later from
  each place's own Google page, never from its name.
"""
import json, re, math, collections, sys, os, csv

DATE = '2026-11-29'
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/Documents/Code/maps-export/places-all.json')
OUTDIR = sys.argv[2] if len(sys.argv) > 2 else os.path.expanduser('~/Documents/Code/mockups')
OUT = os.path.join(OUTDIR, 'us-places-inventory-%s.json' % DATE)
LEDGER = os.path.join(OUTDIR, 'us-favorites-ledger-%s.csv' % DATE)

EXCLUDE = {'Customers', 'Customer'}          # work, private: dropped silently
COUNT_ONLY = {'Chargers', 'Car Wash'}         # counted, not inventoried
SAVE_MODEL = {'Want to go', 'Favorite places', 'Default list'}
PLACE_LISTS = {'San Diego', 'Chicago (Downtown)', 'Dallas Mini', 'Chicago - Date Night', 'Will_s', 'Images', 'Halloween'}

# ---- simplified state polygons, (lng, lat). Coasts pushed out to sea; land borders approximate.
S = {
'WA': [(-125.5,46.26),(-125.5,48.45),(-124.7,48.5),(-123.2,48.25),(-123.25,48.65),(-123.27,48.75),(-123.0,48.83),(-123.05,49.0),(-117.03,49.0),(-117.04,46.42),(-116.92,46.0),(-118.98,46.0),(-119.3,45.93),(-120.0,45.75),(-120.83,45.68),(-121.18,45.61),(-121.52,45.72),(-121.9,45.67),(-122.12,45.6),(-122.4,45.58),(-122.76,45.62),(-122.8,45.9),(-123.0,46.1),(-123.3,46.15),(-124.05,46.26)],
'OR': [(-125.5,42.0),(-120.0,42.0),(-117.03,42.0),(-117.03,43.7),(-116.95,44.2),(-117.2,44.4),(-116.9,44.9),(-116.5,45.6),(-116.92,46.0),(-118.98,46.0),(-119.3,45.93),(-120.0,45.75),(-120.83,45.68),(-121.18,45.61),(-121.52,45.72),(-121.9,45.67),(-122.12,45.6),(-122.4,45.58),(-122.76,45.62),(-122.8,45.9),(-123.0,46.1),(-123.3,46.15),(-124.05,46.26),(-125.5,46.26)],
'CA': [(-125.5,42.0),(-120.0,42.0),(-120.0,39.0),(-114.63,35.0),(-114.58,34.8),(-114.35,34.45),(-114.27,34.15),(-114.55,33.6),(-114.5,33.0),(-114.72,32.72),(-117.12,32.53),(-119.0,32.0),(-125.5,32.0)],
'NV': [(-120.0,42.0),(-114.04,42.0),(-114.04,36.15),(-114.74,36.0),(-114.63,35.0),(-120.0,39.0)],
'AZ': [(-114.04,37.0),(-109.05,37.0),(-109.05,31.33),(-111.07,31.33),(-114.81,32.49),(-114.72,32.72),(-114.5,33.0),(-114.55,33.6),(-114.27,34.15),(-114.35,34.45),(-114.58,34.8),(-114.63,35.0),(-114.74,36.0),(-114.04,36.15)],
'UT': [(-114.04,42.0),(-111.05,42.0),(-111.05,41.0),(-109.05,41.0),(-109.05,37.0),(-114.04,37.0)],
'CO': [(-109.05,41.0),(-102.05,41.0),(-102.05,37.0),(-109.05,37.0)],
'NM': [(-109.05,37.0),(-103.0,37.0),(-103.0,36.5),(-103.06,32.0),(-106.62,32.0),(-106.53,31.78),(-108.21,31.78),(-108.21,31.33),(-109.05,31.33)],
'WY': [(-111.05,45.0),(-104.05,45.0),(-104.05,41.0),(-111.05,41.0)],
'ID': [(-117.03,49.0),(-116.05,49.0),(-116.05,47.98),(-115.5,47.3),(-114.5,46.65),(-114.5,45.55),(-113.5,45.0),(-112.8,44.4),(-111.05,44.5),(-111.05,42.0),(-117.03,42.0),(-117.03,43.7),(-116.95,44.2),(-117.2,44.4),(-116.9,44.9),(-116.5,45.6),(-116.92,46.0),(-117.04,46.42)],
'MT': [(-116.05,49.0),(-104.05,49.0),(-104.05,45.0),(-111.05,45.0),(-111.05,44.5),(-112.8,44.4),(-113.5,45.0),(-114.5,45.55),(-114.5,46.65),(-115.5,47.3),(-116.05,47.98)],
'ND': [(-104.05,49.0),(-97.23,49.0),(-96.85,47.6),(-96.6,46.6),(-96.56,45.94),(-104.05,45.94)],
'SD': [(-104.05,45.94),(-96.56,45.94),(-96.45,45.3),(-96.45,43.5),(-96.45,42.49),(-97.2,42.85),(-98.0,42.77),(-98.5,43.0),(-104.05,43.0)],
'NE': [(-104.05,43.0),(-98.5,43.0),(-98.0,42.77),(-97.2,42.85),(-96.45,42.49),(-96.0,41.5),(-95.93,41.26),(-95.85,40.6),(-95.31,40.0),(-102.05,40.0),(-102.05,41.0),(-104.05,41.0)],
'KS': [(-102.05,40.0),(-95.31,40.0),(-94.9,39.75),(-94.61,39.1),(-94.62,37.0),(-102.05,37.0)],
'OK': [(-103.0,37.0),(-94.62,37.0),(-94.43,35.4),(-94.48,33.64),(-95.5,33.88),(-97.0,33.75),(-98.0,34.1),(-99.2,34.4),(-100.0,34.56),(-100.0,36.5),(-103.0,36.5)],
'TX': [(-106.62,32.0),(-103.06,32.0),(-103.0,36.5),(-100.0,36.5),(-100.0,34.56),(-99.2,34.4),(-98.0,34.1),(-97.0,33.75),(-95.5,33.88),(-94.48,33.64),(-94.04,33.55),(-94.04,31.0),(-93.7,30.1),(-93.85,29.7),(-93.8,29.0),(-96.5,25.5),(-97.15,25.95),(-98.5,26.2),(-99.5,27.5),(-100.3,28.3),(-101.0,29.8),(-102.4,29.8),(-103.0,29.0),(-104.5,29.6),(-105.0,30.6),(-106.53,31.78)],
'LA': [(-94.04,33.02),(-91.15,33.0),(-91.05,32.3),(-91.63,31.0),(-89.73,31.0),(-89.6,30.18),(-89.0,29.0),(-93.8,29.0),(-93.85,29.7),(-93.7,30.1),(-94.04,31.0)],
'AR': [(-94.62,36.5),(-90.15,36.5),(-90.37,36.0),(-89.7,36.0),(-90.1,35.0),(-90.6,34.4),(-91.15,33.0),(-94.04,33.02),(-94.04,33.55),(-94.48,33.64),(-94.43,35.4)],
'MO': [(-95.77,40.58),(-91.43,40.38),(-91.36,39.7),(-90.7,39.1),(-90.18,38.9),(-90.18,38.6),(-90.35,38.2),(-89.5,37.3),(-89.18,37.0),(-89.5,36.5),(-89.7,36.0),(-90.37,36.0),(-90.15,36.5),(-94.62,36.5),(-94.62,37.0),(-94.61,39.1),(-94.9,39.75),(-95.31,40.0),(-95.85,40.6)],
'IA': [(-96.45,43.5),(-91.22,43.5),(-91.05,42.75),(-90.64,42.5),(-90.2,41.85),(-90.57,41.52),(-91.1,40.8),(-91.43,40.38),(-95.77,40.58),(-95.85,40.6),(-95.93,41.26),(-96.0,41.5),(-96.45,42.49)],
'MN': [(-97.23,49.0),(-95.15,49.0),(-95.15,49.38),(-94.6,48.7),(-93.0,48.6),(-92.0,48.3),(-89.5,48.0),(-92.1,46.7),(-92.3,46.65),(-92.29,46.0),(-92.75,45.5),(-92.8,44.75),(-92.0,44.4),(-91.4,43.9),(-91.22,43.5),(-96.45,43.5),(-96.45,45.3),(-96.56,45.94),(-96.6,46.6),(-96.85,47.6)],
'WI': [(-92.1,46.7),(-91.5,47.1),(-90.4,47.1),(-90.4,46.57),(-89.1,46.1),(-88.1,45.9),(-87.6,45.1),(-86.8,45.3),(-87.0,44.0),(-87.3,43.0),(-87.5,42.49),(-90.64,42.5),(-91.05,42.75),(-91.22,43.5),(-91.4,43.9),(-92.0,44.4),(-92.8,44.75),(-92.75,45.5),(-92.29,46.0),(-92.3,46.65)],
'IL': [(-90.64,42.5),(-87.5,42.49),(-87.2,42.0),(-87.525,41.76),(-87.53,39.35),(-87.6,38.7),(-88.03,37.8),(-88.1,37.5),(-88.5,37.1),(-89.18,37.0),(-89.5,37.3),(-90.35,38.2),(-90.18,38.6),(-90.18,38.9),(-90.7,39.1),(-91.36,39.7),(-91.43,40.38),(-91.1,40.8),(-90.57,41.52),(-90.2,41.85)],
'IN': [(-87.525,41.76),(-84.8,41.76),(-84.82,39.1),(-85.5,38.7),(-86.0,38.1),(-86.5,37.9),(-87.1,37.8),(-88.03,37.8),(-87.6,38.7),(-87.53,39.35)],
'MI': [(-86.82,41.76),(-84.8,41.76),(-83.45,41.73),(-83.15,42.0),(-83.12,42.25),(-83.05,42.32),(-82.9,42.35),(-82.6,42.5),(-82.45,42.95),(-82.4,43.05),(-82.13,43.6),(-82.5,45.3),(-83.6,45.95),(-84.12,46.25),(-84.35,46.48),(-84.6,46.5),(-85.0,47.0),(-88.4,48.3),(-89.5,48.0),(-90.4,47.1),(-90.4,46.57),(-89.1,46.1),(-88.1,45.9),(-87.6,45.1),(-86.8,45.3),(-87.0,44.0),(-87.3,43.0),(-87.5,42.49),(-87.2,42.0),(-87.525,41.76)],
'OH': [(-84.8,41.76),(-83.45,41.73),(-82.5,41.68),(-81.0,42.15),(-80.52,42.25),(-80.52,40.64),(-80.65,40.1),(-80.9,39.6),(-81.5,39.35),(-81.7,39.2),(-82.2,38.6),(-82.6,38.4),(-83.0,38.7),(-83.7,38.65),(-84.4,39.1),(-84.82,39.1)],
'PA': [(-80.52,42.25),(-79.76,42.5),(-79.76,42.0),(-75.36,42.0),(-75.08,41.8),(-74.69,41.36),(-75.13,40.85),(-75.05,40.4),(-74.72,40.15),(-75.13,39.95),(-75.4,39.8),(-75.6,39.84),(-75.79,39.72),(-79.48,39.72),(-80.52,39.72),(-80.52,40.64)],
'NJ': [(-74.69,41.36),(-73.93,41.0),(-73.95,40.85),(-74.025,40.76),(-74.03,40.70),(-74.06,40.66),(-74.15,40.64),(-74.22,40.55),(-74.25,40.49),(-73.9,40.45),(-73.9,39.0),(-75.0,38.8),(-75.55,39.6),(-75.4,39.8),(-75.13,39.95),(-74.72,40.15),(-75.05,40.4),(-75.13,40.85)],
'NY': [(-79.76,42.0),(-79.76,42.5),(-79.05,42.9),(-79.0,43.27),(-79.0,43.6),(-76.3,43.65),(-76.4,44.2),(-75.3,44.85),(-74.73,45.0),(-73.34,45.01),(-73.35,44.3),(-73.35,44.0),(-73.43,43.6),(-73.25,43.5),(-73.26,42.75),(-73.5,42.05),(-73.49,42.05),(-73.55,41.29),(-73.66,41.0),(-72.0,41.25),(-71.8,41.1),(-71.8,40.9),(-74.0,40.45),(-74.25,40.49),(-74.22,40.55),(-74.15,40.64),(-74.06,40.66),(-74.03,40.70),(-74.025,40.76),(-73.95,40.85),(-73.93,41.0),(-74.69,41.36),(-75.08,41.8),(-75.36,42.0)],
'CT': [(-73.49,42.05),(-71.8,42.02),(-71.8,41.3),(-72.0,41.25),(-73.66,41.0),(-73.55,41.29)],
'RI': [(-71.8,42.02),(-71.38,42.02),(-71.34,41.8),(-71.12,41.65),(-71.1,41.3),(-71.8,41.3)],
'MA': [(-73.5,42.05),(-73.26,42.75),(-72.46,42.73),(-71.3,42.7),(-70.9,42.88),(-70.4,42.9),(-69.8,42.0),(-69.8,41.2),(-71.1,41.3),(-71.12,41.65),(-71.34,41.8),(-71.38,42.02),(-71.8,42.02),(-73.49,42.05)],
'VT': [(-73.34,45.01),(-71.5,45.01),(-71.6,44.5),(-72.05,44.3),(-72.3,43.7),(-72.4,43.0),(-72.46,42.73),(-73.26,42.75),(-73.25,43.5),(-73.43,43.6),(-73.35,44.0),(-73.35,44.3)],
'NH': [(-71.5,45.01),(-71.08,45.3),(-71.0,44.5),(-70.97,43.5),(-70.7,43.07),(-70.6,42.9),(-70.9,42.88),(-71.3,42.7),(-72.46,42.73),(-72.4,43.0),(-72.3,43.7),(-72.05,44.3),(-71.6,44.5)],
'ME': [(-71.08,45.3),(-70.3,45.9),(-70.0,46.7),(-69.2,47.45),(-68.3,47.35),(-67.8,47.07),(-67.8,45.7),(-67.4,45.15),(-67.0,44.8),(-66.9,44.0),(-70.0,43.0),(-70.6,42.9),(-70.7,43.07),(-70.97,43.5),(-71.0,44.5)],
'DE': [(-75.79,39.72),(-75.6,39.84),(-75.4,39.8),(-75.55,39.6),(-75.1,39.0),(-75.0,38.45),(-75.7,38.45)],
'MD': [(-79.48,39.72),(-75.79,39.72),(-75.7,38.45),(-75.0,38.45),(-75.25,38.03),(-75.65,37.95),(-76.25,37.9),(-76.9,38.2),(-77.25,38.6),(-77.04,38.79),(-76.91,38.89),(-77.04,38.99),(-77.12,38.93),(-77.25,39.0),(-77.5,39.2),(-77.72,39.32),(-78.0,39.6),(-78.35,39.62),(-78.8,39.6),(-79.0,39.47),(-79.48,39.2)],
'DC': [(-77.04,38.99),(-76.91,38.89),(-77.04,38.79),(-77.12,38.93)],
'VA': [(-83.68,36.6),(-75.87,36.55),(-75.2,37.0),(-75.25,38.03),(-75.65,37.95),(-76.25,37.9),(-76.9,38.2),(-77.25,38.6),(-77.04,38.79),(-77.12,38.93),(-77.25,39.0),(-77.5,39.2),(-77.72,39.32),(-78.35,39.18),(-78.87,38.76),(-79.3,38.4),(-79.8,38.0),(-80.3,37.5),(-81.0,37.3),(-81.7,37.2),(-82.3,37.3)],
'WV': [(-80.52,40.64),(-80.52,39.72),(-79.48,39.72),(-79.48,39.2),(-79.0,39.47),(-78.8,39.6),(-78.35,39.62),(-78.0,39.6),(-77.72,39.32),(-78.35,39.18),(-78.87,38.76),(-79.3,38.4),(-79.8,38.0),(-80.3,37.5),(-81.0,37.3),(-81.7,37.2),(-82.3,37.3),(-82.6,38.17),(-82.6,38.4),(-82.2,38.6),(-81.7,39.2),(-81.5,39.35),(-80.9,39.6),(-80.65,40.1)],
'KY': [(-89.5,36.5),(-89.18,37.0),(-88.5,37.1),(-88.1,37.5),(-88.03,37.8),(-87.1,37.8),(-86.5,37.9),(-86.0,38.1),(-85.5,38.7),(-84.82,39.1),(-84.4,39.1),(-83.7,38.65),(-83.0,38.7),(-82.6,38.4),(-82.6,38.17),(-82.3,37.3),(-83.68,36.6),(-88.07,36.63),(-88.05,36.5)],
'TN': [(-89.5,36.5),(-88.05,36.5),(-88.07,36.63),(-83.68,36.6),(-81.68,36.59),(-82.0,36.15),(-82.6,35.95),(-83.0,35.75),(-83.5,35.55),(-84.0,35.25),(-84.32,35.0),(-85.6,35.0),(-88.2,35.0),(-90.1,35.0),(-89.7,36.0)],
'NC': [(-81.68,36.59),(-75.87,36.55),(-75.3,36.0),(-75.2,35.2),(-77.5,33.5),(-78.5,33.85),(-79.67,34.8),(-80.8,34.8),(-80.93,35.1),(-81.04,35.15),(-82.4,35.2),(-83.1,35.0),(-84.32,35.0),(-84.0,35.25),(-83.5,35.55),(-83.0,35.75),(-82.6,35.95),(-82.0,36.15)],
'SC': [(-83.1,35.0),(-82.4,35.2),(-81.04,35.15),(-80.93,35.1),(-80.8,34.8),(-79.67,34.8),(-78.5,33.85),(-77.5,33.5),(-80.0,31.5),(-80.87,32.03),(-81.15,32.2),(-81.5,32.8),(-81.9,33.4),(-82.2,33.6),(-82.6,34.0),(-83.1,34.6),(-83.35,34.7)],
'GA': [(-85.6,35.0),(-84.32,35.0),(-83.1,35.0),(-83.35,34.7),(-83.1,34.6),(-82.6,34.0),(-82.2,33.6),(-81.9,33.4),(-81.5,32.8),(-81.15,32.2),(-80.87,32.03),(-80.0,31.5),(-80.5,31.0),(-81.45,30.7),(-82.0,30.57),(-84.86,30.7),(-85.0,31.0),(-85.1,31.5),(-85.0,32.0),(-85.0,32.3)],
'FL': [(-87.6,31.0),(-85.0,31.0),(-84.86,30.7),(-82.0,30.57),(-81.45,30.7),(-80.5,31.0),(-79.5,25.0),(-80.0,24.3),(-83.2,24.3),(-83.0,26.0),(-84.5,29.5),(-86.0,30.0),(-87.45,30.0),(-87.45,30.3)],
'AL': [(-88.2,35.0),(-85.6,35.0),(-85.0,32.3),(-85.0,32.0),(-85.1,31.5),(-85.0,31.0),(-87.6,31.0),(-87.45,30.3),(-87.45,30.0),(-88.4,30.0),(-88.4,30.2),(-88.47,31.9)],
'MS': [(-90.1,35.0),(-88.2,35.0),(-88.47,31.9),(-88.4,30.2),(-88.4,30.0),(-89.0,29.0),(-89.6,30.18),(-89.73,31.0),(-91.63,31.0),(-91.05,32.3),(-91.15,33.0),(-90.6,34.4)],
'AK': [(-179.9,51.0),(-179.9,72.0),(-141.0,72.0),(-141.0,60.3),(-139.0,60.0),(-137.5,59.0),(-135.5,59.8),(-133.4,58.4),(-131.0,56.2),(-130.0,55.9),(-130.0,54.7),(-133.0,54.0),(-160.0,51.0)],
}
NAMES = {'AL':'Alabama','AK':'Alaska','AZ':'Arizona','AR':'Arkansas','CA':'California','CO':'Colorado','CT':'Connecticut','DE':'Delaware','DC':'District of Columbia','FL':'Florida','GA':'Georgia','ID':'Idaho','IL':'Illinois','IN':'Indiana','IA':'Iowa','KS':'Kansas','KY':'Kentucky','LA':'Louisiana','ME':'Maine','MD':'Maryland','MA':'Massachusetts','MI':'Michigan','MN':'Minnesota','MS':'Mississippi','MO':'Missouri','MT':'Montana','NE':'Nebraska','NV':'Nevada','NH':'New Hampshire','NJ':'New Jersey','NM':'New Mexico','NY':'New York','NC':'North Carolina','ND':'North Dakota','OH':'Ohio','OK':'Oklahoma','OR':'Oregon','PA':'Pennsylvania','RI':'Rhode Island','SC':'South Carolina','SD':'South Dakota','TN':'Tennessee','TX':'Texas','UT':'Utah','VT':'Vermont','VA':'Virginia','WA':'Washington','WV':'West Virginia','WI':'Wisconsin','WY':'Wyoming'}

def pip(x, y, poly):
    inside = False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % n]
        if (y1 > y) != (y2 > y):
            xi = x1 + (y - y1) * (x2 - x1) / (y2 - y1)
            if x < xi:
                inside = not inside
    return inside

def states_at(lat, lng):
    return [s for s, p in S.items() if pip(lng, lat, p)]

def miles(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(h))

# International land borders (polylines) for the "near border" flag.
INTL = [
    [(-117.12,32.53),(-114.72,32.72),(-114.81,32.49),(-111.07,31.33),(-108.21,31.33),(-108.21,31.78),(-106.53,31.78),(-105.0,30.6),(-104.5,29.6),(-103.0,29.0),(-102.4,29.8),(-101.0,29.8),(-100.3,28.3),(-99.5,27.5),(-98.5,26.2),(-97.15,25.95)],
    [(-123.05,49.0),(-95.15,49.0)],
    [(-89.5,48.0),(-88.4,48.3),(-85.0,47.0),(-84.6,46.5),(-84.35,46.48),(-84.12,46.25),(-83.6,45.95),(-82.5,45.3),(-82.13,43.6),(-82.4,43.05),(-82.45,42.95),(-82.6,42.5),(-82.9,42.35),(-83.05,42.32),(-83.12,42.25),(-83.15,42.0)],
    [(-79.05,42.9),(-79.0,43.27)], [(-75.3,44.85),(-74.73,45.0),(-71.5,45.01),(-71.08,45.3),(-70.3,45.9),(-70.0,46.7),(-69.2,47.45),(-68.3,47.35),(-67.8,47.07),(-67.8,45.7),(-67.4,45.15)],
]
def seg_miles(p, a, b):
    # crude: sample the segment
    best = 1e9
    for k in range(21):
        t = k / 20
        q = (a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * t)
        best = min(best, miles(p, q))
    return best
def near_intl(lat, lng):
    return min(seg_miles((lat, lng), l[i], l[i + 1]) for l in INTL for i in range(len(l) - 1))

def assign_state(lat, lng):
    hit = states_at(lat, lng)
    flag = None
    if len(hit) == 1:
        st = hit[0]
    elif len(hit) > 1:
        st = hit[0]; flag = 'on a drawn border between ' + '/'.join(hit)
    else:
        # nearest state within ~0.25 deg (coastal fringe, river edges)
        st = None
        for r in (0.03, 0.06, 0.1):
            near = collections.Counter()
            for dx in (-r, 0, r):
                for dy in (-r, 0, r):
                    for s in states_at(lat + dy, lng + dx):
                        near[s] += 1
            if near:
                st = near.most_common(1)[0][0]; flag = 'outside every drawn state; nearest is ' + st
                break
        if st is None:
            return None, None
    # near-border check: shift ~3 miles each way
    others = set()
    for dx, dy in ((0.03, 0), (-0.03, 0), (0, 0.022), (0, -0.022), (0.021, 0.016), (-0.021, 0.016), (0.021, -0.016), (-0.021, -0.016)):
        for s in states_at(lat + dy, lng + dx):
            if s != st:
                others.add(s)
    if others and not flag:
        flag = 'within ~1.5 miles of the drawn %s line' % '/'.join(sorted(others))
    return st, flag

# ---- metros and trip areas. Order matters: the first hit within radius wins.
METROS = [
    # name, lat, lng, radius miles, kind
    ('San Diego', 32.80, -117.12, 38, 'home'),
    ('Chicago', 41.88, -87.70, 42, 'home'),
    ('Dallas-Fort Worth', 32.85, -97.00, 45, 'home'),
    ('Phoenix', 33.45, -111.95, 45, 'home'),
    ('Tucson', 32.25, -110.95, 30, 'metro'),
    ('Flagstaff and Sedona', 35.05, -111.75, 32, 'metro'),
    ('Los Angeles', 34.05, -118.30, 40, 'metro'),
    ('Palm Springs and Coachella Valley', 33.75, -116.35, 22, 'metro'),
    ('New York City', 40.73, -73.97, 25, 'metro'),
    ('Austin', 30.29, -97.75, 30, 'metro'),
    ('Houston', 29.80, -95.45, 40, 'metro'),
    ('San Antonio', 29.45, -98.50, 25, 'metro'),
    ('Detroit', 42.40, -83.15, 25, 'metro'),
    ('Ann Arbor', 42.28, -83.74, 12, 'home'),
    ('Milwaukee', 43.04, -87.92, 25, 'metro'),
    ('Denver and Boulder', 39.80, -105.05, 32, 'metro'),
    ('Colorado Springs', 38.86, -104.85, 18, 'metro'),
    ('Seattle', 47.60, -122.30, 30, 'metro'),
    ('Portland', 45.52, -122.65, 25, 'metro'),
    ('San Francisco Bay Area', 37.70, -122.25, 45, 'metro'),
    ('Las Vegas', 36.15, -115.15, 25, 'metro'),
    ('Washington DC', 38.90, -77.03, 25, 'metro'),
    ('Boston', 42.36, -71.08, 20, 'metro'),
    ('Philadelphia', 39.95, -75.16, 18, 'metro'),
    ('Pittsburgh', 40.44, -79.99, 15, 'metro'),
    ('Minneapolis-St. Paul', 44.97, -93.20, 25, 'metro'),
    ('Atlanta', 33.76, -84.38, 25, 'metro'),
    ('Santa Fe', 35.69, -105.94, 20, 'metro'),
    ('Albuquerque', 35.10, -106.62, 20, 'metro'),
    ('Salt Lake City', 40.70, -111.90, 30, 'metro'),
    ('Boise', 43.62, -116.20, 20, 'metro'),
    ('Bozeman', 45.68, -111.04, 25, 'metro'),
    ('Jackson Hole', 43.48, -110.76, 12, 'metro'),
    ('Moab', 38.57, -109.55, 14, 'metro'),
    ('St. George', 37.10, -113.58, 18, 'metro'),
    ('Page and Lake Powell', 36.91, -111.46, 22, 'metro'),
    ('Bisbee and Sierra Vista', 31.45, -110.05, 28, 'metro'),
    ('Traverse City', 44.80, -85.80, 35, 'metro'),
    ('Kansas City', 39.10, -94.58, 20, 'metro'),
    ('Columbus', 39.96, -83.00, 18, 'metro'),
    ('Orlando', 28.50, -81.40, 25, 'metro'),
    ('Fort Lauderdale and Miami', 26.00, -80.20, 30, 'metro'),
    ('New Orleans', 29.95, -90.07, 25, 'metro'),
    ('Nashville', 36.16, -86.78, 20, 'metro'),
    ('Rochester NY', 43.16, -77.61, 15, 'metro'),
    ('Steamboat Springs', 40.48, -106.83, 15, 'metro'),
]
PARKS = [
    ('Grand Canyon', 36.15, -112.10, 38), ('Zion', 37.25, -113.00, 18), ('Bryce Canyon', 37.60, -112.17, 15),
    ('Arches and Canyonlands', 38.55, -109.75, 35), ('Capitol Reef', 38.29, -111.26, 22),
    ('Yellowstone', 44.60, -110.55, 50), ('Grand Teton', 43.79, -110.68, 22), ('Glacier', 48.68, -113.75, 40),
    ('Rocky Mountain', 40.34, -105.68, 20), ('Great Sand Dunes', 37.73, -105.51, 15), ('Black Canyon of the Gunnison', 38.57, -107.72, 12),
    ('Mesa Verde', 37.18, -108.49, 15), ('Joshua Tree', 33.95, -116.00, 35), ('Death Valley', 36.45, -117.10, 60),
    ('Sequoia and Kings Canyon', 36.50, -118.65, 35), ('Yosemite', 37.80, -119.40, 35), ('Olympic', 47.85, -123.85, 60),
    ('Mount Rainier', 46.85, -121.75, 22), ('North Cascades', 48.70, -121.20, 25), ('Crater Lake', 42.90, -122.10, 15),
    ('Redwood', 41.40, -124.05, 30), ('Badlands', 43.85, -102.34, 25), ('Petrified Forest', 34.98, -109.79, 15),
    ('White Sands', 32.78, -106.33, 20), ('Carlsbad Caverns', 32.17, -104.44, 15), ('Isle Royale', 48.00, -88.90, 30),
    ('Voyageurs', 48.50, -92.85, 25), ('Pictured Rocks', 46.55, -86.40, 25), ('New River Gorge', 38.07, -81.08, 15),
    ('Black Hills and Mount Rushmore', 43.88, -103.46, 30), ('Saguaro', 32.25, -110.95, 1),
    ('Sawtooth', 44.15, -114.95, 30), ('Monument Valley', 37.00, -110.10, 25), ('Lake Tahoe', 39.10, -120.05, 22),
    ('Anza-Borrego', 33.25, -116.40, 25), ('Mount Hood and the Gorge', 45.50, -121.90, 25), ('Cuyamaca', 32.95, -116.58, 8),
    ('Lassen and Shasta', 41.00, -122.00, 45),
]

def area_for(lat, lng):
    best = None
    for name, la, lo, r, kind in METROS:
        d = miles((lat, lng), (la, lo))
        if d <= r and (best is None or d / r < best[2]):
            best = (name, kind, d / r)
    if best:
        return best[0], best[1]
    for name, la, lo, r in PARKS:
        if miles((lat, lng), (la, lo)) <= r:
            return name, 'park'
    return None, None


GROUP = {}
for g, ls in {
    'coffee': ['Coffee', 'Tea + Boba'],
    'sweets': ['Bakery', 'Sweets', 'Dessert', 'Donuts'],
    'bars': ['Bars', 'Wine Bars', 'Pubs', 'Soccer Bar', 'Drinks', 'Sake'],
    'culture': ['Museums', 'Theaters', 'Libraries', 'Architecture', 'Zoos', 'Amusement Parks', 'Bowling'],
    'outdoors': ['Parks', 'Beaches', 'Hikes', 'Camp Grounds', 'Photo Locations', 'Plane Spotting', 'Seals', 'Hot Springs'],
    'shopping': ['Shopping', 'Market', 'Groceries', 'Bookstores', 'Butcher', 'Knives', 'Camera Stores', 'Micro Center', 'Tortillas', 'Cheese & Charcuterie'],
    'areas': ['Neighborhoods', 'Train Stations'],
    'errands': ['Barbershop', 'Hotels'],
}.items():
    for l in ls:
        GROUP[l] = g
REGION = {}
for k, v in {'Southern California': 'CA', 'Southwest': 'AZ NM NV UT', 'Rockies': 'CO WY MT ID',
             'Texas and the South Central': 'TX OK LA AR', 'Great Lakes and Upper Midwest': 'IL MI WI MN OH IN',
             'Pacific Northwest': 'WA OR', 'Northeast and Mid-Atlantic': 'NY NJ PA MA MD DC CT RI VT NH ME DE VA WV',
             'Southeast': 'GA FL NC SC TN AL MS KY', 'Plains': 'SD ND NE KS MO IA', 'Alaska': 'AK'}.items():
    for st in v.split():
        REGION[st] = k

ADDR = re.compile(r'^\d+\s+([NSEW]{1,2}\.?\s+)?[\w .]*?\b(St|Ave|Rd|Dr|Blvd|Ln|Ct|Way|Pkwy|Hwy|Cir|Pl|Ter)\b|^\d+\s+[A-Z]{2}-\d+|^[NSEW]\.? Main St$', re.I)
COORD = re.compile(r'^\d+°|^Dropped pin$', re.I)
HOTELISH = re.compile(r'\b(hotel|hyatt|marriott|westin|sheraton|four points|resort|suites|autograph collection|curio collection|tribute portfolio|best western|motor lodge|valley lodge|pendry|hilton)\b', re.I)
HOMEISH = re.compile(r'#\s*\w+$|\b(apt|unit|suite)\b', re.I)
# Street names in residential grids (Dr, Ct, Ln, Cir and numbered N/S streets
# with no business attached). Arterials (Blvd, Rd, Hwy, Madison St) are left
# to the lookup.
RESIDENTIAL = re.compile(r'^\d+\s+\w+(\s\w+)?\s(Dr|Ct|Ln|Cir|Ter|Pl)$|^\d+\s+[NSEW]\s+\d+(st|nd|rd|th)\s+St$|^\d+\s+\w+\s+Ave$|^\d+\s+[NSEW]\s+\w+\s+St$|^\d+\s+\w+\s+St\s+SW$', re.I)
WORKISH = re.compile(r'railroad company|corporate|headquarters$|\boffice\b|cowork', re.I)
PRIVATE_NOTE = re.compile(r"\b(grammy|hayley|sarah and bill)\b", re.I)
PEOPLE_NOTE = re.compile(r"\b(rec from|suggestion|ashley|diane|ethan|kenji rec|ryan at)\b", re.I)
UTILITY = re.compile(r'\b(supercharger|charging|costco|rei|walmart|staples|exxon|love\'s|pilot travel|parking|service center|shuttle pickup|ballot box)\b', re.I)
CLOSED = re.compile(r'closed|permanently|moved|gone|no longer|out of business', re.I)

def main():
    rows = json.load(open(SRC))
    counts = collections.Counter()
    excluded_count_only = collections.Counter()
    by = {}
    for r in rows:
        L = r['list']
        lat, lng = r['lat'], r['lng']
        m = re.search(r'/search/(-?[\d.]+),(-?[\d.]+)', r['url'] or '')
        if lat is None and m:
            lat, lng = float(m.group(1)), float(m.group(2))
        if L in EXCLUDE:
            continue
        if lat is None:
            st = None
        else:
            st, _ = assign_state(lat, lng) if (17 < lat < 72 and lng < -60) else (None, None)
        if L in COUNT_ONLY:
            if st:
                excluded_count_only[L] += 1
            continue
        key = r['fid'] if r['fid'] and not r['fid'].startswith('0x0:') else ('pin:%s' % r['url'])
        p = by.setdefault(key, {'fid': r['fid'], 'name': r['title'], 'url': r['url'], 'lat': lat, 'lng': lng,
                                'notes': [], 'lists': [], 'rows': 0})
        p['rows'] += 1
        if L not in p['lists']:
            p['lists'].append(L)
        if r['note'] and r['note'] not in p['notes']:
            p['notes'].append(r['note'])
        if p['lat'] is None and lat is not None:
            p['lat'], p['lng'] = lat, lng

    out, outside, noloc = [], collections.Counter(), []
    for key, p in by.items():
        lat, lng = p['lat'], p['lng']
        flags = []
        if lat is None:
            if any(l in p['lists'] for l in p['lists']):
                noloc.append(p)
            # keep dead pins that are plausibly US so the plan can count them
            if not re.search(r'dallas|chicago|san diego', p['name'], re.I) and not p['fid']:
                continue
            st, sflag = None, 'no coordinates in the export'
        elif not (17 < lat < 72 and lng < -60):
            continue
        else:
            if 18 < lat < 23 and -161 < lng < -154:
                outside['Hawaii'] += 1; continue
            st, sflag = assign_state(lat, lng)
            if st is None:
                outside['Canada or Mexico'] += 1; continue
            if near_intl(lat, lng) < 3:
                flags.append('within 3 miles of the Canada or Mexico border; check the country')
        if sflag:
            flags.append(sflag)
        name = p['name']
        lists = p['lists']
        cats = [l for l in lists if l not in SAVE_MODEL and l not in PLACE_LISTS]
        cat = cats[0] if cats else None
        if cat in ('Theaters(1)',): cat = 'Theaters'
        if cat in ('Seafood(1)',): cat = 'Seafood'
        if cat in ('Chinese(1)',): cat = 'Chinese'
        area, akind = area_for(lat, lng) if lat is not None else (None, None)
        if lat is None and re.search(r'dallas', name, re.I):
            area, akind = 'Dallas-Fort Worth', 'home'
        note = ' / '.join(p['notes'])
        sloppy = []
        if COORD.search(name): sloppy.append('coordinates or dropped pin as the name')
        elif ADDR.search(name): sloppy.append('street address as the name')
        if not p['fid'] or p['fid'].startswith('0x0:'): sloppy.append('no Google place id')
        if not p['url'].startswith('https://www.google.com/maps'): sloppy.append('not a Maps link')
        private = None
        if 'Hotels' in lists or HOTELISH.search(name) or HOTELISH.search(note):
            private = 'hotel' if 'Hotels' in lists else 'maybe a hotel (name or note); confirm on the Google pass'
        if PRIVATE_NOTE.search(note) or 'Will_s' in lists:
            private = 'private home'
        lookup = False
        if not private and 'street address as the name' in sloppy:
            lookup = True
            if UTILITY.search(note):
                private = 'errand or road stop'
            elif note:
                # his note names what is there (a dish, a business): a business to look up
                private = 'address only; look up on the Google pass, show only if it is a business'
            elif HOMEISH.search(name) or RESIDENTIAL.search(name):
                private = 'address only, looks like a home or rental (unit number or residential street); private unless the Google pass shows a business'
            else:
                private = 'address only; look up on the Google pass, show only if it is a business'
        if WORKISH.search(name):
            private = private or 'possible workplace (company office or headquarters); keep off'
        if UTILITY.search(name) or UTILITY.search(note):
            private = private or 'errand or road stop'
        closed = bool(CLOSED.search(note))
        rec = {
            'fid': p['fid'], 'name': name, 'state': st, 'state_name': NAMES.get(st) if st else None,
            'metro': area or ('Elsewhere in ' + NAMES[st] if st else None),
            'metro_kind': akind or ('elsewhere' if st else None),
            'lat': round(lat, 6) if lat is not None else None, 'lng': round(lng, 6) if lng is not None else None,
            'url': p['url'], 'note': note, 'lists': lists,
            'want': 'Want to go' in lists, 'fav': 'Favorite places' in lists,
            'default_list': 'Default list' in lists,
            'region': REGION.get(st) if st else None,
            'category': cat, 'other_categories': cats[1:],
            'group': (GROUP.get(cat, 'restaurants') if cat and cat != 'Flowers' else None),
            'group_unsure': cat == 'Flowers',
            'needs_category': cat is None,
            'keep_off_public': private,
            'lookup_needed': lookup or cat is None,
            'map_pin': None if private else ('star' if 'Favorite places' in lists else 'plain'),
            'note_names_people': bool(PEOPLE_NOTE.search(note)),
            'sloppy': sloppy, 'closed_in_note': closed,
            'state_unsure': bool(flags), 'flags': flags,
        }
        out.append(rec)

    # duplicates by folded name within 0.25 mile
    def fold(s): return re.sub(r'[^a-z0-9]', '', s.lower())
    groups = collections.defaultdict(list)
    for i, r in enumerate(out):
        groups[fold(r['name'])].append(i)
    for k, idx in groups.items():
        if len(idx) < 2 or not k: continue
        for a in idx:
            for b in idx:
                if a < b and out[a]['lat'] is not None and out[b]['lat'] is not None:
                    d = miles((out[a]['lat'], out[a]['lng']), (out[b]['lat'], out[b]['lng']))
                    tag = 'same name %s, %.1f mi away' % ('saved twice under different place ids' if d < 0.25 else 'as another save (another branch?)', d)
                    for x in (a, b):
                        out[x].setdefault('dupes', []).append(tag)
    for k, idx in groups.items():
        if len(idx) > 1 and k:
            hasfav = any(out[i]['fav'] for i in idx)
            for i in idx:
                out[i]['dupe_group'] = k
                out[i]['dupe_group_has_fav'] = hasfav
    out.sort(key=lambda r: (r['state'] or 'ZZ', r['metro'] or '', r['name'].lower()))
    meta = {
        'built': '2026-11-29', 'source': 'maps-export/places-all.json (Google Takeout, Saved)',
        'scope': '48 contiguous states, Alaska, DC. Hawaii, Canada, Mexico and the rest of the world are elsewhere.',
        'left_out': {'work lists': 'not inventoried', 'Chargers (US rows)': excluded_count_only['Chargers'],
                     'Car Wash (US rows)': excluded_count_only['Car Wash'],
                     'Hawaii places': outside['Hawaii'], 'Canada or Mexico places in the US box': outside['Canada or Mexico']},
        'state_method': 'offline point-in-polygon on hand-drawn simplified state outlines; state_unsure marks points within about 3 miles of a drawn line, outside every outline, or within 3 miles of the Canada or Mexico border',
        'area_method': 'nearest metro or trip area by radius (METROS, PARKS in the build script), else "Elsewhere in <state>"',
        'fields': 'category is the first saved category list (Theaters(1), Seafood(1), Chinese(1) folded into their main list); null means only Want to go / Favorite places / Default list / a place list',
    }
    meta['decisions'] = ('2026-11-29: structure B (hub, /places/us, home-city, trip-city and region maps on /places/<slug>); '
                         'homes San Diego, Chicago, Dallas-Fort Worth, Phoenix, Ann Arbor; every favorite starred; '
                         'Want to go as plain pins; filing goes to both his Google lists (after each city review) and the build data; '
                         'address-only saves shown only if the Google pass finds a business')
    json.dump({'meta': meta, 'places': out}, open(OUT, 'w'), ensure_ascii=False, indent=1)

    # Favorites ledger, checked against the export's own Favorite places rows.
    favs = [r for r in out if r['fav']]
    with open(LEDGER, 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['fid', 'name', 'city', 'state', 'lists', 'url', 'on_public_map', 'note_if_private'])
        for r in sorted(favs, key=lambda r: (r['state'] or 'ZZ', r['metro'] or '', r['name'].lower())):
            w.writerow([r['fid'] or '', r['name'], r['metro'] or '', r['state'] or '', '; '.join(r['lists']), r['url'],
                        'no' if r['keep_off_public'] else 'yes', r['keep_off_public'] or ''])
    keys_in = {(r['fid'] if r['fid'] and not r['fid'].startswith('0x0:') else 'pin:' + r['url']) for r in favs}
    fav_rows = [r for r in rows if r['list'] == 'Favorite places']
    us_rows, missing = [], []
    for r in fav_rows:
        lat, lng = r['lat'], r['lng']
        m = re.search(r'/search/(-?[\d.]+),(-?[\d.]+)', r['url'] or '')
        if lat is None and m:
            lat, lng = float(m.group(1)), float(m.group(2))
        if lat is None or not (17 < lat < 72 and lng < -60) or (18 < lat < 23 and -161 < lng < -154):
            continue
        if assign_state(lat, lng)[0] is None:
            continue
        us_rows.append(r)
        k = r['fid'] if r['fid'] and not r['fid'].startswith('0x0:') else 'pin:' + r['url']
        if k not in keys_in:
            missing.append(r['title'])
    uniq = {(r['fid'] or r['url']) for r in us_rows}
    print('ledger', len(favs), '| export Favorite places rows in US scope', len(us_rows), '(unique', len(uniq), ') | missing from ledger', missing)
    print('places', len(out), dict(outside), dict(excluded_count_only), 'no-loc kept', sum(1 for r in out if r['lat'] is None))

main()
