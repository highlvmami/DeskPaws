import { randomBytes } from 'node:crypto';
import { MAX_ANIMALS, type AnimalSpec } from '@core/ipc';
import { createLogger } from './logger';
import { loadPacks } from './packs';
import { readSettings, writeSettings } from './settings';
import { appState } from './state';

/** The list of animals living on the desktop: persisted, validated against installed packs. */
const log = createLogger('animals');

const newId = (): string => randomBytes(6).toString('hex');

function save(animals: AnimalSpec[]): void {
  appState.update({ animals });
  writeSettings({ ...readSettings(), animals });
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
    save([{ id: newId(), species: cat.manifest.id, variant: v.id }]);
    log.success(`Welcome! A ${cat.manifest.id} (${v.id}) moved in`);
    return;
  }
  // Drop animals whose pack is gone (e.g. a removed custom pack).
  const ok = saved.filter((a) =>
    packs.some(
      (p) => p.manifest.id === a.species && p.manifest.variants.some((v) => v.id === a.variant),
    ),
  );
  appState.update({ animals: ok });
}

export async function addAnimal(species: string, variant: string): Promise<void> {
  const cur = appState.get().animals;
  if (cur.length >= MAX_ANIMALS) throw new Error('animal limit reached');
  const pack = (await loadPacks()).find((p) => p.manifest.id === species);
  if (!pack || !pack.manifest.variants.some((v) => v.id === variant))
    throw new Error('unknown animal');
  save([...cur, { id: newId(), species, variant }]);
  log.success(`New friend: ${species} (${variant})`);
}

export function removeAnimal(id: string): void {
  const cur = appState.get().animals;
  const gone = cur.find((a) => a.id === id);
  if (!gone) return;
  save(cur.filter((a) => a.id !== id));
  log.info(`Goodbye ${gone.species} (${gone.variant})`);
}
