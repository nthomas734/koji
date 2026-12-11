#!/usr/bin/env python3
"""
develop-photos.py: a DRY RUN that files exported trip photos against koji.

    python3 scripts/develop-photos.py <trip-slug> <folder> --out <dir>

It reads koji (koji_trips, koji_days, koji_stops, koma_shots) and writes only
into --out. Nothing goes to the database or to Supabase Storage.

For each .jpg in <folder> it works out:
  - the local time the frame was taken,
  - focal length, aperture, shutter, ISO, lens, orientation, pixel size,
  - the koji day (by local date) and the nearest timed stop (gap in minutes;
    over 90 minutes is "weak"; a stop with no clock time is never matched),
  - for trips with koma_shots, a PROPOSED planned frame with a confidence.
    These are guesses for a person to check, never facts.

Into --out it writes web/<id>.jpg (long edge 2000px, q82, EXIF stripped),
thumbs/<id>.jpg (long edge 600px), manifest.json and a self-contained
review.html.

Time. The a7 bodies keep a Central-time clock. DateTimeOriginal is that
clock and OffsetTimeOriginal (EXIF 36881) is its UTC offset, so
UTC = DateTimeOriginal - offset, and the local time is UTC in the trip's
zone (the day's tz when it has one). The zone comes from IANA data, so
BST/GMT and other DST changes are handled by date.

Reading koji needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_KEY (the
koma tables have no public read policy). They come from the environment, or
from --env, or from the first of .env.local / .env in this checkout or in
~/Documents/GitHub/koji. Only GET requests are made.
"""

from __future__ import annotations

import argparse
import base64
import datetime as dt
import difflib
import html
import io
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

try:
    from PIL import Image, ImageOps
except ImportError:  # pragma: no cover
    sys.exit("Pillow is required: pip3 install Pillow")

WEAK_GAP_MIN = 90
WEB_EDGE = 2000
WEB_QUALITY = 82
THUMB_EDGE = 600
THUMB_QUALITY = 78

# EXIF tags (main IFD and the Exif sub-IFD)
T_MODEL, T_ORIENT = 0x0110, 0x0112
T_EXIF_IFD = 0x8769
T_EXPOSURE, T_FNUMBER, T_ISO = 0x829A, 0x829D, 0x8827
T_DTO, T_OFFSET_ORIG, T_SUBSEC = 0x9003, 0x9011, 0x9291
T_FOCAL, T_FOCAL35, T_LENS = 0x920A, 0xA405, 0xA434


# ── koji reads ──────────────────────────────────────────────────────────────

def load_env(explicit: str | None) -> tuple[str, str]:
    url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_KEY")
    if url and key:
        return url, key
    here = Path(__file__).resolve().parent.parent
    candidates = [Path(explicit)] if explicit else [
        here / ".env.local", here / ".env",
        Path.home() / "Documents/GitHub/koji/.env.local",
        Path.home() / "Documents/GitHub/koji/.env",
    ]
    for p in candidates:
        if not p.is_file():
            continue
        vals = {}
        for line in p.read_text().splitlines():
            m = re.match(r"\s*([A-Z_]+)\s*=\s*(.*)\s*$", line)
            if m:
                vals[m.group(1)] = m.group(2).strip().strip('"').strip("'")
        url = url or vals.get("NEXT_PUBLIC_SUPABASE_URL")
        key = key or vals.get("SUPABASE_SERVICE_KEY")
        if url and key:
            return url, key
    sys.exit("No Supabase URL and service key found (see the header of this script).")


class Koji:
    def __init__(self, url: str, key: str):
        self.base = url.rstrip("/") + "/rest/v1/"
        self.headers = {"apikey": key, "Accept": "application/json"}
        if key.startswith("eyJ"):  # legacy JWT keys also want a bearer header
            self.headers["Authorization"] = f"Bearer {key}"

    def get(self, table: str, **params: str) -> list[dict]:
        q = urllib.parse.urlencode(params, safe="(),.*")
        req = urllib.request.Request(self.base + table + "?" + q, headers=self.headers, method="GET")
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)


