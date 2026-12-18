import type { AnalyzeResponse, Apartment } from './api';
import type { Preferences } from './preferences';

/** A new Analysis on its way to the result screen; too large for route params. */
export type NewResult = {
  /** The id the apartment gets when it is saved, so it keeps its paint. */
  nextId: number;
  apartment: Apartment;
  locationLabel: string;
  analysis: AnalyzeResponse;
  preferences: Preferences;
  preferencesRevision: number | null;
};

let newResult: NewResult | null = null;
export const setNewResult = (result: NewResult) => {
  newResult = result;
};
export const getNewResult = () => newResult;

export type Rect = { x: number; y: number; width: number; height: number };

/** Where the tapped card was on screen, so the result can grow out of it. */
let origin: { id: number; rect: Rect } | null = null;
export const setOrigin = (id: number, rect: Rect) => {
  origin = { id, rect };
};
export const getOrigin = (id: number) => (origin?.id === id ? origin.rect : null);
