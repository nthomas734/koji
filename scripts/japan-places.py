#!/usr/bin/env python3
"""Build public/japan/places.json, the saved places behind /japan/places and
the nine KML layers at /japan/places/<group>.kml.

Input: Nathan's Google Takeout export, already decoded to
~/Documents/Code/maps-export/japan-places.json (495 places: name, lat, lng,
url, lists, note, city). Run from the repo root:

    python3 scripts/japan-places.py [path/to/japan-places.json]

What it changes on the way through (the same rules the approved mockup used):
- Hotels are left out (18). A hotel that is also on another list keeps only
  the other list (none today).
- Notes copied from articles are dropped (over 90 characters, unless the first
  sentence is short and his own, which is kept: "Weird pancakes.").
- The two "home station" notes with stay dates are dropped.
- Each place takes the group of its most specific list (PRI below).
  "Default list" is ignored when a place has another list.
- Favorites are starred by name against the favorites page (FAVK), with exact
  matches for areas so a ramen shop in Dotonbori isn't starred.
- Sixteen favorites that are not in his saved lists are added (EXTRA), placed from
  OpenStreetMap / GSI by the exact names and Maps queries koji's own stops use.
- Fifteen itinerary places from the two past trips, and Hasedera, are added
  unstarred (ITINERARY).
- Thirty-eight places from the 2027 itinerary that he saved after the export
  are added unstarred with Google's own name, pin and link (SAVED), and
  nineteen more from the 2027 itinerary as rebuilt on 2026-12-13
  (ITINERARY_2027), the same way.
- Saved pins that the export puts in the wrong place are moved (FIX, by
  name or by Google place id where two saved places share a name).
- Kinds his list names get wrong are corrected from a current source
  (KIND_FIX); two spellings in his notes are fixed (NOTE_FIX); saved places
  whose Google name is a street address get the place's name (NAME_FIX).
- Cities: CITY_FIX first, then any "Elsewhere" place within three miles of a
  town with three or more saved places takes that town (TOWNS).
- A hand-added place he has saved since is dropped in favour of the saved row
  (starred if it was a favorite); names compare folded, so Tōdai-ji is Todai-ji.

Output is compact arrays, not objects: about 90 KB, 25 KB gzipped.
  places: [name, lat, lng, google maps url, group index, kind, note, city, fav]
"""
import json, os, re, statistics, collections, sys, math, unicodedata

SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/Documents/Code/maps-export/japan-places.json')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'japan', 'places.json')

GROUPS = [
    ('restaurants', 'Restaurants', '#C0391F'),
    ('coffee', 'Coffee and tea', '#7A4A2A'),
    ('sweets', 'Bakeries and sweets', '#A8346E'),
    ('bars', 'Bars', '#7350B0'),
    ('temples', 'Temples and shrines', '#9A5B00'),
    ('museums', 'Museums', '#0F6F6A'),
    ('parks', 'Parks and photo spots', '#23784A'),
    ('shopping', 'Shopping and markets', '#1C6C9C'),
    ('areas', 'Neighborhoods and stations', '#55637F'),
]
G = {'Coffee': 1, 'Tea + Boba': 1, 'Drinks': 1, 'Bakery': 2, 'Sweets': 2, 'Bars': 3, 'Sake': 3,
     'Temples + Shrines': 4, 'Museums': 5, 'Theaters': 5, 'Parks': 6, 'Photo Locations': 6,
     'Amusement Parks': 6, 'Hot Springs': 6, 'Shopping': 7, 'Market': 7, 'Bookstores': 7,
     'Ceramics': 7, 'Konbini': 7, 'Neighborhoods': 8, 'Train Stations': 8}
LABEL = {'Soup': 'Ramen and noodles', 'Noodles': 'Ramen and noodles', 'Temples + Shrines': 'Temple or shrine',
         'Photo Locations': 'Photo spot', 'Train Stations': 'Station', 'Neighborhoods': 'Neighborhood',
         'Seafood(1)': 'Seafood', 'Tea + Boba': 'Tea and boba', 'Museums': 'Museum', 'Parks': 'Park',
         'Bars': 'Bar', 'Amusement Parks': 'Amusement park', 'Hot Springs': 'Hot spring', 'Theaters': 'Theater',
         'Bookstores': 'Bookstore', 'Street Food': 'Street food', 'Rice bowls': 'Rice bowls',
         'Hamburg Steak': 'Hamburg steak', 'Want to go': 'Restaurant', 'Food': 'Restaurant',
         'Ceramics': 'Ceramics', 'Konbini': 'Konbini', 'Drinks': 'Drinks', 'Shopping': 'Shop',
         'Market': 'Market', 'Coffee': 'Coffee', 'Sake': 'Sake bar'}
PRI = ['Neighborhoods', 'Train Stations', 'Coffee', 'Tea + Boba', 'Bars', 'Sake', 'Bakery', 'Sweets',
       'Temples + Shrines', 'Museums', 'Parks', 'Photo Locations', 'Market', 'Shopping', 'Soup', 'Sushi',
       'Yakitori', 'Curry', 'Pizza', 'Dumplings']
# Substrings of saved names that are on the favorites page. Okonomiyaki Sanpei
# and Shirogane Shokudo came off the page (2026-11-29), so they are not here.
# Kuromon Ichiba Market came back on the page (2026-12-06) with Tokyo Tower,
# Shibuya Loft and Osaka Castle.
FAVK = ['glitch coffee', 'hakata menbo akanoren', 'gyozarou', 'koffee mameya', 'epulor', 'new york bar',
        'omoide yokocho', 'tokyo dome', 'shinjuku gyoen', 'tokyo national museum',
        'mori art museum', 'bar seven', 'osaka aquarium kaiyukan', 'sushi hiro', 'shinsekai', 'udon taira', 'no coffee',
        '王餃子', 'wang gyoza', 'ohori park', 'nagasaki peace park', 'nabekanmuri',
        'nijo market', 'sapporo beer museum', 'norr', 'kamaiki', 'nara national museum', 'todai',
        'nara park', 'gion', 'sen-no-kaze', 'sen no kaze', 'atomic bomb museum',
        'lao lee', 'edo-tokyo open air', 'sanjusangendo', "philosopher's path", 'monkey park iwatayama',
        'good morning record bar', 'sicx', 'yatt nakazakicho', 'hakone open-air museum', 'gora brewery',
        'tokyo tower', 'shibuya loft', 'osaka castle', 'kuromon ichiba']