def load_trip(koji: Koji, slug: str) -> dict:
    trips = koji.get("koji_trips", slug=f"eq.{slug}", select="id,slug,title,date_start,date_end,tz")
    if not trips:
        sys.exit(f"No koji trip with slug {slug!r}")
    trip = trips[0]
    days = koji.get("koji_days", trip_id=f"eq.{trip['id']}",
                    select="id,label,sort_order,tz,location_label", order="sort_order")
    stops = []
    if days:
        ids = ",".join(str(d["id"]) for d in days)
        stops = koji.get("koji_stops", day_id=f"in.({ids})",
                         select="id,day_id,time_label,title,tag,is_optional,sort_order",
                         order="sort_order")
    try:
        shots = koji.get("koma_shots", trip_id=f"eq.{trip['id']}",
                         select="id,day_id,stop_id,title,subtitle,at_time,lens,status,sort_order",
                         order="sort_order")
    except Exception as e:  # a key without access to koma just skips proposals
        print(f"  koma_shots not readable ({e}); no frame proposals", file=sys.stderr)
        shots = []
    trip["days"], trip["stops"], trip["shots"] = days, stops, shots
    return trip


# ── time helpers ────────────────────────────────────────────────────────────

def parse_time_label(label: str | None) -> float | None:
    """Port of parseTimeLabel in src/lib/sun.ts, limited to real clock times."""
    if not label:
        return None
    s = label.strip().lower()
    if s.startswith("noon"):
        return 12.0
    if s.startswith("midnight"):
        return 0.0
    m = re.search(r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)?", s)
    if not m:
        return None
    h, mins, ap = int(m.group(1)), int(m.group(2) or 0), m.group(3)
    if ap == "pm" and h < 12:
        h += 12
    if ap == "am" and h == 12:
        h = 0
    if not ap and h < 7:  # koji: a bare "9:30" means daytime
        h += 12
    if h > 23:
        return None
    return h + mins / 60


MONTHS = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}


def label_date(label: str, year: int) -> dt.date | None:
    m = re.search(r"\b([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2})\b", label or "")
    if not m or m.group(1).lower() not in MONTHS:
        return None
    try:
        return dt.date(year, MONTHS[m.group(1).lower()], int(m.group(2)))
    except ValueError:
        return None


def parse_offset(s: str | None) -> dt.timezone | None:
    m = re.fullmatch(r"\s*([+-])(\d{2}):?(\d{2})\s*", s or "")
    if not m:
        return None
    sign = 1 if m.group(1) == "+" else -1
    return dt.timezone(sign * dt.timedelta(hours=int(m.group(2)), minutes=int(m.group(3))))


def fmt12(t: dt.datetime | dt.time) -> str:
    h = t.hour % 12 or 12
    return f"{h}:{t.minute:02d}{'am' if t.hour < 12 else 'pm'}"


def fmt_hours(h: float) -> str:
    return fmt12(dt.time(int(h), int(round((h % 1) * 60)) % 60))


# ── EXIF ────────────────────────────────────────────────────────────────────

def num(v):
    try:
        return float(v)
    except (TypeError, ValueError, ZeroDivisionError):
        return None


def shutter_str(sec: float | None) -> str | None:
    if not sec:
        return None
    if sec >= 1:
        return f"{sec:g}s"
    return f"1/{round(1 / sec)}"


def read_exif(path: Path, fallback_offset: dt.timezone, force_offset: dt.timezone | None = None) -> dict:
    im = Image.open(path)
    ex = im.getexif()
    ifd = ex.get_ifd(T_EXIF_IFD)
    w, h = im.size
    orient = ex.get(T_ORIENT) or 1
    if orient in (5, 6, 7, 8):
        w, h = h, w
    raw = ifd.get(T_DTO)
    off_s = ifd.get(T_OFFSET_ORIG)
    off = parse_offset(off_s)
    notes = []
    if force_offset is not None:
        if off != force_offset:
            notes.append(f"camera says {off_s}; read as {force_offset} (--force-offset)")
        off = force_offset
    elif off is None:
        off = fallback_offset
        notes.append(f"no OffsetTimeOriginal; assumed {fallback_offset}")
    utc = None
    if raw:
        naive = dt.datetime.strptime(raw.strip(), "%Y:%m:%d %H:%M:%S")
        sub = str(ifd.get(T_SUBSEC) or "").strip()
        if sub.isdigit():
            naive = naive.replace(microsecond=int((sub + "000000")[:6]))
        utc = naive.replace(tzinfo=off).astimezone(dt.timezone.utc)
    else:
        notes.append("no DateTimeOriginal")
    iso = ifd.get(T_ISO)
    if isinstance(iso, tuple):
        iso = iso[0]
    return {
        "camera_clock": raw.replace(":", "-", 2) if raw else None,
        "camera_offset": off_s,
        "utc": utc,
        "camera": ex.get(T_MODEL),
        "lens": ifd.get(T_LENS),
        "focal_mm": num(ifd.get(T_FOCAL)),
        "focal_35mm": ifd.get(T_FOCAL35),
        "aperture": num(ifd.get(T_FNUMBER)),
        "shutter_s": num(ifd.get(T_EXPOSURE)),
        "iso": int(iso) if iso else None,
        "orientation": int(orient),
        "width": w,
        "height": h,
        "notes": notes,
    }


