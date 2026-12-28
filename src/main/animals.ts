import { randomBytes } from 'node:crypto';
import { MAX_ANIMALS, type AnimalSpec } from '@core/ipc';
import type { Accessory } from '@core/accessories';
import { applyAction, decay, FULL_NEEDS, MAX_OFFLINE_H, moodOf, type CareAction } from '@core/care';
import { createLogger } from './logger';
import { loadPacks } from './packs';
import { setPrefs } from './prefs';
import { readSettings, writeSettings } from './settings';
import { appState } from './state';
import { persistProgress, track } from './progress';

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
    save([
      {
        id: newId(),
        species: cat.manifest.id,
        variant: v.id,
        needs: FULL_NEEDS,
        adoptedAt: Date.now(),
      },
    ]);
    setPrefs({ tourDone: false });
    track({ type: 'adopt', species: cat.manifest.id, animals: 1 });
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
  save(
    ok.map((a) => ({
      ...a,
      needs: decay(a.needs ?? FULL_NEEDS, hours),
      adoptedAt: a.adoptedAt ?? Date.now(),
    })),
  );
  // Accessories worn before the shop existed stay owned.
  const pr = appState.get().progress;
  const worn = ok.map((a) => a.accessory).filter((x): x is Accessory => !!x && x !== 'none');
  if (worn.some((w) => !pr.owned.includes(w)))
    appState.update({ progress: { ...pr, owned: [...new Set([...pr.owned, ...worn])] } });
  // Animals adopted before points existed still count.
  if (appState.get().progress.stats.adopted === 0)
    ok.forEach((a, i) => track({ type: 'adopt', species: a.species, animals: i + 1 }));
}

export async function addAnimal(species: string, variant: string): Promise<void> {
  const cur = appState.get().animals;
  if (cur.length >= MAX_ANIMALS) throw new Error('animal limit reached');
  const pack = (await loadPacks()).find((p) => p.manifest.id === species);
  if (!pack || !pack.manifest.variants.some((v) => v.id === variant))
    throw new Error('unknown animal');
  save([...cur, { id: newId(), species, variant, needs: FULL_NEEDS, adoptedAt: Date.now() }]);
  track({ type: 'adopt', species, animals: cur.length + 1 });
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
  change: { name?: string; color?: string | null; accessory?: Accessory },
): void {
  if (change.accessory && change.accessory !== 'none') {
    if (!appState.get().progress.owned.includes(change.accessory))
      throw new Error('accessory not owned');
  }
  patch(id, (a) => ({ ...a, ...change }));
  if (change.color !== undefined || change.accessory !== undefined) track({ type: 'customize' });
}

export function careAction(id: string, action: CareAction): void {
  patch(id, (a) => {
    const c = a.care ?? { feed: 0, play: 0, pet: 0 };
    return {
      ...a,
      needs: applyAction(a.needs ?? FULL_NEEDS, action),
      care: { ...c, [action]: c[action] + 1 },
    };
  });
  if (action !== 'pet') log.info(`Care: ${action}`);
  track({ type: action });
}

/**
 * Called once a minute: needs drop a little (energy comes back while sleeping). Paused
 * animals are frozen in time. `sleeping` = ids whose overlay reports the sleep state.
 */
export function careTick(minutes: number, sleeping: ReadonlySet<string>): void {
  const cur = appState.get().animals;
  if (!appState.get().paused) {
    track({ type: 'minute', animals: cur.length });
    persistProgress();
  }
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

/** A removed pack takes its animals with it. */
export function dropSpecies(species: string): void {
  const cur = appState.get().animals;
  if (cur.some((a) => a.species === species)) save(cur.filter((a) => a.species !== species));
}