EXACT = {'dotonbori', 'gion', 'nijo market', 'nara park', 'ohori park', 'no coffee'}
# Kamakura (Kotoku-in, Hasedera) and Otaru Canal moved to the day-trip blocks
# (2026-11-29): not starred. Nakazakicho is a favorite with no saved
# neighborhood row, so only Yatt is starred there. The Hakone Open-Air Museum
# is back on the page, starred with the other Hakone favorites (2026-11-29).

# Saved pins that sit in the wrong place in the export (its coordinates were
# decoded from a cell id, and some come out off), by saved name. The record
# bar and SiCX are from the Google Maps links Nathan sent; the rest are the
# place in OpenStreetMap: 江戸東京たてもの園, the 哲学の道 footway by Honen-in
# (mid-path), 先斗町 by the Kamo river, 小樽運河 in central Otaru.
FIX = {
    'Edo-Tokyo Open Air Architectural Museum': (35.71637, 139.51274),
    'SiCX京都蒸留所 Gin Distillery & Cafe Bar': (34.98940, 135.76859),
    'GOOD morning RECORD BAR': (35.00341, 135.77025),
    "Philosopher's Path": (35.02252, 135.79499),
    'Pontocho': (35.00425, 135.77121),
    'Otaru Canal': (43.20202, 141.00060),
    # Pin audit (2026-11-29): every pin was looked up by name and city in
    # OpenStreetMap (Nominatim, then Photon, then the Japanese name), and
    # these were moved where the match was clearly the same place. The
    # Sapporo station shop, the Nijo Market stall and Omotesando Crossing
    # Park sit at the station, market or crossing their own name gives.
    "Universal Studios Japan": (34.66564, 135.43245),
    "Shimokitazawa": (35.66127, 139.66692),
    "Kamikōchi": (36.24884, 137.63784),
    "Yoshiro and Yoshio Taniguchi Museum of Architecture": (36.55577, 136.65087),
    "WEEKENDERS COFFEE ROASTERY": (34.99892, 135.76608),
    "Naoshima New Museum of Art": (34.45790, 133.99874),
    "Nagamachi Samurai District": (36.56363, 136.65076),
    "Statue of Liberty": (35.62786, 139.77185),
    "Arashiyama Bamboo Forest": (35.01681, 135.67126),
    "Otonari Coffee": (35.69821, 139.75662),
    "Odori Park": (43.05990, 141.34751),
    "neel nakazakicho": (34.70879, 135.50344),
    "MARK COFFEE ROASTERS": (34.70875, 135.50473),
    "Sannenzaka": (34.99753, 135.78106),
    "Ramen Jazzy Beats": (35.64280, 139.69717),
    "Marugo Tokyo": (35.69914, 139.76971),
    "Valley Gallery": (34.44790, 133.98943),
    "Sapporo Beer Museum": (43.07141, 141.36900),
    "かつ丼わか葉太宰府店": (33.51967, 130.53092),
    "LAMP LIGHT BOOKS CAFE": (43.05655, 141.34714),
    "pizza marumo": (35.64529, 139.70851),
    "Otaru Denuki Koji": (43.19739, 141.00290),
    "Bricolage bread & co.": (35.65916, 139.72828),
    "National Crafts Museum": (36.55907, 136.66181),
    "Akihabara Radio Kaikan": (35.69788, 139.77195),
    "Udon Taira": (33.58313, 130.41604),
    "SAVOY Azabujuban": (35.65489, 139.73642),
    "Honke Shibato": (34.69003, 135.50376),
    "townsfolk coffee": (36.56840, 136.65156),
    "KOFFEE MAMEYA": (35.66848, 139.71090),
    "Ogawa Coffee Laboratory Shimokitazawa": (35.66325, 139.66976),
    "MORIHICO . Geijutsugekijo": (43.06287, 141.35553),
    "Hijiri Bridge": (35.69975, 139.76552),
    "Pizzeria Brown Blossom": (35.00248, 135.76592),
    "GENERAL STORE RAILYARD 秋葉原": (35.69816, 139.77483),
    "Hakone Amazake Tea House": (35.20224, 139.04878),
    "NORR coffee roasters": (34.68800, 135.83277),
    "Glitch Coffee and Roasters GINZA": (35.66889, 139.76867),
    "Kiyose Kanayama Green Space Park": (35.79073, 139.52415),
    "Hill of the Buddha": (42.92054, 141.36274),
    "Roppongi Sta.": (35.66332, 139.73278),
    "Sapporo Nougakkou JR Sapporo Station Store": (43.06866, 141.35079),
    "OMOTESANDO CROSSING PARK": (35.66523, 139.71239),
    "Nijo Market Sapporo Seafood Donbe": (43.05825, 141.35846),
    # Google Maps (2026-11-29): the position his own saved link gives (the
    # !3d/!4d in the URL it redirects to), where it is more than 150 yards
    # from the pin above. 96 of the 477 saved links checked so far; the rest
    # are still the export's (or the audit's) position.
    "haiz coffee takayama": (36.14363, 137.25773),
    "Saneitei": (36.57225, 136.66820),
    "Higuma Doughnuts × Coffee Wrights Omotesando": (35.66777, 139.71048),
    "ARC": (35.70205, 139.78625),
    "Ourlog Coffee Honmachi": (34.68672, 135.49818),
    "Contrast": (33.58649, 130.40754),
    "Spot": (34.70835, 135.50417),
    "Sidewalk Coffee Roasters": (35.66426, 139.67124),
    "MaShu 神宮の杜": (43.05669, 141.31385),
    "Cafukuya": (43.05514, 141.32096),
    "LiLo Coffee KISSA": (34.67104, 135.50103),
    "epulor": (35.64704, 139.69770),
    "Yatt Nakazakicho": (34.70864, 135.50427),
    "U.Ni coffee／U.Ni Nail": (33.59060, 130.37605),
    "ACTUAL KYOTO": (35.00293, 135.74634),
    "ONIBUS COFFEE Nakameguro 3 Chome": (35.63862, 139.69799),
    "nadoya no katte": (35.67093, 139.68074),
    "Cafe Tsumugu": (34.59627, 133.77423),
    "zenta coffee 代官山": (35.63406, 139.71913),
    "PEOPLE": (36.65875, 138.18520),
    "aoma coffee": (34.68143, 135.50241),
    "Bar Seven": (34.66790, 135.50178),
    "COFFEE GALLERY ひがし茶屋街": (36.57250, 136.66674),
    "Rain coffee stand": (43.05756, 141.35317),
    "Ø JONES Fukuoka Dazaifu": (33.52024, 130.53230),
    "EUREKA!": (35.65940, 139.72240),
    "Mermaid Coffee Roasters": (43.05782, 141.35740),
    "BARISTART COFFEE": (43.05652, 141.35084),
    "NO COFFEE": (33.57660, 130.40018),
    "Tokyo DisneySea": (35.62671, 139.88508),
    "Sapporo Breweries, Ltd. Hokkaido Factory": (42.86180, 141.60300),
    "Single O Ryogoku Roastworks/Cafe": (35.69799, 139.80326),
    # Google Maps place page (2026-11-29): the export put it about 1.3 miles
    # off, across town.
    "Watashiba-dōri terrace": (34.40747, 133.20051),
}