# ── images ──────────────────────────────────────────────────────────────────

def write_copy(src: Path, dest: Path, edge: int, quality: int) -> tuple[int, int]:
    im = ImageOps.exif_transpose(Image.open(src))
    icc = im.info.get("icc_profile")
    im = im.convert("RGB")
    im.thumbnail((edge, edge), Image.LANCZOS)  # never upscales
    dest.parent.mkdir(parents=True, exist_ok=True)
    kw = {"quality": quality, "optimize": True, "progressive": True}
    if icc:
        kw["icc_profile"] = icc  # colour profile kept; no EXIF is written
    im.save(dest, "JPEG", **kw)
    return im.size


# ── matching ────────────────────────────────────────────────────────────────

STOPWORDS = {"the", "a", "an", "of", "on", "in", "at", "to", "and", "from", "with",
             "off", "one", "its", "his", "her", "by", "into", "under", "over", "for"}


def tokens(s: str) -> set[str]:
    s = s.lower().replace("'", "").replace("’", "")
    out = set()
    for w in re.findall(r"[a-z0-9]+", s):
        if w in STOPWORDS or len(w) < 2:
            continue
        if len(w) > 4 and w.endswith("s"):
            w = w[:-1]
        out.add(w)
    return out


def title_similarity(a: str, b: str) -> float:
    """Shared words over the geometric mean of both titles' word counts, so
    one shared word between short titles stays low. Words match fuzzily
    ("Pauls" meets "Paul's"). Unrelated titles score 0, not the 0.2 a
    whole-string ratio gives."""
    ta, tb = tokens(a), tokens(b)
    if not ta or not tb:
        return 0.0
    small, big = (ta, tb) if len(ta) <= len(tb) else (tb, ta)
    hits = sum(1 for w in small
               if any(w == v or difflib.SequenceMatcher(None, w, v).ratio() >= 0.8 for v in big))
    return round(hits / (len(ta) * len(tb)) ** 0.5, 3)


def lens_fits(focal: float | None, lens: str | None) -> bool | None:
    if focal is None or not lens:
        return None
    for part in re.split(r"[+/,]", lens):
        nums = [float(n) for n in re.findall(r"\d+(?:\.\d+)?", part)]
        if len(nums) >= 2 and nums[0] - 1 <= focal <= nums[1] + 1:
            return True
        if len(nums) == 1 and abs(nums[0] - focal) <= 1:
            return True
    return False


def parse_file_title(stem: str) -> tuple[int | None, str | None, str]:
    """'17 St Pauls from bridge - DSC08245' -> (17, 'St Pauls from bridge', 'DSC08245')."""
    m = re.fullmatch(r"\s*(\d+)\s+(.*?)\s+-\s+(\S+)\s*", stem)
    if m:
        return int(m.group(1)), m.group(2), m.group(3)
    return None, None, stem


