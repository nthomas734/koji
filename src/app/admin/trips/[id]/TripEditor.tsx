'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import type { Trip, Day, Stop, Logistics, Stay } from '@/lib/supabase';
import StaysEditor from './StaysEditor';

const TAG_COLOR_OPTIONS = [
  'green','navy','amber','pink','sky','emerald','gray','brass',
];

const THEME_OPTIONS = [
  // Original dark family
  'forest','navy','plum','earth','sand',
  // Dark expanded
  'ocean','rust','slate',
  // Dark — locations
  'oxblood','fog','pewter','pacific',
  // Saturated & bright
  'shrine','persimmon','marigold','honey','lagoon','cobalt',
  // Light parchment
  'linen','stone','lacquer',
];

const THEME_COLORS: Record<string, { bg: string; fg: string }> = {
  forest:   { bg: '#1C3828', fg: '#C8EBD4' },
  navy:     { bg: '#1C2A3A', fg: '#C8D8EB' },
  plum:     { bg: '#2A1C38', fg: '#DCC8EB' },
  earth:    { bg: '#3A2A1C', fg: '#EBD8C8' },
  sand:     { bg: '#3A361C', fg: '#EBEAC8' },
  ocean:    { bg: '#1C3838', fg: '#C8EBEB' },
  rust:     { bg: '#381C1C', fg: '#EBC8C8' },
  slate:    { bg: '#1C1C1C', fg: '#D8D8D8' },
  oxblood:  { bg: '#3A1A14', fg: '#F0CDC0' },
  fog:      { bg: '#2B2D2E', fg: '#D6DCDE' },
  pewter:   { bg: '#8A8278', fg: '#2A2418' },
  pacific:  { bg: '#1A3038', fg: '#BCDEE8' },
  shrine:   { bg: '#BC2C2C', fg: '#FCE1CE' },
  marigold: { bg: '#E89B2A', fg: '#4A2C03' },
  lagoon:   { bg: '#2F8A8A', fg: '#DFF4F1' },
  cobalt:   { bg: '#4A6FA5', fg: '#E8EEF8' },
  linen:    { bg: '#F5EDDC', fg: '#3A2A0A' },
  stone:    { bg: '#E8E3D8', fg: '#2A2418' },
  lacquer:  { bg: '#9E1B1B', fg: '#F2CF7E' },
  persimmon: { bg: '#B0501A', fg: '#FFF3E8' },
  honey:    { bg: '#9E6C10', fg: '#FFF8E6' },
};

type CompanionMode = 'solo' | 'companion' | 'group';

// Parse stored "with X", "with X & Y", or a split trip ("Dez then Solo",
// "with Dez, then solo") into mode + names. The trailing "then solo" is kept
// as a flag so the picker doesn't read it as a second person.
function parseCompanion(subtitle: string | null | undefined): { mode: CompanionMode; names: string[]; thenSolo: boolean } {
  let s = (subtitle ?? '').trim();
  const split = s.match(/^(.*?)[,\s]+then\s+solo$/i);
  const thenSolo = !!split;
  if (split) s = split[1].trim();
  if (!s || s.toLowerCase() === 'solo') return { mode: 'solo', names: [], thenSolo: false };
  const body = s.match(/^with\s+(.+)$/i)?.[1] ?? s;
  const names = body.split(/\s*&\s*|\s*,\s*|\s+and\s+/).map(n => n.trim()).filter(Boolean);
  return {
    mode: names.length >= 2 ? 'group' : 'companion',
    names,
    thenSolo,
  };
}

// Build the subtitle from mode + names
function formatCompanion(mode: CompanionMode, names: string[], thenSolo = false): string {
  if (mode === 'solo') return 'Solo';
  const base = formatWith(mode, names);
  return base && thenSolo ? `${base}, then solo` : base;
}

function formatWith(mode: CompanionMode, names: string[]): string {
  const clean = names.map(n => n.trim()).filter(Boolean);
  if (clean.length === 0) return '';
  if (mode === 'companion') return `with ${clean[0]}`;
  if (clean.length === 1) return `with ${clean[0]}`;
  if (clean.length === 2) return `with ${clean[0]} & ${clean[1]}`;
  const lead = clean.slice(0, -1).join(', ');
  const last = clean[clean.length - 1];
  return `with ${lead} & ${last}`;
}

// ── SMALL HELPERS ──────────────────────────────────────────────────────────

function inputStyle(extra?: React.CSSProperties): React.CSSProperties {
  return {
    width: '100%',
    padding: '8px 10px',
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 6,
    fontSize: 13,
    color: 'var(--ink)',
    ...extra,
  };
}