# Kinds that his list names get wrong, checked against a current source
# (2026-11-29). name -> (group index, kind).
KIND_FIX = {
    # Michelin Guide: three-star Kyoto kaiseki ryotei (saved in "Soup").
    'Kikunoi Honten': (0, 'Kaiseki'),
    # Tabelog: rice restaurant, a course built around clay-pot rice (saved in "Sushi").
    'Hachidaime Gihey': (0, 'Rice'),
    # TableCheck (its booking page): kaiseki in Gion (saved in "Yakitori").
    'Gion Karyo': (0, 'Kaiseki'),
    # Tabelog: izakaya, oden and kushiyaki on Kawaramachi (saved in "Yakitori").
    'Isozumi': (0, 'Izakaya'),
    # Castles stay with temples and shrines (Nathan, 2026-11-29), labelled as castles.
    'Fukuyama Castle': (4, 'Castle'),
    'Himeji Castle': (4, 'Castle'),
    'Osaka Castle': (4, 'Castle'),
    'Nagoya Castle': (4, 'Castle'),
    'Hiroshima Castle': (4, 'Castle'),
    'Fukuoka Castle Ruins': (4, 'Castle'),
    # Saved in "Photo Locations"; a yakitori restaurant by its own name.
    'Charcoal grilled yakitori Kuwadori Namba store': (0, 'Yakitori'),
    # The clock "had nowhere to go" (Nathan): a landmark, not a shrine.
    'Otaru Steam Clock': (6, 'Landmark'),
    # Visit Hokkaido: an alley of food stalls by the canal.
    'Otaru Denuki Koji': (0, 'Food alley'),
}

# Saved places whose Google name is a street address. name -> place name.
NAME_FIX = {
    # Tabelog: 本格さぬきうどん 穂乃香 is at Kanda Nakadori 4-157-1, Amagasaki.
    '4-chōme-157-1 Kanda Nakadōri': 'Honkaku Sanuki Udon Honoka',
    # Stars and Stripes (2026-07-23): Tacos El Trompo, al pastor truck in
    # Sagamihara; its plus code G9PH+CV is this pin.
    '321-13 Shimomizo': 'Tacos El Trompo',
}

# Spelling in his notes. name -> note.
NOTE_FIX = {
    'Nikuichi (Hakata)': 'Wagyu',
    'kakimori': 'Stationery',
}

# City by name, after the export's city.
CITY_FIX = {
    'Shimokitazawa': 'Tokyo',
}

# Towns with three or more saved places. A place the export calls "Elsewhere"
# within TOWN_MILES of a town's centre takes the town as its city.
TOWN_MILES = 3
TOWNS = {
    # name: (lat, lng), the town's station or old centre
    'Onomichi': (34.4089, 133.1950),   # JR Onomichi Station
    'Otaru': (43.1975, 140.9937),      # JR Otaru Station
    'Kurashiki': (34.5958, 133.7710),  # Bikan historical quarter
    'Naoshima': (34.4600, 133.9950),   # Miyanoura port
    'Kawagoe': (35.9251, 139.4858),    # Kawagoe Ichibangai
    'Tomonoura': (34.3835, 133.3820),  # Tomonoura harbour
}

def miles(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(h))

def fold(name):
    """Name for matching: no accents (Tōdai-ji = Todai-ji), letters and digits
    only, no trailing "temple" or "shrine". Names with no Latin letters
    (つけ麺 素家) keep their own characters."""
    s = unicodedata.normalize('NFKD', name.lower())
    s = ''.join(c for c in s if not unicodedata.combining(c))
    s = ''.join(c for c in s if c.isalnum())
    return re.sub(r'(temple|shrine)$', '', s) or s

def search(q):
    from urllib.parse import quote_plus
    return 'https://www.google.com/maps/search/?api=1&query=' + quote_plus(q)