def develop(trip: dict, folder: Path, out: Path, fallback_offset: dt.timezone,
            force_offset: dt.timezone | None = None) -> dict:
    trip_tz = trip.get("tz") or "UTC"
    start = dt.date.fromisoformat(trip["date_start"]) if trip.get("date_start") else None
    days = trip["days"]
    by_date: dict[dt.date, dict] = {}
    for i, d in enumerate(days):
        d["date"] = start + dt.timedelta(days=i) if start else None  # dateForDay in TripView
        ld = label_date(d["label"], d["date"].year if d["date"] else dt.date.today().year)
        d["label_date_disagrees"] = bool(ld and d["date"] and ld != d["date"])
        if d["date"]:
            by_date[d["date"]] = d
    stops_by_day: dict[int, list[dict]] = {}
    stops_by_id = {}
    for s in trip["stops"]:
        s["hours"] = parse_time_label(s.get("time_label"))
        stops_by_day.setdefault(s["day_id"], []).append(s)
        stops_by_id[s["id"]] = s
    days_by_id = {d["id"]: d for d in days}
    for k in trip["shots"]:
        day = days_by_id.get(k.get("day_id"))
        k["date"] = day["date"] if day else None
        # A shot's stop can have moved to another day since the shot was
        # written. Count both dates as "its day" and say so.
        stop = stops_by_id.get(k.get("stop_id"))
        stop_day = days_by_id.get(stop["day_id"]) if stop else None
        k["dates"] = {x for x in (k["date"], stop_day["date"] if stop_day else None) if x}
        k["day_disagrees"] = bool(stop_day and day and stop_day["id"] != day["id"])
        h = parse_time_label(k.get("at_time"))
        if h is None and k.get("stop_id") in stops_by_id:
            h = stops_by_id[k["stop_id"]]["hours"]
        k["hours"] = h

    files = sorted(p for p in folder.iterdir()
                   if p.is_file() and p.suffix.lower() in (".jpg", ".jpeg") and not p.name.startswith("."))
    rows = []
    for p in files:
        ex = read_exif(p, fallback_offset, force_offset)
        pick_no, file_title, frame_id = parse_file_title(p.stem)
        row = {"id": frame_id, "source": str(p), "pick_no": pick_no, "file_title": file_title}
        local = None
        day = None
        if ex["utc"]:
            local = ex["utc"].astimezone(ZoneInfo(trip_tz))
            day = by_date.get(local.date())
            if day and day.get("tz") and day["tz"] != trip_tz:
                alt = ex["utc"].astimezone(ZoneInfo(day["tz"]))
                if alt.date() == local.date():  # keep the same day, use its clock
                    local = alt
        row["taken_local"] = local.isoformat() if local else None
        row["taken_local_display"] = (
            f"{local.strftime('%a %b')} {local.day}, {fmt12(local)} {local.tzname()}" if local else None)
        row["taken_utc"] = ex["utc"].isoformat() if ex["utc"] else None
        row["exif"] = {k: ex[k] for k in ("camera_clock", "camera_offset", "camera", "lens", "focal_mm",
                                         "focal_35mm", "aperture", "shutter_s", "iso", "orientation",
                                         "width", "height")}
        row["exif"]["shutter"] = shutter_str(ex["shutter_s"])
        flags = list(ex["notes"])
        if local and local.hour < 4:
            flags.append("after midnight: may belong to the evening before")

        # day + stop
        stop_match = {"status": "unmatched", "reason": None}
        if not local:
            stop_match["reason"] = "no capture time"
        elif not day:
            stop_match["reason"] = "outside the trip's days"
        else:
            row["day"] = {"id": day["id"], "sort_order": day["sort_order"], "date": day["date"].isoformat(),
                          "label": day["label"]}
            if day["label_date_disagrees"]:
                flags.append("day label's date differs from the date koji derives")
            mins = local.hour + local.minute / 60
            timed = [s for s in stops_by_day.get(day["id"], []) if s["hours"] is not None]
            if not timed:
                stop_match["reason"] = "no stop on this day has a clock time"
            else:
                # nearest by |gap|; on a tie prefer the stop already under way
                best = min(timed, key=lambda s: (abs(mins - s["hours"]), s["hours"] > mins))
                gap = round((mins - best["hours"]) * 60)
                before = [s for s in timed if s["hours"] <= mins]
                under_way = max(before, key=lambda s: s["hours"]) if before else None
                stop_match = {
                    "status": "strong" if abs(gap) <= WEAK_GAP_MIN else "weak",
                    "stop_id": best["id"], "title": best["title"], "time_label": best["time_label"],
                    "is_optional": best.get("is_optional"),
                    "gap_min": gap,
                    "under_way": ({"stop_id": under_way["id"], "title": under_way["title"],
                                   "time_label": under_way["time_label"]}
                                  if under_way and under_way["id"] != best["id"] else None),
                }
        row["stop_match"] = stop_match

        # koma proposal
        row["koma"] = propose_koma(trip["shots"], local, file_title, ex["focal_mm"],
                                   stop_match.get("stop_id")) if trip["shots"] else None
        row["flags"] = flags
        row["_src"] = p
        rows.append(row)

    rows.sort(key=lambda r: (r["taken_utc"] or "9999", r["id"]))
    # Two exports of one frame (a 4x5 crop beside the full frame) share a
    # capture time to the second. Say so; both stay in the manifest.
    by_time: dict[str, list[str]] = {}
    for r in rows:
        if r["taken_utc"]:
            by_time.setdefault(r["taken_utc"], []).append(r["id"])
    for r in rows:
        twins = [i for i in by_time.get(r["taken_utc"], []) if i != r["id"]]
        if twins:
            r["flags"].append(f"same capture second as {', '.join(twins)}: likely a second export (crop) of one frame")
    (out / "web").mkdir(parents=True, exist_ok=True)
    (out / "thumbs").mkdir(parents=True, exist_ok=True)
    for i, r in enumerate(rows):
        r["sort_order"] = (i + 1) * 10
        src = r.pop("_src")
        ww, wh = write_copy(src, out / "web" / f"{r['id']}.jpg", WEB_EDGE, WEB_QUALITY)
        tw, th = write_copy(src, out / "thumbs" / f"{r['id']}.jpg", THUMB_EDGE, THUMB_QUALITY)
        r["web"] = {"path": f"web/{r['id']}.jpg", "width": ww, "height": wh,
                    "bytes": (out / "web" / f"{r['id']}.jpg").stat().st_size}
        r["thumb"] = {"path": f"thumbs/{r['id']}.jpg", "width": tw, "height": th}
        if max(r["exif"]["width"], r["exif"]["height"]) < WEB_EDGE:
            r["flags"].append(f"export is only {max(r['exif']['width'], r['exif']['height'])}px on the long edge")
        r["storage_path_draft"] = f"koji-photos/trips/{trip['slug']}/{r['id']}.jpg"

    summary = summarize(rows, trip)
    return {"trip": {k: trip.get(k) for k in ("id", "slug", "title", "date_start", "date_end", "tz")},
            "generated": dt.datetime.now().astimezone().isoformat(timespec="seconds"),
            "dry_run": True, "summary": summary, "frames": rows}


