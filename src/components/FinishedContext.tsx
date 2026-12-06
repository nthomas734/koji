'use client';

// A finished trip's page (lib/finished.ts, CLAUDE.md "Finished trips"). The
// trip page's own components read this to drop what only a plan needs. It is
// null on every upcoming or current trip, so they render exactly as before.

import { createContext, useContext } from 'react';

export interface Finished {
  /** family: /trips/<slug>, what we did. plan: /trips/<slug>/plan, the itinerary for someone else. */
  mode: 'family' | 'plan';
  /** The planner version has a name (plan_title), so it is open to everyone. */
  planOpen: boolean;
  /** The trip's shared album; the button is hidden while it is empty. */
  albumUrl: string | null;
}

const FinishedContext = createContext<Finished | null>(null);
export const FinishedProvider = FinishedContext.Provider;
export function useFinished(): Finished | null {
  return useContext(FinishedContext);
}

const MAPS_SEARCH_RE = /\((https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=[^)\s"]+)\)/;

/** The stop's first Google Maps search link, as written: a finished trip links
 *  the place itself, not directions from wherever the reader is. */
export function firstMapsUrl(md: string | null | undefined): string | null {
  return md?.match(MAPS_SEARCH_RE)?.[1] ?? null;
}