function labelStyle(): React.CSSProperties {
  return {
    fontFamily: 'var(--font-mono)',
    fontSize: 9,
    letterSpacing: '0.15em',
    textTransform: 'uppercase' as const,
    color: 'var(--ink-4)',
    display: 'block',
    marginBottom: 4,
  };
}

function Field({
  label, value, onChange, type = 'text', rows,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  rows?: number;
}) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={labelStyle()}>{label}</label>
      {rows ? (
        <textarea
          value={value}
          onChange={e => onChange(e.target.value)}
          rows={rows}
          style={{ ...inputStyle(), resize: 'vertical' }}
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={e => onChange(e.target.value)}
          style={inputStyle()}
        />
      )}
    </div>
  );
}

// ── LOCATION AUTOCOMPLETE ───────────────────────────────────────────────────
// Hits Open-Meteo's geocoding API on every keystroke (debounced).
// When a result is picked, it sets location + lat + lng all at once.
// Typing manually clears lat/lng — forces the user to pick from the dropdown.
type GeoResult = {
  name:        string;
  admin1?:     string;
  country?:    string;
  latitude:    number;
  longitude:   number;
};

function LocationAutocomplete({
  value,
  onPick,
  onTextChange,
}: {
  value: string;
  onPick: (place: { label: string; lat: number; lng: number }) => void;
  onTextChange: (text: string) => void;
}) {
  const [query, setQuery] = useState(value);
  const [results, setResults] = useState<GeoResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Keep local query in sync if parent value changes externally
  useEffect(() => {
    setQuery(value);
  }, [value]);

  // Debounced search
  useEffect(() => {
    if (!focused) return;
    if (!query || query.trim().length < 2) {
      setResults([]);
      setOpen(false);
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
        url.searchParams.set('name', query);
        url.searchParams.set('count', '5');
        url.searchParams.set('language', 'en');
        url.searchParams.set('format', 'json');
        const res = await fetch(url.toString());
        const json = await res.json();
        setResults(json.results ?? []);
        setOpen(true);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, focused]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  function formatResult(r: GeoResult): string {
    const parts = [r.name, r.admin1, r.country].filter(Boolean);
    return parts.join(', ');
  }

  function pick(r: GeoResult) {
    const label = formatResult(r);
    setQuery(label);
    setOpen(false);
    setResults([]);
    onPick({ label, lat: r.latitude, lng: r.longitude });
  }

  return (
    <div ref={wrapperRef} style={{ marginBottom: 12, position: 'relative' }}>
      <label style={labelStyle()}>Location (for weather)</label>
      <input
        type="text"
        value={query}
        autoComplete="off"
        spellCheck={false}
        onFocus={() => {
          setFocused(true);
          if (results.length > 0) setOpen(true);
        }}
        onChange={e => {
          const v = e.target.value;
          setQuery(v);
          // Any manual edit clears the saved coords — user must re-pick
          onTextChange(v);
        }}
        style={inputStyle()}
        placeholder="Start typing a city…"
      />
      {loading && (
        <div style={{
          position: 'absolute',
          right: 10,
          top: 32,
          fontSize: 10,
          color: 'var(--ink-4)',
          fontFamily: 'var(--font-mono)',
          letterSpacing: '0.1em',
        }}>
          …
        </div>
      )}
      {open && results.length > 0 && (
        <div style={{
          position: 'absolute',
          top: '100%',
          left: 0,
          right: 0,
          background: 'var(--surface)',
          border: '1px solid var(--border-mid)',
          borderRadius: 4,
          marginTop: 2,
          maxHeight: 240,
          overflowY: 'auto',
          zIndex: 100,
          boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
        }}>
          {results.map((r, i) => (
            <button
              key={`${r.latitude}-${r.longitude}-${i}`}
              type="button"
              onClick={() => pick(r)}
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                padding: '10px 12px',
                fontSize: 13,
                color: 'var(--ink-2)',
                background: 'transparent',
                border: 'none',
                borderBottom: i < results.length - 1 ? '1px solid var(--bg-subtle)' : 'none',
                cursor: 'pointer',
              }}
            >
              {formatResult(r)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Select({
  label, value, onChange, options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <div style={{ marginBottom: 12 }}>
      <label style={labelStyle()}>{label}</label>
      <select value={value} onChange={e => onChange(e.target.value)} style={inputStyle()}>
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

// ── STOP EDITOR ────────────────────────────────────────────────────────────

function StopEditor({
  stop,
  onSave,
  onDelete,
}: {
  stop: Stop;
  onSave: (updated: Partial<Stop>) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [open, setOpen]     = useState(false);
  const [saving, setSaving] = useState(false);
  const [data, setData]     = useState({
    time_label: stop.time_label ?? '',
    tag:        stop.tag,
    tag_color:  stop.tag_color,
    title:      stop.title,
    body_md:    stop.body_md,
    duration_label: stop.duration_label ?? '',
    fit_label:  stop.fit_label ?? '',
    is_optional: !!stop.is_optional,
  });

  const set = (k: string, v: string | boolean) => setData(d => ({ ...d, [k]: v }));

  async function save() {
    setSaving(true);
    await onSave({
      ...data,
      duration_label: data.duration_label.trim() || null,
      fit_label: data.fit_label.trim() || null,
      // A stop that stops being optional is simply in the plan.
      ...(data.is_optional ? {} : { added: false }),
    });
    setSaving(false);
    setOpen(false);
  }

  return (
    <div style={{
      border: '1px solid var(--border)',
      borderRadius: 8,
      marginBottom: 6,
      overflow: 'hidden',
    }}>
      <div
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '10px 12px',
          cursor: 'pointer',
          background: open ? 'var(--surface-mid)' : 'var(--surface)',
        }}
      >
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 10,
          color: 'var(--ink-4)',
          minWidth: 32,
        }}>
          {data.time_label || '—'}
        </span>
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 9,
          background: 'var(--bg-subtle)',
          padding: '1px 6px',
          borderRadius: 3,
          color: 'var(--ink-3)',
          textTransform: 'uppercase',
        }}>
          {data.tag}
        </span>
        <span style={{ fontSize: 13, fontWeight: 500, flex: 1, color: 'var(--ink)', fontStyle: data.is_optional ? 'italic' : 'normal' }}>
          {data.title}{data.is_optional ? ' · maybe' : ''}
        </span>
        <span style={{ fontSize: 12, color: 'var(--ink-4)' }}>{open ? '▲' : '▼'}</span>
      </div>

      {open && (
        <div style={{ padding: '14px 12px', borderTop: '1px solid var(--border)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Field label="Time" value={data.time_label} onChange={v => set('time_label', v)} />
            <Select label="Tag color" value={data.tag_color} onChange={v => set('tag_color', v)} options={TAG_COLOR_OPTIONS} />
          </div>
          <Field label="Tag" value={data.tag} onChange={v => set('tag', v)} />
          <Field label="Title" value={data.title} onChange={v => set('title', v)} />
          <Field label="Body (Markdown)" value={data.body_md} onChange={v => set('body_md', v)} rows={4} />
          <Field label="Travel time (e.g. 2 h · 1 change)" value={data.duration_label} onChange={v => set('duration_label', v)} />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--ink-3)' }}>
            <input type="checkbox" checked={data.is_optional} onChange={e => set('is_optional', e.target.checked)} />
            Optional (goes in &ldquo;if there&rsquo;s time&rdquo;)
          </label>
          {data.is_optional && (
            <Field label="Where it fits (e.g. +1½ h · after lunch)" value={data.fit_label} onChange={v => set('fit_label', v)} />
          )}

          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button
              onClick={save}
              disabled={saving}
              style={{
                ...inputStyle({ width: 'auto' }),
                background: 'var(--ink)',
                color: 'var(--bg)',
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                letterSpacing: '0.1em',
                cursor: 'pointer',
                padding: '8px 16px',
              }}
            >
              {saving ? 'saving…' : 'Save stop'}
            </button>
            <button
              onClick={onDelete}
              style={{
                ...inputStyle({ width: 'auto' }),
                color: '#DC2626',
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                letterSpacing: '0.1em',
                cursor: 'pointer',
                padding: '8px 16px',
              }}
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── DAY EDITOR ─────────────────────────────────────────────────────────────

function DayEditor({
  day,
  onAddStop,
  onSaveStop,
  onDeleteStop,
  onDeleteDay,
  onSaveDay,
}: {
  day: Day;
  onAddStop: (dayId: number) => Promise<void>;
  onSaveStop: (stopId: number, data: Partial<Stop>) => Promise<void>;
  onDeleteStop: (stopId: number, dayId: number) => Promise<void>;
  onDeleteDay: (dayId: number) => Promise<void>;
  onSaveDay: (dayId: number, data: Partial<Day>) => Promise<void>;
}) {
  const [adding, setAdding] = useState(false);
  const [lat, setLat] = useState(day.lat != null ? String(day.lat) : '');
  const [lng, setLng] = useState(day.lng != null ? String(day.lng) : '');
  const [locationLabel, setLocationLabel] = useState(day.location_label ?? '');
  const [icon, setIcon] = useState(day.icon ?? '');

  async function addStop() {
    setAdding(true);
    await onAddStop(day.id);
    setAdding(false);
  }

  async function saveCoords() {
    const newLat = lat.trim() ? parseFloat(lat) : null;
    const newLng = lng.trim() ? parseFloat(lng) : null;
    const newLabel = locationLabel.trim() || null;
    const newIcon = icon.trim() || null;
    if (newLat === day.lat && newLng === day.lng && newLabel === day.location_label && newIcon === (day.icon ?? null)) return;
    await onSaveDay(day.id, { lat: newLat, lng: newLng, location_label: newLabel, icon: newIcon });
  }

  return (
    <div style={{
      marginBottom: 16,
      border: '1px solid var(--border)',
      borderRadius: 10,
      overflow: 'hidden',
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '10px 14px',
        background: 'var(--bg-subtle)',
        borderBottom: '1px solid var(--border)',
      }}>
        <div style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 10,
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          color: 'var(--ink-2)',
        }}>
          {day.label}
        </div>
        <button
          onClick={() => onDeleteDay(day.id)}
          style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: '#DC2626', cursor: 'pointer' }}
        >
          Delete day
        </button>
      </div>

      <div style={{ padding: '10px 12px' }}>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          <input
            value={locationLabel}
            onChange={e => setLocationLabel(e.target.value)}
            onBlur={saveCoords}
            placeholder="City (e.g. Rome)"
            style={{
              flex: 3,
              minWidth: 0,
              border: '0.5px solid var(--border)',
              borderRadius: 6,
              padding: '5px 8px',
              fontSize: 11,
              fontFamily: 'var(--font-mono)',
              background: 'var(--bg)',
              color: 'var(--ink-2)',
              outline: 'none',
              marginBottom: 6,
            }}
          />
          <input
            value={icon}
            onChange={e => setIcon(e.target.value)}
            onBlur={saveCoords}
            placeholder="Icon"
            aria-label="Day icon (one emoji on the day pill)"
            style={{
              width: 52,
              flexShrink: 0,
              textAlign: 'center',
              border: '0.5px solid var(--border)',
              borderRadius: 6,
              padding: '5px 6px',
              fontSize: 13,
              background: 'var(--bg)',
              color: 'var(--ink-2)',
              outline: 'none',
              marginBottom: 6,
            }}
          />
          <input
            value={lat}
            onChange={e => setLat(e.target.value)}
            onBlur={saveCoords}
            placeholder="Lat (e.g. 41.8919)"
            style={{
              flex: 1,
              border: '0.5px solid var(--border)',
              borderRadius: 6,
              padding: '5px 8px',
              fontSize: 11,
              fontFamily: 'var(--font-mono)',
              background: 'var(--bg)',
              color: 'var(--ink-2)',
              outline: 'none',
            }}
          />
          <input
            value={lng}
            onChange={e => setLng(e.target.value)}
            onBlur={saveCoords}
            placeholder="Lng (e.g. 12.5113)"
            style={{
              flex: 1,
              border: '0.5px solid var(--border)',
              borderRadius: 6,
              padding: '5px 8px',
              fontSize: 11,
              fontFamily: 'var(--font-mono)',
              background: 'var(--bg)',
              color: 'var(--ink-2)',
              outline: 'none',
            }}
          />
        </div>

        {(day.stops ?? []).map(stop => (
          <StopEditor
            key={stop.id}
            stop={stop}
            onSave={async data => onSaveStop(stop.id, data)}
            onDelete={async () => onDeleteStop(stop.id, day.id)}
          />
        ))}

        <button
          onClick={addStop}
          disabled={adding}
          style={{
            width: '100%',
            padding: '8px',
            border: '1px dashed var(--border-mid)',
            borderRadius: 6,
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            letterSpacing: '0.1em',
            color: 'var(--ink-3)',
            cursor: 'pointer',
            background: 'transparent',
            marginTop: 4,
          }}
        >
          {adding ? 'adding…' : '+ add stop'}
        </button>
      </div>
    </div>
  );
}

// ── LOGISTICS EDITOR ───────────────────────────────────────────────────────

function LogisticsRowEditor({
  row,
  onSave,
  onDelete,
}: {
  row: Logistics;
  onSave: (updated: Partial<Logistics>) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [label, setLabel]       = useState(row.label);
  const [value, setValue]       = useState(row.value_md);
  const [category, setCategory] = useState(row.category || 'other');

  async function maybeSave() {
    if (label === row.label && value === row.value_md && category === (row.category || 'other')) return;
    await onSave({ label, value_md: value, category });
  }

  return (
    <div style={{
      background: 'var(--bg)',
      border: '1px solid var(--border)',
      borderRadius: 8,
      padding: '10px 36px 10px 12px',
      marginBottom: 8,
      position: 'relative',
    }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 2 }}>
        <input
          value={label}
          onChange={e => setLabel(e.target.value)}
          onBlur={maybeSave}
          placeholder="Topic"
          style={{
            flex: 1,
            border: 'none',
            background: 'transparent',
            fontSize: 11,
            fontFamily: 'var(--font-mono)',
            letterSpacing: '0.05em',
            color: 'var(--ink-3)',
            textTransform: 'uppercase',
            padding: '0 0 6px',
            outline: 'none',
          }}
        />
        <select
          value={category}
          onChange={e => { setCategory(e.target.value); }}
          onBlur={maybeSave}
          style={{
            border: '0.5px solid var(--border)',
            background: 'var(--bg-subtle)',
            borderRadius: 4,
            fontSize: 9,
            fontFamily: 'var(--font-mono)',
            letterSpacing: '0.08em',
            color: 'var(--ink-3)',
            padding: '2px 4px',
            outline: 'none',
            cursor: 'pointer',
            marginBottom: 6,
          }}
        >
          <option value="flight">Flight</option>
          <option value="train">Train</option>
          <option value="hotel">Hotel</option>
          <option value="book">Book</option>
          <option value="other">Other</option>
        </select>
      </div>
      <textarea
        value={value}
        onChange={e => setValue(e.target.value)}
        onBlur={maybeSave}
        placeholder="Detail (Markdown ok)"
        rows={Math.max(1, value.split('\n').length)}
        style={{
          width: '100%',
          border: 'none',
          background: 'transparent',
          fontSize: 14,
          color: 'var(--ink)',
          padding: 0,
          outline: 'none',
          resize: 'none',
          lineHeight: 1.4,
          fontFamily: 'var(--font-sans)',
          fieldSizing: 'content',
        }}
      />
      <button
        onClick={onDelete}
        title="Delete row"
        style={{
          position: 'absolute',
          top: 8,
          right: 8,
          width: 24,
          height: 24,
          border: 'none',
          background: 'transparent',
          color: 'var(--ink-4)',
          cursor: 'pointer',
          fontSize: 13,
          padding: 0,
          borderRadius: 4,
          lineHeight: 1,
        }}
        onMouseEnter={e => (e.currentTarget.style.color = '#DC2626')}
        onMouseLeave={e => (e.currentTarget.style.color = 'var(--ink-4)')}
      >
        ✕
      </button>
    </div>
  );
}

function LogisticsColumn({
  title,
  columnKey,
  rows,
  onAdd,
  onSave,
  onDelete,
}: {
  title: string;
  columnKey: 'logistics' | 'book';
  rows: Logistics[];
  onAdd: (col: 'logistics' | 'book') => Promise<void>;
  onSave: (id: number, data: Partial<Logistics>) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) {
  const [adding, setAdding] = useState(false);

  async function add() {
    setAdding(true);
    await onAdd(columnKey);
    setAdding(false);
  }

  return (
    <div>
      <div style={{
        fontFamily: 'var(--font-mono)',
        fontSize: 9,
        letterSpacing: '0.15em',
        textTransform: 'uppercase',
        color: 'var(--ink-3)',
        marginBottom: 8,
      }}>
        {title}
      </div>

      {rows.map(row => (
        <LogisticsRowEditor
          key={row.id}
          row={row}
          onSave={async data => onSave(row.id, data)}
          onDelete={async () => onDelete(row.id)}
        />
      ))}

      <button
        onClick={add}
        disabled={adding}
        style={{
          width: '100%',
          padding: '7px',
          border: '1px dashed var(--border-mid)',
          borderRadius: 6,
          fontFamily: 'var(--font-mono)',
          fontSize: 10,
          letterSpacing: '0.1em',
          color: 'var(--ink-3)',
          cursor: 'pointer',
          background: 'transparent',
          marginTop: 4,
        }}
      >
        {adding ? 'adding…' : '+ add row'}
      </button>
    </div>
  );
}

// ── COMPANION PICKER ───────────────────────────────────────────────────────

function CompanionPicker({
  subtitle,
  onChange,
}: {
  subtitle: string;
  onChange: (newSubtitle: string) => void;
}) {
  const parsed = parseCompanion(subtitle);
  const thenSolo = parsed.thenSolo;
  const [mode, setMode] = useState<CompanionMode>(parsed.mode);
  const [names, setNames] = useState<string[]>(
    parsed.names.length ? parsed.names : ['']
  );

  function commit(nextMode: CompanionMode, nextNames: string[]) {
    setMode(nextMode);
    setNames(nextNames);
    onChange(formatCompanion(nextMode, nextNames, thenSolo));
  }

  function changeMode(next: CompanionMode) {
    if (next === 'solo') {
      commit('solo', []);
    } else if (next === 'companion') {
      const seed = names[0] ? [names[0]] : [''];
      commit('companion', seed);
    } else {
      const seed = names.length >= 2 ? names : [...names, ''];
      commit('group', seed.length ? seed : ['', '']);
    }
  }

  function updateName(i: number, v: string) {
    const next = [...names];
    next[i] = v;
    commit(mode, next);
  }

  function addName() {
    commit('group', [...names, '']);
  }

  function removeName(i: number) {
    if (names.length <= 1) return;
    const next = names.filter((_, idx) => idx !== i);
    commit(mode === 'group' && next.length < 2 ? 'companion' : mode, next);
  }

  const modeOptions: { key: CompanionMode; label: string }[] = [
    { key: 'solo',      label: 'Solo' },
    { key: 'companion', label: 'Companion' },
    { key: 'group',     label: 'Group' },
  ];

  return (
    <div style={{ marginBottom: 12 }}>
      <label style={labelStyle()}>Trip type</label>

      <div style={{ display: 'flex', gap: 6, marginBottom: mode === 'solo' ? 0 : 10 }}>
        {modeOptions.map(opt => {
          const active = mode === opt.key;
          return (
            <button
              key={opt.key}
              onClick={() => changeMode(opt.key)}
              style={{
                flex: 1,
                padding: '8px 10px',
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                background: active ? 'var(--ink)' : 'transparent',
                color: active ? 'var(--bg)' : 'var(--ink-3)',
                border: '1px solid var(--border)',
                borderRadius: 6,
                cursor: 'pointer',
                transition: 'background 0.15s',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {mode !== 'solo' && (
        <div>
          {names.map((n, i) => (
            <div key={i} style={{
              display: 'flex',
              gap: 6,
              marginBottom: 6,
              alignItems: 'center',
            }}>
              <input
                value={n}
                onChange={e => updateName(i, e.target.value)}
                placeholder={i === 0 ? 'Companion name' : `Name ${i + 1}`}
                style={inputStyle()}
              />
              {mode === 'group' && names.length > 1 && (
                <button
                  onClick={() => removeName(i)}
                  title="Remove name"
                  style={{
                    width: 32,
                    height: 32,
                    border: '1px solid var(--border)',
                    background: 'transparent',
                    color: 'var(--ink-4)',
                    borderRadius: 6,
                    cursor: 'pointer',
                    fontSize: 12,
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
          {mode === 'group' && (
            <button
              onClick={addName}
              style={{
                marginTop: 2,
                padding: '6px 12px',
                fontFamily: 'var(--font-mono)',
                fontSize: 9,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                background: 'transparent',
                border: '1px dashed var(--border-mid)',
                color: 'var(--ink-3)',
                borderRadius: 6,
                cursor: 'pointer',
              }}
            >
              + add name
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── THEME PICKER ───────────────────────────────────────────────────────────

function ThemePicker({
  value,
  title,
  subtitle,
  onChange,
}: {
  value: string;
  title: string;
  subtitle: string;
  onChange: (theme: string) => void;
}) {
  const previewColors = THEME_COLORS[value] ?? THEME_COLORS.forest;

  return (
    <div style={{ marginBottom: 12 }}>
      <label style={labelStyle()}>Theme</label>

      <div style={{
        background: previewColors.bg,
        color: previewColors.fg,
        padding: '14px 16px',
        borderRadius: 8,
        marginBottom: 10,
        transition: 'background 0.2s, color 0.2s',
      }}>
        <div style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 9,
          letterSpacing: '0.2em',
          textTransform: 'uppercase',
          opacity: 0.7,
          marginBottom: 2,
        }}>
          {value}
        </div>
        <div style={{
          fontFamily: 'var(--font-serif)',
          fontWeight: 300,
          fontSize: 18,
          lineHeight: 1.2,
        }}>
          {title || 'Trip title'}
        </div>
        {subtitle && (
          <div style={{
            fontFamily: 'var(--font-sans)',
            fontSize: 12,
            opacity: 0.85,
            marginTop: 2,
          }}>
            {subtitle}
          </div>
        )}
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(8, 1fr)',
        gap: 6,
      }}>
        {THEME_OPTIONS.map(name => {
          const c = THEME_COLORS[name];
          const active = name === value;
          return (
            <button
              key={name}
              onClick={() => onChange(name)}
              title={name}
              style={{
                aspectRatio: '1',
                background: c.bg,
                border: active ? '2px solid var(--brass)' : '1px solid var(--border)',
                borderRadius: 6,
                cursor: 'pointer',
                padding: 0,
                position: 'relative',
                transition: 'transform 0.1s',
              }}
            >
              {active && (
                <div style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: c.fg,
                  fontSize: 11,
                  lineHeight: 1,
                }}>
                  ✓
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── MAIN EDITOR ────────────────────────────────────────────────────────────

export default function TripEditor({
  trip: initialTrip,
  logistics: initialLogistics,
  days: initialDays,
  stays = [],
}: {
  trip: Trip;
  logistics: Logistics[];
  days: Day[];
  stays?: Stay[];
}) {
  const [trip, setTrip]         = useState(initialTrip);
  const [logistics, setLogistics] = useState(initialLogistics);
  const [days, setDays]         = useState(initialDays);
  const [saving, setSaving]     = useState(false);
  const [saved, setSaved]       = useState(false);
  const [addingDay, setAddingDay] = useState(false);

  function setField(k: keyof Trip, v: unknown) {
    setTrip(t => ({ ...t, [k]: v }));
  }

  async function saveTrip() {
    setSaving(true);
    await fetch(`/api/admin/trips/${trip.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title:        trip.title,
        subtitle:     trip.subtitle,
        eyebrow:      trip.eyebrow,
        meta:         trip.meta,
        header_theme: trip.header_theme,
        companion:    trip.companion,
        published:    trip.published,
        location:     trip.location ?? null,
        lat:          trip.lat ?? null,
        lng:          trip.lng ?? null,
        date_start:   trip.date_start ?? null,
        date_end:     trip.date_end ?? null,
      }),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  // ── Logistics handlers ──
  async function saveDay(dayId: number, data: Partial<Day>) {
    setDays(prev => prev.map(d => d.id === dayId ? { ...d, ...data } : d));
    await fetch(`/api/admin/days?id=${dayId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  async function addLogisticsRow(col: 'logistics' | 'book') {
    const colRows = logistics.filter(r => r.column_key === col);
    const nextSort = colRows.length
      ? Math.max(...colRows.map(r => r.sort_order)) + 1
      : 0;
    const res = await fetch('/api/admin/logistics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        trip_id: trip.id,
        column_key: col,
        label: 'Label',
        value_md: '',
        sort_order: nextSort,
      }),
    });
    const { row } = await res.json();
    setLogistics(prev => [...prev, row]);
  }

  async function saveLogisticsRow(id: number, data: Partial<Logistics>) {
    setLogistics(prev => prev.map(r => r.id === id ? { ...r, ...data } : r));
    await fetch(`/api/admin/logistics?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  async function deleteLogisticsRow(id: number) {
    if (!confirm('Delete this row?')) return;
    setLogistics(prev => prev.filter(r => r.id !== id));
    await fetch(`/api/admin/logistics?id=${id}`, { method: 'DELETE' });
  }

  async function addDay() {
    setAddingDay(true);
    const res = await fetch('/api/admin/days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        trip_id: trip.id,
        label: 'New Day',
        sort_order: days.length + 1,
      }),
    });
    const { day } = await res.json();
    setDays(d => [...d, { ...day, stops: [] }]);
    setAddingDay(false);
  }

  async function deleteDay(dayId: number) {
    if (!confirm('Delete this day and all its stops?')) return;
    await fetch(`/api/admin/days?id=${dayId}`, { method: 'DELETE' });
    setDays(d => d.filter(day => day.id !== dayId));
  }

  async function addStop(dayId: number) {
    const res = await fetch('/api/admin/stops', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day_id: dayId,
        time_label: '',
        tag: 'note',
        tag_color: 'gray',
        title: 'New stop',
        body_md: '',
        sort_order: 99,
      }),
    });
    const { stop } = await res.json();
    setDays(d => d.map(day =>
      day.id === dayId
        ? { ...day, stops: [...(day.stops ?? []), stop] }
        : day
    ));
  }

  async function saveStop(stopId: number, data: Partial<Stop>) {
    await fetch(`/api/admin/stops?id=${stopId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    setDays(d => d.map(day => ({
      ...day,
      stops: (day.stops ?? []).map(s =>
        s.id === stopId ? { ...s, ...data } : s
      ),
    })));
  }

  async function deleteStop(stopId: number, dayId: number) {
    if (!confirm('Delete this stop?')) return;
    await fetch(`/api/admin/stops?id=${stopId}`, { method: 'DELETE' });
    setDays(d => d.map(day =>
      day.id === dayId
        ? { ...day, stops: (day.stops ?? []).filter(s => s.id !== stopId) }
        : day
    ));
  }

  return (
    <div style={{ maxWidth: 'var(--max-w)', margin: '0 auto', padding: '0 0 80px' }}>
      {/* Header */}
      <header style={{
        padding: '24px var(--px) 16px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <div>
          <div style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 9,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: 'var(--brass)',
            marginBottom: 4,
          }}>
            <Link href="/admin">← trips</Link>
          </div>
          <h1 style={{
            fontFamily: 'var(--font-serif)',
            fontWeight: 300,
            fontSize: 22,
            color: 'var(--ink)',
          }}>
            {trip.title}
          </h1>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Link
            href={`/trips/${trip.slug}`}
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 9,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: 'var(--ink-3)',
              padding: '8px 12px',
              border: '1px solid var(--border)',
              borderRadius: 6,
            }}
          >
            View
          </Link>
          <button
            onClick={saveTrip}
            disabled={saving}
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 9,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              background: saved ? '#2D6B4A' : 'var(--ink)',
              color: 'var(--bg)',
              padding: '8px 14px',
              borderRadius: 6,
              cursor: saving ? 'not-allowed' : 'pointer',
              transition: 'background 0.2s',
            }}
          >
            {saving ? 'saving…' : saved ? '✓ saved' : 'Save trip'}
          </button>
        </div>
      </header>

      <div style={{ padding: '20px var(--px) 0' }}>
        {/* Trip fields */}
        <div style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 10,
          padding: '16px',
          marginBottom: 20,
        }}>
          <div style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 9,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: 'var(--brass)',
            marginBottom: 14,
          }}>
            Trip details
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Field label="Title" value={trip.title} onChange={v => setField('title', v)} />
            <Field label="Subtitle" value={trip.subtitle} onChange={v => setField('subtitle', v)} />
          </div>
          <Field label="Eyebrow" value={trip.eyebrow} onChange={v => setField('eyebrow', v)} />
          <Field label="Meta (tagline)" value={trip.meta} onChange={v => setField('meta', v)} />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Field
              label="Start date"
              type="date"
              value={trip.date_start ?? ''}
              onChange={v => setField('date_start', v || null)}
            />
            <Field
              label="End date"
              type="date"
              value={trip.date_end ?? ''}
              onChange={v => setField('date_end', v || null)}
            />
          </div>

          <LocationAutocomplete
            value={trip.location ?? ''}
            onPick={({ label, lat, lng }) => {
              setTrip(t => ({ ...t, location: label, lat, lng }));
            }}
            onTextChange={text => {
              // Manual edit clears coords until they pick a real result
              setTrip(t => ({ ...t, location: text || null, lat: null, lng: null }));
            }}
          />

          <CompanionPicker
            subtitle={trip.subtitle}
            onChange={newSubtitle => setField('subtitle', newSubtitle)}
          />

          <ThemePicker
            value={trip.header_theme}
            title={trip.title}
            subtitle={trip.subtitle}
            onChange={v => setField('header_theme', v)}
          />

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14 }}>
            <input
              type="checkbox"
              id="published"
              checked={trip.published}
              onChange={e => setField('published', e.target.checked)}
            />
            <label
              htmlFor="published"
              style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--ink-3)', letterSpacing: '0.1em' }}
            >
              Published (visible on home page)
            </label>
          </div>
        </div>

        {/* Logistics */}
        <div style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 10,
          padding: '16px',
          marginBottom: 20,
        }}>
          <div style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 9,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: 'var(--brass)',
            marginBottom: 14,
          }}>
            Logistics
          </div>

          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 24,
          }}>
            <LogisticsColumn
              title="Logistics"
              columnKey="logistics"
              rows={logistics.filter(r => r.column_key === 'logistics').sort((a, b) => a.sort_order - b.sort_order)}
              onAdd={addLogisticsRow}
              onSave={saveLogisticsRow}
              onDelete={deleteLogisticsRow}
            />
            <LogisticsColumn
              title="To book"
              columnKey="book"
              rows={logistics.filter(r => r.column_key === 'book').sort((a, b) => a.sort_order - b.sort_order)}
              onAdd={addLogisticsRow}
              onSave={saveLogisticsRow}
              onDelete={deleteLogisticsRow}
            />
          </div>
        </div>

        <StaysEditor tripId={trip.id} dateStart={trip.date_start} initial={stays} />

        {/* Days + Stops */}
        <div style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 9,
          letterSpacing: '0.2em',
          textTransform: 'uppercase',
          color: 'var(--brass)',
          marginBottom: 12,
        }}>
          Days & Stops
        </div>

        {days.map(day => (
          <DayEditor
            key={day.id}
            day={day}
            onAddStop={addStop}
            onSaveStop={saveStop}
            onDeleteStop={deleteStop}
            onDeleteDay={deleteDay}
            onSaveDay={saveDay}
          />
        ))}

        <button
          onClick={addDay}
          disabled={addingDay}
          style={{
            width: '100%',
            padding: '12px',
            border: '2px dashed var(--border-mid)',
            borderRadius: 8,
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            letterSpacing: '0.1em',
            color: 'var(--ink-3)',
            cursor: 'pointer',
            background: 'transparent',
            marginTop: 4,
          }}
        >
          {addingDay ? 'adding…' : '+ add day'}
        </button>
      </div>
    </div>
  );
}