def propose_koma(shots, local, file_title, focal, stop_id):
    if not local:
        return None
    mins = local.hour + local.minute / 60
    cands = []
    for k in shots:
        same_day = local.date() in k["dates"]
        tsim = title_similarity(file_title, k["title"]) if file_title else None
        time_score = 0.0
        gap = None
        if same_day and k["hours"] is not None:
            gap = round((mins - k["hours"]) * 60)
            time_score = max(0.0, 1 - abs(gap) / 180)
        lf = lens_fits(focal, k.get("lens"))
        lens_score = 1.0 if lf else 0.0
        stop_score = 1.0 if (stop_id and k.get("stop_id") == stop_id) else 0.0
        if tsim is not None:
            score = 0.5 * tsim + 0.15 * same_day + 0.15 * time_score + 0.1 * lens_score + 0.1 * stop_score
        else:
            score = 0.3 * same_day + 0.35 * time_score + 0.2 * lens_score + 0.15 * stop_score
        if not same_day and (tsim or 0) < 0.5:
            continue  # another day needs a strong title to be worth showing
        cands.append({"shot_id": k["id"], "title": k["title"], "lens": k.get("lens"),
                      "at": fmt_hours(k["hours"]) if k["hours"] is not None else None,
                      "date": k["date"].isoformat() if k["date"] else None,
                      "same_day": same_day, "gap_min": gap, "title_sim": tsim,
                      "lens_fits": lf, "same_stop": bool(stop_score),
                      "shot_day_disagrees_with_stop": k["day_disagrees"], "score": round(score, 3)})
    cands.sort(key=lambda c: -c["score"])
    if not cands or cands[0]["score"] < 0.3:
        return {"confidence": "none", "proposal": None, "others": cands[:2]}
    top = cands[0]
    margin = top["score"] - (cands[1]["score"] if len(cands) > 1 else 0)
    titled = top["title_sim"] is not None
    near = top["same_stop"] or (top["gap_min"] is not None and abs(top["gap_min"]) <= 120)
    if titled and top["title_sim"] >= 0.5 and top["same_day"] and near and margin >= 0.1:
        conf = "likely"
    elif top["score"] >= 0.45 and margin >= 0.05 and (not titled or top["title_sim"] >= 0.25):
        conf = "possible"  # time and lens alone never make more than "possible"
    else:
        conf = "guess"
    return {"confidence": conf, "proposal": top, "margin": round(margin, 3), "others": cands[1:3]}


