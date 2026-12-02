import { randomBytes } from 'node:crypto';
import { MAX_ANIMALS, type AnimalSpec } from '@core/ipc';
import type { Accessory } from '@core/accessories';
import { applyAction, decay, FULL_NEEDS, MAX_OFFLINE_H, moodOf, type CareAction } from '@core/care';
import { createLogger } from './logger';
import { loadPacks } from './packs';
import { readSettings, writeSettings } from './settings';
import { appState } from './state';

/** The list of animals living on the desktop: persisted, validated against installed packs. */
const log = createLogger('animals');

const newId = (): string => randomBytes(6).toString('hex');

function save(animals: AnimalSpec[]): void {
  appState.update({ animals });
  writeSettings({ ...readSettings(), animals, careAt: Date.now() });
}

function patch(id: string, f: (a: AnimalSpec) => AnimalSpec): void {
  const cur = appState.get().animals;
  if (!cur.some((a) => a.id === id)) throw new Error('unknown animal');
  save(cur.map((a) => (a.id === id ? f(a) : a)));
}

export async function loadAnimals(): Promise<void> {
  const packs = await loadPacks();
  const saved = readSettings().animals;
  if (saved === null) {
    // First start: adopt one cat in a random colour.
    const cat = packs.find((p) => p.manifest.id === 'cat') ?? packs[0];
    if (!cat) return;
    const vs = cat.manifest.variants;
    const v = vs[Math.floor(Math.random() * vs.length)]!;
    save([{ id: newId(), species: cat.manifest.id, variant: v.id, needs: FULL_NEEDS }]);
    log.success(`Welcome! A ${cat.manifest.id} (${v.id}) moved in`);
    return;
  }
  // Drop animals whose pack is gone (e.g. a removed custom pack).
  const ok = saved.filter((a) =>
    packs.some(
      (p) => p.manifest.id === a.species && p.manifest.variants.some((v) => v.id === a.variant),
    ),
  );
  // Needs kept dropping while the app was closed (capped, see MAX_OFFLINE_H).
  const at = readSettings().careAt;
  const relaxed = !readSettings().prefs.careDecay;
  const hours = relaxed ? 0 : at ? Math.min(MAX_OFFLINE_H, (Date.now() - at) / 3_600_000) : 0;
  save(ok.map((a) => ({ ...a, needs: decay(a.needs ?? FULL_NEEDS, hours) })));
}

export async function addAnimal(species: string, variant: string): Promise<void> {
  const cur = appState.get().animals;
  if (cur.length >= MAX_ANIMALS) throw new Error('animal limit reached');
  const pack = (await loadPacks()).find((p) => p.manifest.id === species);
  if (!pack || !pack.manifest.variants.some((v) => v.id === variant))
    throw new Error('unknown animal');
  save([...cur, { id: newId(), species, variant, needs: FULL_NEEDS }]);
  log.success(`New friend: ${species} (${variant})`);
}

export function removeAnimal(id: string): void {
  const cur = appState.get().animals;
  const gone = cur.find((a) => a.id === id);
  if (!gone) return;
  save(cur.filter((a) => a.id !== id));
  log.info(`Goodbye ${gone.species} (${gone.variant})`);
}

export function customizeAnimal(
  id: string,
  change: { color?: string | null; accessory?: Accessory },
): void {
  patch(id, (a) => ({ ...a, ...change }));
}

export function careAction(id: string, action: CareAction): void {
  patch(id, (a) => ({ ...a, needs: applyAction(a.needs ?? FULL_NEEDS, action) }));
  if (action !== 'pet') log.info(`Care: ${action}`);
}

/**
 * Called once a minute: needs drop a little (energy comes back while sleeping). Paused
 * animals are frozen in time. `sleeping` = ids whose overlay reports the sleep state.
 */
export function careTick(minutes: number, sleeping: ReadonlySet<string>): void {
  const cur = appState.get().animals;
  if (!cur.length || appState.get().paused || !appState.get().prefs.careDecay) return;
  const next = cur.map((a) => {
    const before = a.needs ?? FULL_NEEDS;
    const needs = decay(before, minutes / 60, sleeping.has(a.id));
    const mood = moodOf(needs);
    if (mood && mood !== moodOf(before)) log.info(`${a.species} feels ${mood}`);
    return { ...a, needs };
  });
  save(next);
}
