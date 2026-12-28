import { net } from 'electron';
import { z } from 'zod';
import type { City } from '@core/prefs';
import { skyFromCode, type RealWeather } from '@core/realWeather';
import { createLogger } from './logger';
import { appState } from './state';

/**
 * Real weather for the user's city from Open-Meteo (free, no key, no account). Off until the
 * user picks a city; only its position rounded to about 10 km is sent.
 */
const log = createLogger('weather');
const EVERY_MS = 30 * 60_000;
const RETRY_MS = 5 * 60_000;

const placeSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country: z.string().optional(),
        admin1: z.string().optional(),
      }),
    )
    .optional(),
});
const currentSchema = z.object({
  current: z.object({ temperature_2m: z.number(), weather_code: z.number() }),
});

async function getJson(url: string): Promise<unknown> {
  const res = await net.fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const round = (n: number): number => Math.round(n * 10) / 10;

/** Cities matching what the user typed (null = no connection). */
export async function searchCity(name: string, language: string): Promise<City[] | null> {
  try {
    const q = new URLSearchParams({ name, count: '5', language, format: 'json' });
    const data = placeSchema.parse(
      await getJson(`https://geocoding-api.open-meteo.com/v1/search?${q}`),
    );
    return (data.results ?? []).map((r) => ({
      name: [r.name, r.admin1 !== r.name ? r.admin1 : '', r.country]
        .filter(Boolean)
        .join(', ')
        .slice(0, 80),
      lat: round(r.latitude),
      lon: round(r.longitude),
    }));
  } catch (e) {
    log.warn('City search failed', e instanceof Error ? e.message : String(e));
    return null;
  }
}

async function fetchWeather(c: City): Promise<RealWeather> {
  const q = new URLSearchParams({
    latitude: String(c.lat),
    longitude: String(c.lon),
    current: 'temperature_2m,weather_code',
  });
  const { current } = currentSchema.parse(
    await getJson(`https://api.open-meteo.com/v1/forecast?${q}`),
  );
  return { sky: skyFromCode(current.weather_code), temp: Math.round(current.temperature_2m) };
}

let nextAt = 0;
let loadedFor = '';
let busy = false;

function set(weather: RealWeather | null): void {
  const { system } = appState.get();
  if (JSON.stringify(system.weather) !== JSON.stringify(weather))
    appState.update({ system: { ...system, weather } });
}

async function check(): Promise<void> {
  const { prefs, system } = appState.get();
  const city = prefs.weather === 'real' ? prefs.city : null;
  const key = city ? `${city.lat},${city.lon}` : '';
  if (key !== loadedFor) {
    loadedFor = key;
    nextAt = 0;
    set(null);
  }
  if (!city || busy || system.locked || Date.now() < nextAt) return;
  busy = true;
  try {
    const w = await fetchWeather(city);
    nextAt = Date.now() + EVERY_MS;
    if (loadedFor === key) {
      set(w);
      log.info(`Weather: ${w.sky}, ${w.temp}°C`);
    }
  } catch (e) {
    nextAt = Date.now() + RETRY_MS;
    log.warn('Could not get the weather', e instanceof Error ? e.message : String(e));
  } finally {
    busy = false;
  }
}

export function startWeather(): void {
  void check();
  appState.onChange(() => void check());
  setInterval(() => void check(), 60_000).unref();
}