def summarize(rows, trip):
    s = {"frames": len(rows), "strong": 0, "weak": 0, "unmatched": 0,
         "unmatched_reasons": {}, "koma": None, "first": None, "last": None}
    for r in rows:
        st = r["stop_match"]["status"]
        s[st] += 1
        if st == "unmatched":
            reason = r["stop_match"]["reason"]
            s["unmatched_reasons"][reason] = s["unmatched_reasons"].get(reason, 0) + 1
    timed = [r for r in rows if r["taken_local"]]
    if timed:
        s["first"], s["last"] = timed[0]["taken_local_display"], timed[-1]["taken_local_display"]
    if trip["shots"]:
        c = {"likely": 0, "possible": 0, "guess": 0, "none": 0}
        for r in rows:
            c[(r["koma"] or {}).get("confidence", "none")] += 1
        s["koma"] = c
    s["days_with_frames"] = len({r["day"]["id"] for r in rows if r.get("day")})
    return s


# ── review page ─────────────────────────────────────────────────────────────

CSS = """
:root{--bg:#F5F0E8;--surface:#FFFDF8;--ink:#1F1B16;--ink2:#5A5247;--line:#E2D9CB;
--strong:#2F6B3A;--weak:#9A5B00;--none:#8A2F2F;--copper:#B83C01;--chip:#EFE8DC}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#17140F;--surface:#221E18;
--ink:#F2ECE2;--ink2:#B8AE9F;--line:#3A342B;--strong:#7CC48A;--weak:#E0A64A;--none:#E08A8A;
--copper:#F08A4B;--chip:#2D2820}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
main{max-width:1100px;margin:0 auto;padding:24px 16px 64px}
h1{font:600 28px/1.2 Georgia,serif;margin:0 0 4px}
.sub{color:var(--ink2);margin:0 0 16px}
.counts{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}
.counts span{background:var(--chip);border-radius:999px;padding:4px 12px;font-size:14px}
.filters{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 20px}
.filters button{font:inherit;font-size:14px;border:1px solid var(--line);background:var(--surface);color:var(--ink);
border-radius:999px;padding:5px 12px;cursor:pointer}
.filters button[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
h2{font:600 19px/1.3 Georgia,serif;margin:28px 0 10px;padding-top:12px;border-top:1px solid var(--line)}
.frame{display:grid;grid-template-columns:200px 1fr;gap:16px;background:var(--surface);border:1px solid var(--line);
border-radius:12px;padding:12px;margin:0 0 10px}
.frame img{width:200px;height:200px;object-fit:contain;background:var(--chip);border-radius:8px;display:block}
.meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px 18px;align-content:start}
.k{color:var(--ink2);font-size:13px}
.v{font-size:15px}
.mono{font-family:ui-monospace,Menlo,monospace;font-size:13px}
.badge{display:inline-block;border-radius:6px;padding:1px 8px;font-size:13px;font-weight:600;color:#fff}
.b-strong{background:var(--strong)}.b-weak{background:var(--weak)}.b-unmatched{background:var(--none)}
.b-likely{background:var(--copper)}.b-possible{background:var(--weak)}.b-guess,.b-none{background:var(--ink2)}
.flag{color:var(--weak);font-size:13px}
.alt{color:var(--ink2);font-size:13px}
@media (max-width:560px){.frame{grid-template-columns:1fr}.frame img{width:100%;height:auto;max-height:420px}}
"""