# Favorites that are not in his saved lists. The query is the one koji's own
# stop uses (koji_stops body_md, read 2026-11-29); the point is that query's
# place in OpenStreetMap (Nominatim), or for Wang Gyoza its street address in
# GSI's address search (Nakasu 2-5-9, the address on the favorites page).
EXTRA = [
    # name, lat, lng, query, group, kind, city
    ('Omoide Yokocho', 35.69307, 139.69950, 'Omoide Yokocho Shinjuku Tokyo', 8, 'Neighborhood', 'Tokyo'),
    ('Tokyo Dome', 35.70557, 139.75197, 'Tokyo Dome', 8, 'Stadium', 'Tokyo'),
    ('Shinjuku Gyoen National Garden', 35.68507, 139.70955, 'Shinjuku Gyoen National Garden', 6, 'Park', 'Tokyo'),
    ('New York Bar', 35.68514, 139.69096, 'New York Bar Park Hyatt Tokyo', 3, 'Bar', 'Tokyo'),
    ('Todai-ji', 34.68849, 135.84043, 'Todai-ji Nara', 4, 'Temple or shrine', 'Nara'),
    ('Nara National Museum', 34.68310, 135.83831, 'Nara National Museum', 5, 'Museum', 'Nara'),
    ('Shinsekai', 34.65209, 135.50619, 'Shinsekai Osaka', 8, 'Neighborhood', 'Osaka'),
    ('Wang Gyoza (王餃子)', 33.59180, 130.40726, '王餃子 中洲 福岡', 0, 'Dumplings', 'Fukuoka'),
    ('Nagasaki Peace Park', 32.77592, 129.86342, 'Nagasaki Peace Park', 6, 'Park', 'Nagasaki'),
    ('Tsukiji Outer Market', 35.66539, 139.77047, 'Tsukiji Outer Market Tokyo', 7, 'Market', 'Tokyo'),
    # LAO LEE: its street address (Shinchi-machi 12-7) in GSI's address search.
    ('LAO LEE', 32.74094, 129.87550, 'LAO LEE Taiwan Suigyo Nagasaki Shinchi', 0, 'Dumplings', 'Nagasaki'),
    # Sanjusangendo: 三十三間堂 in OpenStreetMap.
    ('Sanjusangendo', 34.98817, 135.77178, 'Sanjusangendo Kyoto', 4, 'Temple or shrine', 'Kyoto'),
    # Hakone (2026-11-29): the OpenStreetMap point by name (Nominatim), checked
    # against Wikidata (Gora Park Q11487751, Lake Ashi Q187053, Hakone Shrine
    # Q705310) and, for Coffee Camp, its own site (Gora 1320-261, by Gora
    # Station). Lake Ashi is the lake's centre. Queries are the favorites page's.
    ('Gora Park', 35.24864, 139.04525, 'Hakone Gora Park', 6, 'Park', 'Hakone'),
    ('Coffee Camp', 35.25159, 139.04761, 'COFFEE CAMP Gora Hakone', 1, 'Coffee', 'Hakone'),
    ('Lake Ashi', 35.21448, 139.00200, 'Lake Ashi Hakone', 6, 'Lake', 'Hakone'),
    ('Hakone Shrine', 35.20397, 139.02558, 'Hakone Shrine', 4, 'Temple or shrine', 'Hakone'),
]

# Places from the itineraries of the two trips already taken (Japan 2025 and
# 2026) that were never in his saved lists (added 2026-11-29). Not favorites,
# so not starred. Points from OpenStreetMap (Nominatim) by the place's own
# name; Kushikatsu Daruma is the Shinsekai main shop's street address
# (Ebisuhigashi 2-3-9) in GSI's address search, since OSM's Shinsekai Daruma
# pins are other branches. Left out: "Peace Memorial Park - Hiroshima" is
# already saved; the 2025 "Nagomi" is unidentified.
ITINERARY = [
    # name, lat, lng, query, group, kind, city
    ('Azabudai Hills Market', 35.66200, 139.74142, 'Azabudai Hills Market Tokyo', 7, 'Market', 'Tokyo'),
    ('teamLab Borderless', 35.66200, 139.74342, 'teamLab Borderless Azabudai Hills Tokyo', 5, 'Museum', 'Tokyo'),
    ('Meiji Jingu', 35.67484, 139.69963, 'Meiji Jingu Tokyo', 4, 'Temple or shrine', 'Tokyo'),
    ('Nezu Museum', 35.66224, 139.71726, 'Nezu Museum Tokyo', 5, 'Museum', 'Tokyo'),
    ('Nijubashi Bridge', 35.68022, 139.75360, 'Nijubashi Bridge Tokyo', 6, 'Photo spot', 'Tokyo'),
    ('Tokyo Camii', 35.66817, 139.67655, 'Tokyo Camii', 4, 'Mosque', 'Tokyo'),
    ('Tokyo Metropolitan Government Building', 35.68950, 139.69171, 'Tokyo Metropolitan Government Building observation deck', 6, 'Photo spot', 'Tokyo'),
    ('Shibuya Scramble Crossing', 35.65950, 139.70050, 'Shibuya Scramble Crossing Tokyo', 6, 'Photo spot', 'Tokyo'),
    ('Koganei Park', 35.71647, 139.51961, 'Koganei Park Tokyo', 6, 'Park', 'Tokyo'),
    ('Kushikatsu Daruma Shinsekai', 34.65156, 135.50623, 'Kushikatsu Daruma Shinsekai Sohonten Osaka', 0, 'Kushikatsu', 'Osaka'),
    ('Sapporo TV Tower', 43.06111, 141.35645, 'Sapporo TV Tower', 6, 'Photo spot', 'Sapporo'),
    ('Ganso Sapporo Ramen Yokocho', 43.05463, 141.35433, 'Ganso Sapporo Ramen Yokocho', 0, 'Ramen and noodles', 'Sapporo'),
    ('Maizuru Park', 33.58584, 130.38417, 'Maizuru Park Fukuoka', 6, 'Park', 'Fukuoka'),
    ('Dutch Slope', 32.73829, 129.87316, 'Dutch Slope Nagasaki', 6, 'Photo spot', 'Nagasaki'),
    ('Shinchi Chinatown', 32.74145, 129.87533, 'Nagasaki Shinchi Chinatown', 8, 'Neighborhood', 'Nagasaki'),
    # Hasedera was a starred favorite until Kamakura became a day trip (2026-11-29).
    ('Hasedera', 35.31227, 139.53331, 'Hasedera Kamakura', 4, 'Temple or shrine', 'Kamakura'),
]

