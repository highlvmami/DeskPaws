export type WeatherKind = 'snow' | 'rain' | 'leaves' | 'petals';

/** The weather in the user's city, reduced to what the animals care about. */
export const SKY_STATES = ['clear', 'clouds', 'rain', 'snow', 'storm'] as const;
export type SkyState = (typeof SKY_STATES)[number];
export interface RealWeather {
  sky: SkyState;
  /** °C, rounded. */
  temp: number;
}

/** WMO weather codes as Open-Meteo reports them. */
export function skyFromCode(code: number): SkyState {
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 51) return 'rain';
  if (code >= 3) return 'clouds';
  return 'clear';
}

export function weatherKind(w: RealWeather | null): WeatherKind | null {
  if (!w) return null;
  if (w.sky === 'snow') return 'snow';
  return w.sky === 'rain' || w.sky === 'storm' ? 'rain' : null;
}

export type WeatherMood = 'hot' | 'cold' | 'scared' | null;
export function weatherMood(w: RealWeather | null): WeatherMood {
  if (!w) return null;
  if (w.sky === 'storm') return 'scared';
  if (w.temp >= 30) return 'hot';
  return w.temp <= 3 ? 'cold' : null;
}