JS = """
const btns=[...document.querySelectorAll('.filters button')];
btns.forEach(b=>b.addEventListener('click',()=>{btns.forEach(x=>x.setAttribute('aria-pressed',x===b));
const f=b.dataset.f;document.querySelectorAll('.frame').forEach(el=>{
el.hidden=!(f==='all'||el.dataset.stop===f||el.dataset.koma===f||(f==='flagged'&&el.dataset.flagged==='1'))});
document.querySelectorAll('h2').forEach(h=>{let n=h.nextElementSibling,any=false;
while(n&&n.tagName!=='H2'){if(n.classList.contains('frame')&&!n.hidden)any=true;n=n.nextElementSibling}h.hidden=!any})}));
"""


def e(s) -> str:
    return html.escape(str(s)) if s is not None else ""


def gap_text(g: int | None) -> str:
    if g is None:
        return ""
    if g == 0:
        return "right at the stop's time"
    h, m = divmod(abs(g), 60)
    span = f"{h}h {m}m" if h else f"{m} min"
    return f"{span} {'after' if g > 0 else 'before'} the stop's time"


def review_html(man: dict, out: Path) -> str:
    t, s = man["trip"], man["summary"]
    parts = [f"<!doctype html><html lang=en><head><meta charset=utf-8>"
             f"<meta name=viewport content='width=device-width,initial-scale=1'>"
             f"<title>{e(t['slug'])} photo review</title><style>{CSS}</style></head><body><main>",
             f"<h1>{e(t['title'])}: photo filing review</h1>",
             f"<p class=sub>{e(t['slug'])}, {e(t['date_start'])} to {e(t['date_end'])}, {e(t['tz'])}. "
             f"Dry run: nothing here is in koji. Every match below is a proposal to check by eye.</p>",
             "<div class=counts>",
             f"<span>{s['frames']} frames</span><span>{s['strong']} strong stop matches</span>"
             f"<span>{s['weak']} weak (over {WEAK_GAP_MIN} min)</span><span>{s['unmatched']} unmatched</span>"]
    if s["koma"]:
        parts.append("".join(f"<span>koma {k}: {v}</span>" for k, v in s["koma"].items()))
    parts.append("</div><div class=filters>")
    filt = [("all", "All"), ("strong", "Strong"), ("weak", "Weak"), ("unmatched", "Unmatched"), ("flagged", "Flagged")]
    if s["koma"]:
        filt += [("likely", "koma likely"), ("possible", "koma possible"), ("guess", "koma guess")]
    parts += [f"<button data-f={k} aria-pressed={'true' if k == 'all' else 'false'}>{v}</button>" for k, v in filt]
    parts.append("</div>")

    current = object()
    for r in man["frames"]:
        dkey = (r.get("day") or {}).get("id")
        if dkey != current:
            current = dkey
            parts.append(f"<h2>{e(r['day']['label']) if r.get('day') else 'Outside the trip days'}</h2>")
        thumb = base64.b64encode((out / r["thumb"]["path"]).read_bytes()).decode()
        x, sm, km = r["exif"], r["stop_match"], r.get("koma") or {}
        lens = " · ".join(v for v in [
            f"{x['focal_mm']:g}mm" if x["focal_mm"] else None,
            f"f/{x['aperture']:g}" if x["aperture"] else None,
            x["shutter"], f"ISO {x['iso']}" if x["iso"] else None] if v)
        if sm["status"] == "unmatched":
            stop_html = f"<span class='badge b-unmatched'>unmatched</span> <span class=alt>{e(sm['reason'])}</span>"
        else:
            stop_html = (f"<span class='badge b-{sm['status']}'>{sm['status']}</span> {e(sm['title'])}"
                         f"<div class=alt>{e(sm['time_label'])}, {gap_text(sm['gap_min'])}</div>")
            if sm.get("under_way"):
                u = sm["under_way"]
                stop_html += f"<div class=alt>Under way at the time: {e(u['title'])} ({e(u['time_label'])})</div>"
        koma_html = ""
        if r.get("koma") is not None:
            p = km.get("proposal")
            if p:
                why = ", ".join(v for v in [
                    f"title {p['title_sim']:.2f}" if p["title_sim"] is not None else "no file title",
                    "same day" if p["same_day"] else f"planned for {p['date']}",
                    f"{p['gap_min']:+d} min from {p['at']}" if p["gap_min"] is not None else None,
                    "lens fits" if p["lens_fits"] else ("lens differs" if p["lens_fits"] is False else None),
                    "same stop" if p["same_stop"] else None,
                    "the shot's day and its stop's day disagree in koma" if p["shot_day_disagrees_with_stop"] else None]
                    if v)
                koma_html = (f"<span class='badge b-{km['confidence']}'>{km['confidence']}</span> "
                             f"#{p['shot_id']} {e(p['title'])}<div class=alt>{e(why)}; score {p['score']:.2f}</div>")
            else:
                koma_html = "<span class='badge b-none'>none</span> <span class=alt>no planned frame scores high enough</span>"
            for o in km.get("others") or []:
                koma_html += f"<div class=alt>or #{o['shot_id']} {e(o['title'])} ({o['score']:.2f})</div>"
        flags = "".join(f"<div class=flag>{e(f)}</div>" for f in r["flags"])
        title = f"{r['pick_no']}. {e(r['file_title'])}" if r.get("file_title") else e(r["id"])
        parts.append(
            f"<section class=frame data-stop={sm['status']} data-koma={e(km.get('confidence', ''))} "
            f"data-flagged={'1' if r['flags'] else '0'}>"
            f"<img loading=lazy src='data:image/jpeg;base64,{thumb}' alt='{e(r['file_title'] or r['id'])}'>"
            f"<div class=meta>"
            f"<div><div class=k>Frame</div><div class=v>{title}</div><div class='alt mono'>{e(r['id'])} · order {r['sort_order']}</div></div>"
            f"<div><div class=k>Taken (local)</div><div class=v>{e(r['taken_local_display'])}</div>"
            f"<div class='alt mono'>camera {e(x['camera_clock'])} {e(x['camera_offset'])}</div></div>"
            f"<div><div class=k>Lens</div><div class=v>{e(lens)}</div><div class=alt>{e(x['lens'])}, "
            f"{x['width']}x{x['height']}</div></div>"
            f"<div><div class=k>Stop</div><div class=v>{stop_html}</div></div>"
            + (f"<div><div class=k>koma frame</div><div class=v>{koma_html}</div></div>" if koma_html else "")
            + (f"<div>{flags}</div>" if flags else "")
            + "</div></section>")
    parts.append(f"<script>{JS}</script></main></body></html>")
    return "".join(parts)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("slug")
    ap.add_argument("folder", type=Path)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--env", help="path to a .env with NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_KEY")
    ap.add_argument("--camera-offset", default="-06:00",
                    help="offset to assume when a file has no OffsetTimeOriginal (default -06:00)")
    ap.add_argument("--force-offset",
                    help="read every file's clock with this offset instead of its own tag, for a camera whose "
                         "offset tag is known to be wrong (e.g. -06:00)")
    a = ap.parse_args()
    folder = a.folder.expanduser()
    if not folder.is_dir():
        sys.exit(f"Not a folder: {folder}")
    out = a.out.expanduser()
    out.mkdir(parents=True, exist_ok=True)
    trip = load_trip(Koji(*load_env(a.env)), a.slug)
    if a.force_offset and not parse_offset(a.force_offset):
        sys.exit(f"Bad --force-offset {a.force_offset!r}; use the form -06:00")
    man = develop(trip, folder, out, parse_offset(a.camera_offset) or dt.timezone(dt.timedelta(hours=-6)),
                  parse_offset(a.force_offset) if a.force_offset else None)
    (out / "manifest.json").write_text(json.dumps(man, indent=2, default=str))
    (out / "review.html").write_text(review_html(man, out))
    s = man["summary"]
    print(f"{a.slug}: {s['frames']} frames, {s['strong']} strong, {s['weak']} weak, "
          f"{s['unmatched']} unmatched {s['unmatched_reasons'] or ''}"
          + (f", koma {s['koma']}" if s["koma"] else ""))
    print(f"  {out / 'review.html'}")


if __name__ == "__main__":
    main()