# Places from the 2027 itinerary, saved to his lists after the export
# (2026-11-29). Name, position and link are Google Maps' own (the place page's
# !3d/!4d); group and kind follow the list he saved it in. Not favorites, so
# not starred. "Elsewhere" places take a town by TOWNS like the saved rows
# (Kawazu and Setoda stay Elsewhere). ONOMICHI U2 is the complex's own name;
# Google lists it with its hotel. Seven itinerary places already in the export
# (Furuichi, Daifuku, Tatsumi, Watashiba, Shin, Jodo-ji, Chitose) are not here.
SAVED = [
    # name, lat, lng, google maps url, group, kind, city
    ('Kurashiki Bikan Historical Quarter', 34.59574, 133.77177, 'https://www.google.com/maps/place/Kurashiki+Bikan+Historical+Quarter/data=!4m2!3m1!1s0x355156479638dad5:0x11ce694116eb0dbe', 8, 'Neighborhood', 'Kurashiki'),
    ('Kurashiki Museum of Folkcraft', 34.59545, 133.77164, 'https://www.google.com/maps/place/Kurashiki+Museum+of+Folkcraft/data=!4m2!3m1!1s0x355156478ae70dbd:0x376c5b64e9e509d', 5, 'Museum', 'Kurashiki'),
    ('Kurashiki Denim Street', 34.59453, 133.7714, 'https://www.google.com/maps/place/Kurashiki+Denim+Street/data=!4m2!3m1!1s0x35515647e03c45c5:0x4f7057c6acb1c4bb', 7, 'Shop', 'Kurashiki'),
    ('Kiku Sushi', 34.59819, 133.76845, 'https://www.google.com/maps/place/Kiku+Sushi/data=!4m2!3m1!1s0x35515646f6c2efb3:0x4406190ef1fdcc3b', 0, 'Sushi', 'Kurashiki'),
    ('Sushi Zen Achiten', 34.59987, 133.76437, 'https://www.google.com/maps/place/Sushi+Zen+Achiten/data=!4m2!3m1!1s0x35515644fe0db641:0x247201185a4029cf', 0, 'Sushi', 'Kurashiki'),
    ('paSeo', 35.24952, 139.03729, 'https://www.google.com/maps/place/paSeo/data=!4m2!3m1!1s0x60199f56be97dd1d:0x53af1553eca820bf', 1, 'Coffee', 'Hakone'),
    ('Old Tokaido Road', 35.18562, 139.01658, 'https://www.google.com/maps/place/Old+Tokaido+Road/data=!4m2!3m1!1s0x60199843faf1c88d:0x4cf720d2208afad0', 6, 'Photo spot', 'Hakone'),
    ('Pola Museum of Art', 35.25671, 139.0212, 'https://www.google.com/maps/place/Pola+Museum+of+Art/data=!4m2!3m1!1s0x60199f6ab39572af:0x8e8bd159610f18df', 5, 'Museum', 'Hakone'),
    ('Itoh Dining by Nobu', 35.24952, 139.04498, 'https://www.google.com/maps/place/Itoh+Dining+by+Nobu/data=!4m2!3m1!1s0x6019a1ff2aefaa33:0xdccf6a3c0ab8fc0', 0, 'Steak', 'Hakone'),
    ('Hakone-Yumoto Shopping Street', 35.23299, 139.10368, 'https://www.google.com/maps/place/Hakone-Yumoto+Shopping+Street/data=!4m2!3m1!1s0x6019a30077471e9f:0x1b8a4bcffeccf265', 8, 'Neighborhood', 'Hakone'),
    ('Kawazu Sakura', 34.74457, 138.99581, 'https://www.google.com/maps/place/Kawazu+Sakura/data=!4m2!3m1!1s0x6019e1a942324275:0x4266f2f01147f931', 6, 'Photo spot', 'Elsewhere'),
    ('Naoshima Pavilion', 34.45583, 133.97542, 'https://www.google.com/maps/place/Naoshima+Pavilion/data=!4m2!3m1!1s0x3553efd658f449c5:0xbcc01b7e3225efc7', 6, 'Photo spot', 'Naoshima'),
    ('Pumpkin by Yayoi Kusama', 34.44637, 133.99565, 'https://www.google.com/maps/place/Pumpkin+by+Yayoi+Kusama/data=!4m2!3m1!1s0x3553ee26d7254d69:0xb1850203306156ba', 6, 'Photo spot', 'Naoshima'),
    ("Art House Project: Go'o Shrine", 34.45978, 133.99848, 'https://www.google.com/maps/place/Art+House+Project%3A+Go%27o+Shrine/data=!4m2!3m1!1s0x3553f1c3b52b60cb:0x5191e2461da32215', 4, 'Temple or shrine', 'Naoshima'),
    ('Ando Museum', 34.45937, 133.99695, 'https://www.google.com/maps/place/Ando+Museum/data=!4m2!3m1!1s0x3553f1c375e0aedb:0x9c19d54f78011ed', 5, 'Museum', 'Naoshima'),
    ('Naoshima Hall', 34.45927, 133.99588, 'https://www.google.com/maps/place/Naoshima+Hall/data=!4m2!3m1!1s0x3553f1c49ccb45a1:0x147c0363f51a4f4', 6, 'Photo spot', 'Naoshima'),
    ('Naoshima Public Bath I Love Yu', 34.45805, 133.97517, 'https://www.google.com/maps/place/Naoshima+Public+Bath+I+Love+Yu/data=!4m2!3m1!1s0x3553f029d7c86463:0x5919de1ebc52c440', 6, 'Hot spring', 'Naoshima'),
    ('Tenjin Underground Mall', 33.59138, 130.39889, 'https://www.google.com/maps/place/Tenjin+Underground+Mall/data=!4m2!3m1!1s0x3541918ea317bdf7:0xa69f5c429994a19b', 7, 'Shop', 'Fukuoka'),
    ('Tochoji Temple', 33.59495, 130.41439, 'https://www.google.com/maps/place/Tochoji+Temple/data=!4m2!3m1!1s0x354191c113af666b:0xd8f713950e323fc0', 4, 'Temple or shrine', 'Fukuoka'),
    ('Shofukuji', 33.59723, 130.41444, 'https://www.google.com/maps/place/Shofukuji/data=!4m2!3m1!1s0x354191bf8a9db48d:0x22255323d23d2788', 4, 'Temple or shrine', 'Fukuoka'),
    ('Nakasu Food Stalls Street', 33.5904, 130.4083, 'https://www.google.com/maps/place/Nakasu+Food+Stalls+Street/data=!4m2!3m1!1s0x35419195cab2bb45:0x732eaec7c0e3846c', 0, 'Street food', 'Fukuoka'),
    ('Nagasaki Road Seagull Market', 32.75315, 129.86893, 'https://www.google.com/maps/place/Nagasaki+Road+Seagull+Market/data=!4m2!3m1!1s0x351553e53be6af4d:0x2f0c27b645b7f868', 7, 'Market', 'Nagasaki'),
    ('Chanpon Soshurin', 32.75333, 129.86867, 'https://www.google.com/maps/place/Chanpon+Soshurin/data=!4m2!3m1!1s0x3515537928d58705:0xcd153bc08cdac73a', 0, 'Ramen and noodles', 'Nagasaki'),
    ('ニッキー・アースティン長崎駅前店', 32.75318, 129.86866, 'https://www.google.com/maps/place/%E3%83%8B%E3%83%83%E3%82%AD%E3%83%BC%E3%83%BB%E3%82%A2%E3%83%BC%E3%82%B9%E3%83%86%E3%82%A3%E3%83%B3%E9%95%B7%E5%B4%8E%E9%A7%85%E5%89%8D%E5%BA%97/data=!4m2!3m1!1s0x351553c25aed64d1:0x2046160a61d7f429', 0, 'Restaurant', 'Nagasaki'),
    ('Iwasaki Honpo Nagasaki-eki', 32.753, 129.86909, 'https://www.google.com/maps/place/Iwasaki+Honpo+Nagasaki-eki/data=!4m2!3m1!1s0x3515533ba7a55f2f:0x58718fe39ed5521a', 2, 'Street food', 'Nagasaki'),
    ('Dejima', 32.74353, 129.87293, 'https://www.google.com/maps/place/Dejima/data=!4m2!3m1!1s0x351553fb79c2e59b:0x247d480db86693a1', 5, 'Museum', 'Nagasaki'),
    ('Cat Alley (Neko no Hosomichi)', 34.41043, 133.19981, 'https://www.google.com/maps/place/Cat+Alley+(Neko+no+Hosomichi)/data=!4m2!3m1!1s0x355101b1605ce393:0xdcd817bb1aa7661e', 6, 'Photo spot', 'Onomichi'),
    ('Onomichi Hondori Shopping Arcade', 34.40581, 133.19568, 'https://www.google.com/maps/place/Onomichi+Hondori+Shopping+Arcade/data=!4m2!3m1!1s0x3551004af66ec253:0x9c90871f359b52ce', 7, 'Shop', 'Onomichi'),
    ('ONOMICHI U2', 34.40196, 133.18982, 'https://www.google.com/maps/place/ONOMICHI+U2+%2F+HOTEL+CYCLE/data=!4m2!3m1!1s0x3551003740335f5b:0xa02f6b632f731fa5', 7, 'Shop', 'Onomichi'),
    ('POUR specialty coffee', 34.40607, 133.19636, 'https://www.google.com/maps/place/POUR+specialty+coffee/data=!4m2!3m1!1s0x3551018568271c33:0x62657b7d0648b51d', 1, 'Coffee', 'Onomichi'),
    ('Kousanji Temple', 34.30489, 133.09034, 'https://www.google.com/maps/place/Kousanji+Temple/data=!4m2!3m1!1s0x355101ae0d19be31:0x41f980f620686c7', 4, 'Temple or shrine', 'Elsewhere'),
    ('Jōyatō Stone Lighthouse', 34.38243, 133.3808, 'https://www.google.com/maps/place/J%C5%8Dyat%C5%8D+Stone+Lighthouse/data=!4m2!3m1!1s0x35510ee945a55555:0x3bee4f61fae0af69', 6, 'Photo spot', 'Elsewhere'),
    ('Io Temple', 34.38326, 133.37684, 'https://www.google.com/maps/place/Io+Temple/data=!4m2!3m1!1s0x35510ee7eded98f1:0x110dc598e47aedf3', 4, 'Temple or shrine', 'Elsewhere'),
    ('Fukuzenji Temple Taichoroh', 34.38306, 133.38335, 'https://www.google.com/maps/place/Fukuzenji+Temple+Taichoroh/data=!4m2!3m1!1s0x35510eebc2652089:0xfd86fd570abc740e', 4, 'Temple or shrine', 'Elsewhere'),
    ('Sensui Island', 34.3844, 133.39581, 'https://www.google.com/maps/place/Sensui+Island/data=!4m2!3m1!1s0x35510e9021d2669d:0xafe954229d1049b2', 6, 'Park', 'Elsewhere'),
    ('Hanegi Park', 35.65881, 139.65483, 'https://www.google.com/maps/place/Hanegi+Park/data=!4m2!3m1!1s0x6018f37499a810ad:0x6477d02e1e07ae87', 6, 'Park', 'Tokyo'),
    ('Kayaba Coffee', 35.72116, 139.77072, 'https://www.google.com/maps/place/Kayaba+Coffee/data=!4m2!3m1!1s0x60188dd2ff27d8ad:0xb205712509505ae7', 1, 'Coffee', 'Tokyo'),
    ('Yanaka Ginza', 35.7277, 139.76572, 'https://www.google.com/maps/place/Yanaka+Ginza/data=!4m2!3m1!1s0x60188dd19c058c3d:0xef3d1026c2974760', 8, 'Neighborhood', 'Tokyo'),
]

# Places from the 2027 itinerary as rebuilt on 2026-12-13, from koji trip 16;
# Google's own names and pins, looked up 2026-12-13; not favorites, not
# starred. Same treatment as SAVED. Takayama and Kanazawa are the export's own
# cities; Hida-Furukawa and Shirakawa-go have two places each, so they stay
# Elsewhere. The Dazaifu Starbucks is Fukuoka, like the export's other Dazaifu
# places. Google calls blanket cafe "自家焙煎珈琲 blanket cafe" and the
# promenade "Higashiyama Teramachi/Higashiyama Promenade" (its links keep
# those); the shorter names fit the start-from buttons.
ITINERARY_2027 = [
    # name, lat, lng, google maps url, group, kind, city
    ('Starbucks Coffee - Dazaifu Tenmangu Shrine Omotesando', 33.51972, 130.53337, 'https://www.google.com/maps/place/Starbucks+Coffee+-+Dazaifu+Tenmangu+Shrine+Omotesando/data=!4m2!3m1!1s0x35419b989b610001:0x7659019bcd949d0f', 1, 'Coffee', 'Fukuoka'),
    ('Piano Hall Avenue', 34.59646, 133.77399, 'https://www.google.com/maps/place/Piano+Hall+Avenue/data=!4m2!3m1!1s0x35515638e1b2b79d:0x32b1223dd6d17cc1', 3, 'Bar', 'Kurashiki'),
    ('Art House Project: Minamidera', 34.45886, 133.99698, 'https://www.google.com/maps/place/Art+House+Project%3A+Minamidera/data=!4m2!3m1!1s0x3553f1c371844941:0x7dc7d4a1b83e7a28', 5, 'Museum', 'Naoshima'),
    ('Hakone Museum of Art', 35.24819, 139.04269, 'https://www.google.com/maps/place/Hakone+Museum+of+Art/data=!4m2!3m1!1s0x6019a1ffa55705cd:0x77ff84196246bbc0', 5, 'Museum', 'Hakone'),
    ('Sanmachi Suji', 36.14132, 137.25962, 'https://www.google.com/maps/place/Sanmachi+Suji/data=!4m2!3m1!1s0x6002badbb4b53173:0x7fcc7788f914b88e', 8, 'Neighborhood', 'Takayama'),
    ('Miyagawa Morning Markets', 36.1447, 137.25795, 'https://www.google.com/maps/place/Miyagawa+Morning+Markets/data=!4m2!3m1!1s0x6002bad6cfb0ec13:0x4c262f0cacf9e0d6', 7, 'Market', 'Takayama'),
    ('Takayama Jinya', 36.13963, 137.2576, 'https://www.google.com/maps/place/Takayama+Jinya/data=!4m2!3m1!1s0x6002bad95e446f8f:0x98f5f71172f591e1', 5, 'Museum', 'Takayama'),
    ('Higashiyama Promenade', 36.14496, 137.26329, 'https://www.google.com/maps/place/Higashiyama+Teramachi%2FHigashiyama+Promenade/data=!4m2!3m1!1s0x6002bbaee2fed4f7:0xfc43dd74a2776dfa', 8, 'Neighborhood', 'Takayama'),
    ('Hida no Sato Folk Village Museum', 36.13249, 137.23509, 'https://www.google.com/maps/place/Hida+no+Sato+Folk+Village+Museum/data=!4m2!3m1!1s0x6002bb39afd86499:0xd6a4b260c226fc44', 5, 'Museum', 'Takayama'),
    ('Yoshijima Traditional House', 36.14662, 137.25828, 'https://www.google.com/maps/place/Yoshijima+Traditional+House/data=!4m2!3m1!1s0x6002bad14ced1ba7:0xf20cb602d3b3ad6', 5, 'Museum', 'Takayama'),
    ('Kusakabe Traditional House', 36.14642, 137.25843, 'https://www.google.com/maps/place/Kusakabe+Traditional+House/data=!4m2!3m1!1s0x6002bad14a3db4b3:0x7d154ee5da86a53b', 5, 'Museum', 'Takayama'),
    ('Setogawa and Shirakabe Dozou Street', 36.23532, 137.18679, 'https://www.google.com/maps/place/Setogawa+and+Shirakabe+Dozou+Street/data=!4m2!3m1!1s0x6002a0e59903a287:0xa73c9f5a0f95c18a', 8, 'Neighborhood', 'Elsewhere'),
    ('Hida Furukawa Festival Exhibition Hall', 36.23697, 137.18585, 'https://www.google.com/maps/place/Hida+Furukawa+Festival+Exhibition+Hall/data=!4m2!3m1!1s0x6002a0efc38c2713:0xb610a93da2bbc063', 5, 'Museum', 'Elsewhere'),
    ('Wada House', 36.25991, 136.90763, 'https://www.google.com/maps/place/Wada+House/data=!4m2!3m1!1s0x5ff871beb3ff1b75:0x23fa20ade73085f7', 5, 'Museum', 'Elsewhere'),
    ('Shiroyama Tenshukaku Observation Deck', 36.263, 136.90856, 'https://www.google.com/maps/place/Shiroyama+Tenshukaku+Observation+Deck/data=!4m2!3m1!1s0x5ff871bff2de11e3:0xeaaf517e6d6cbcc9', 6, 'Photo spot', 'Elsewhere'),
    ('Nonstop Coffee Stand & Roastery', 36.57408, 136.66774, 'https://www.google.com/maps/place/Nonstop+Coffee+Stand+%26+Roastery/data=!4m2!3m1!1s0x5ff833163e67ccfd:0x654701c1de285520', 1, 'Coffee', 'Kanazawa'),
    ('blanket cafe', 36.56643, 136.65458, 'https://www.google.com/maps/place/%E8%87%AA%E5%AE%B6%E7%84%99%E7%85%8E%E7%8F%88%E7%90%B2+blanket+cafe/data=!4m2!3m1!1s0x5ff8337946c193b3:0x2950bbc2b8d5f685', 1, 'Coffee', 'Kanazawa'),
    ('Curio Espresso and Vintage Design Café', 36.57334, 136.65542, 'https://www.google.com/maps/place/Curio+Espresso+and+Vintage+Design+Caf%C3%A9/data=!4m2!3m1!1s0x5ff8336e3fb4d789:0xb7961921c8dc217d', 1, 'Coffee', 'Kanazawa'),
    ('angolo caffe', 36.57818, 136.65551, 'https://www.google.com/maps/place/angolo+caffe/data=!4m2!3m1!1s0x5ff833225aa64af9:0x3b1a7361ec313cae', 1, 'Coffee', 'Kanazawa'),
]

def main():
    d = json.load(open(SRC))
    dropped_hotels, dropped_notes, out = [], [], []
    for p in d:
        lists = [l for l in p['lists'] if l != 'Default list']
        if 'Hotels' in lists:
            rest = [l for l in lists if l != 'Hotels']
            if not rest:
                dropped_hotels.append(p['name']); continue
            lists = rest
        if not lists:
            lists = ['Food']
        prim = sorted(lists, key=lambda l: PRI.index(l) if l in PRI else 50)[0]
        g = G.get(prim, 0)
        lab = LABEL.get(prim, prim)
        note = (p.get('note') or '').strip()
        if re.search(r'home station|\d+/\d+', note, re.I):
            dropped_notes.append((p['name'], 'stay dates')); note = ''
        if len(note) > 90 and not p['name'].startswith('Shinjuku Station'):
            first = re.split(r'\.', note)[0].strip()
            if len(first) <= 25 and not first.isupper():
                note = first + '.'
            else:
                dropped_notes.append((p['name'], 'article text')); note = ''
        nl = p['name'].lower()
        fav = nl in EXACT or any(k in nl for k in FAVK if k not in EXACT)
        pid = re.search(r'!1s(0x[0-9a-f]+:0x[0-9a-f]+)', p['url'])
        la, lo = FIX.get(pid and pid.group(1), FIX.get(p['name'], (p['lat'], p['lng'])))
        g, lab = KIND_FIX.get(p['name'], (g, lab))
        note = NOTE_FIX.get(p['name'], note)
        city = CITY_FIX.get(p['name'], p['city'])
        if city == 'Elsewhere':
            near = [(miles((la, lo), c), t) for t, c in TOWNS.items()]
            d, t = min(near)
            if d <= TOWN_MILES:
                city = t
        out.append([NAME_FIX.get(p['name'], p['name']), round(la, 5), round(lo, 5), p['url'], g, lab, note, city, 1 if fav else 0])

    # Hand-added places that he has saved since: the saved row wins, and is
    # starred if the hand-added one was a favorite. Names compare folded.
    have = {fold(r[0]): r for r in out}
    for name, la, lo, q, g, kind, city in EXTRA:
        if fold(name) in have:
            have[fold(name)][8] = 1
            continue
        out.append([name, la, lo, search(q), g, kind, '', city, 1])
    have = {fold(r[0]) for r in out}
    for name, la, lo, q, g, kind, city in ITINERARY:
        if fold(name) in have:
            continue
        out.append([name, la, lo, search(q), g, kind, '', city, 0])
    have = {fold(r[0]) for r in out}
    ids = {m.group(1) for r in out for m in [re.search(r'!1s(0x[0-9a-f]+:0x[0-9a-f]+)', r[3])] if m}
    for name, la, lo, url, g, kind, city in SAVED + ITINERARY_2027:
        if fold(name) in have or re.search(r'!1s(0x[0-9a-f]+:0x[0-9a-f]+)', url).group(1) in ids:
            continue
        if city == 'Elsewhere':
            d, t = min((miles((la, lo), c), t) for t, c in TOWNS.items())
            if d <= TOWN_MILES:
                city = t
        out.append([name, la, lo, url, g, kind, '', city, 0])

    cities = collections.Counter(r[7] for r in out)
    cent = {}
    for c in cities:
        if c == 'Elsewhere':
            continue
        rs = [r for r in out if r[7] == c]
        cent[c] = [round(statistics.median(r[1] for r in rs), 4), round(statistics.median(r[2] for r in rs), 4)]
    data = {
        'groups': [list(g) for g in GROUPS],
        'cities': sorted(([c, v] for c, v in cent.items()), key=lambda x: -cities[x[0]]),
        'places': out,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    s = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    open(OUT, 'w').write(s + '\n')
    print('places', len(out), '| hotels dropped', len(dropped_hotels), '| notes dropped', len(dropped_notes),
          '| favorites', sum(r[8] for r in out), '| bytes', len(s.encode()))
    print('groups', dict(collections.Counter(GROUPS[r[4]][1] for r in out)))

main()
