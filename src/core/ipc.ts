/**
 * Single source of truth for every IPC channel.
 *
 * - `invoke` channels: renderer → main request/response (ipcRenderer.invoke / ipcMain.handle)
 * - `send` channels:   renderer → main fire-and-forget (ipcRenderer.send / ipcMain.on)
 * - `events`:          main → renderer pushes (webContents.send / ipcRenderer.on)
 *
 * Every renderer → main payload has a zod schema and is validated in the main process.
 * Each preload exposes only the subset its window needs (see SURFACES).
 */
import { z } from 'zod';
import { logWriteSchema, type LogEntry } from './log';
import { overlayDisplaySchema, type OverlayDisplay } from './geometry';
import { PET_SIZES, type AnimalPack } from './pack';
import type { Platform } from '@world/platforms';
import { CARE_ACTIONS } from './care';
import { ACCESSORIES } from './accessories';
import {
  GALLERY_SORTS,
  REPORT_REASONS,
  type AccountStatus,
  type CloudError,
  type GalleryItem,
} from './cloud';
import { prefsPatchSchema, type City, type Prefs, type ShortcutAction } from './prefs';
import type { FocusState, SystemStatus } from './system';
import { FUN_EVENTS, type Progress } from './progress';
import { notesSchema, type Notes } from './notes';

const need = z.number().min(0).max(100);
export const needsSchema = z.object({ hunger: need, happiness: need, energy: need });
const credentials = z.object({
  email: z.email().max(200),
  password: z.string().min(6).max(200),
});
type CloudResult = { ok: true } | { ok: false; error: CloudError };

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i);

/** One animal living on the desktop (persisted). */
export const animalSpecSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{4,24}$/),
  species: z.string().regex(/^[a-z0-9-]{1,32}$/),
  variant: z.string().regex(/^[a-z0-9-]{1,32}$/),
  /** A name the user gave the animal. */
  name: z.string().trim().max(20).optional(),
  /** Custom fur colour (overrides the variant's fur), if any. */
  color: hexColor.nullable().optional(),
  accessory: z.enum(ACCESSORIES).optional(),
  needs: needsSchema.optional(),
  /** When the animal moved in (ms). */
  adoptedAt: z.number().int().nonnegative().optional(),
  /** How often it was fed, played with and petted. */
  care: z
    .object({
      feed: z.number().int().nonnegative(),
      play: z.number().int().nonnegative(),
      pet: z.number().int().nonnegative(),
    })
    .optional(),
});
export type AnimalSpec = z.infer<typeof animalSpecSchema>;
export const MAX_ANIMALS = 12;

export const appStateSchema = z.object({
  paused: z.boolean(),
  /** Whether the control window is currently visible (UI updates stop when hidden). */
  controlVisible: z.boolean(),
  version: z.string(),
  platform: z.string(),
  /** Classic or mini animals. */
  petSize: z.enum(PET_SIZES),
  /** Check GitHub for new versions at start and daily. */
  autoUpdate: z.boolean(),
  /** Newer version available on GitHub, if any. */
  update: z.string().nullable(),
  animals: z.array(animalSpecSchema).max(MAX_ANIMALS),
});
export type AppState = z.infer<typeof appStateSchema> & {
  prefs: Prefs;
  system: SystemStatus;
  focus: FocusState;
  progress: Progress;
  notes: Notes;
  /** Which monitor each animal is on (missing = primary), and where it walked in from. */
  placement: Record<string, Placement>;
  /** Shortcuts that another program already uses. */
  takenShortcuts: ShortcutAction[];
};

export interface Placement {
  displayId: number;
  /** Set when the animal just walked over from a neighbouring monitor. */
  enter?: { side: 'left' | 'right'; at: number };
}

/** Minimal per-entity snapshot an overlay reports for the control window's live list. */
export const entitySnapshotSchema = z.object({
  id: z.string().max(64),
  kind: z.string().max(32),
  name: z.string().max(64),
  state: z.string().max(32),
  x: z.number(),
  y: z.number(),
  facing: z.union([z.literal(1), z.literal(-1)]),
});
export type EntitySnapshot = z.infer<typeof entitySnapshotSchema>;

export const worldEntitiesSchema = z.object({
  entities: z.array(entitySnapshotSchema).max(200),
});

export interface DisplayEntities {
  displayId: number;
  entities: EntitySnapshot[];
}

const none = z.undefined();

export const invokeChannels = {
  'app:get-state': { req: none, res: {} as AppState },
  'app:set-paused': { req: z.object({ paused: z.boolean() }), res: {} as AppState },
  'log:history': { req: none, res: [] as LogEntry[] },
  'log:clear': { req: none, res: undefined as void },
  'log:export': { req: none, res: {} as { path: string } | null },
  'log:open-folder': { req: none, res: undefined as void },
  'clipboard:write-text': {
    req: z.object({ text: z.string().max(5_000_000) }),
    res: undefined as void,
  },
  'app:set-pet-size': { req: z.object({ size: z.enum(PET_SIZES) }), res: {} as AppState },
  'app:set-auto-update': { req: z.object({ enabled: z.boolean() }), res: {} as AppState },
  'update:check': { req: none, res: {} as { ok: boolean; version: string | null } },
  'update:install': { req: none, res: undefined as void },
  'app:memory': { req: none, res: [] as { name: string; mb: number }[] },
  'app:quit': { req: none, res: undefined as void },
  'animals:add': {
    req: z.object({
      species: animalSpecSchema.shape.species,
      variant: animalSpecSchema.shape.variant,
    }),
    res: {} as AppState,
  },
  'animals:remove': { req: z.object({ id: animalSpecSchema.shape.id }), res: {} as AppState },
  'animals:customize': {
    req: z.object({
      id: animalSpecSchema.shape.id,
      name: z.string().trim().max(20).optional(),
      color: hexColor.nullable().optional(),
      accessory: z.enum(ACCESSORIES).optional(),
    }),
    res: {} as AppState,
  },
  'care:act': {
    req: z.object({ id: animalSpecSchema.shape.id, action: z.enum(CARE_ACTIONS) }),
    res: {} as AppState,
  },
  'settings:set': { req: prefsPatchSchema, res: {} as AppState },
  'settings:reset': { req: none, res: {} as AppState },
  'focus:toggle': { req: none, res: {} as AppState },
  'photo:take': { req: none, res: false as boolean },
  'photos:list': { req: none, res: [] as { name: string; at: number; thumb: string }[] },
  'photos:delete': { req: z.object({ name: z.string().max(120) }), res: undefined as void },
  'photos:open': {
    req: z.object({ name: z.string().max(120).optional() }),
    res: undefined as void,
  },
  'notes:set': { req: notesSchema.partial(), res: {} as AppState },
  'shop:buy': { req: z.object({ item: z.enum(ACCESSORIES) }), res: {} as AppState },
  'card:save': {
    req: z.object({ dataUrl: z.string().max(12_000_000) }),
    res: null as string | null,
  },
  'weather:search': {
    req: z.object({ name: z.string().trim().min(2).max(60) }),
    res: null as City[] | null,
  },
  'account:delete': { req: none, res: {} as CloudResult },
  'account:status': { req: none, res: {} as AccountStatus },
  'account:sign-up': { req: credentials, res: {} as CloudResult },
  'account:sign-in': { req: credentials, res: {} as CloudResult },
  'account:sign-out': { req: none, res: {} as AccountStatus },
  'account:backup': { req: none, res: {} as CloudResult },
  'account:restore': { req: none, res: {} as CloudResult },
  'gallery:list': {
    req: z.object({ sort: z.enum(GALLERY_SORTS), search: z.string().max(40).optional() }),
    res: {} as { items: GalleryItem[]; error?: CloudError },
  },
  'gallery:like': { req: z.object({ id: z.uuid(), like: z.boolean() }), res: {} as CloudResult },
  'gallery:report': {
    req: z.object({ id: z.uuid(), reason: z.enum(REPORT_REASONS) }),
    res: {} as CloudResult,
  },
  'gallery:install': { req: z.object({ id: z.uuid() }), res: {} as CloudResult },
  'gallery:share': {
    req: z.object({ packId: animalSpecSchema.shape.species, author: z.string().trim().max(30) }),
    res: {} as CloudResult,
  },
  'gallery:delete': { req: z.object({ id: z.uuid() }), res: {} as CloudResult },
  'calendar:test': { req: none, res: {} as { ok: boolean; count: number } },
  'gift:open': { req: none, res: null as { points: number; streak: number } | null },
  'packs:import': { req: none, res: {} as { id: string | null; error?: string } },
  'packs:export': {
    req: z.object({ id: animalSpecSchema.shape.species }),
    res: null as string | null,
  },
  'packs:remove': { req: z.object({ id: animalSpecSchema.shape.species }), res: {} as AppState },
  'packs:list': { req: none, res: [] as AnimalPack[] },
  'overlay:get-display': { req: none, res: {} as OverlayDisplay },
  'world:get-entities': { req: none, res: [] as DisplayEntities[] },
  'world:get-platforms': { req: none, res: [] as Platform[] },
} as const;

export const DOCK_ACTIONS = ['toggle-control', 'toggle-pause', 'open-settings'] as const;
export type DockAction = (typeof DOCK_ACTIONS)[number];

export const sendChannels = {
  'dock:action': z.object({ action: z.enum(DOCK_ACTIONS) }),
  'log:write': logWriteSchema,
  'overlay:set-interactive': z.object({ interactive: z.boolean() }),
  'world:entities': worldEntitiesSchema,
  /** The user clicked (petted) an animal on the desktop. */
  'care:petted': z.object({ id: animalSpecSchema.shape.id }),
  /** Something fun happened on the desktop (counted for quests and achievements). */
  'progress:fun': z.object({ kind: z.enum(FUN_EVENTS) }),
  /** An animal walked off the edge of its monitor (multi-monitor roaming). */
  'animal:cross': z.object({ id: animalSpecSchema.shape.id, side: z.enum(['left', 'right']) }),
  /** The overlay's photo (PNG data URL), answering 'photo:snap'. */
  'photo:data': z.object({ dataUrl: z.string().max(12_000_000) }),
} as const;

export interface EventPayloads {
  'log:entries': LogEntry[];
  'log:cleared': undefined;
  'app:state': AppState;
  'overlay:display': OverlayDisplay;
  'world:entities': DisplayEntities[];
  /** Walkable surfaces (icons, window tops) on this overlay's monitor, local DIP. */
  'world:platforms': Platform[];
  /** Cursor position in the overlay's local DIP coordinates (hover fallback). */
  'overlay:cursor': { x: number; y: number };
  /** Every animal shows this bubble (water reminder, focus break…). */
  'world:say': { icon: 'water' | 'coffee' | 'heart' | 'party' };
  /** A Windows notification popped up (nothing about it is known or sent). */
  'world:notice': Record<string, never>;
  /** Bell + a sign with the reminder text, held by one animal for a minute. */
  'world:reminder': { text: string };
  /** Typing level 0..2 (only how often keys are pressed, never which). */
  'world:typing': { level: 0 | 1 | 2 };
  /** Files went to the recycle bin (only the count changed; no names). */
  'world:trash': Record<string, never>;
  /** Packs were added or removed: fetch packs:list again. */
  'packs:changed': undefined;
  /** Asks the overlay for a photo of its animals. */
  'photo:snap': undefined;
  /** Asks the control window to switch to a tab (e.g. from the quick dock). */
  'ui:navigate': { tab: string };
}

export type InvokeChannel = keyof typeof invokeChannels;
export type SendChannel = keyof typeof sendChannels;
export type EventChannel = keyof EventPayloads;

export type InvokeReq<C extends InvokeChannel> = z.infer<(typeof invokeChannels)[C]['req']>;
export type InvokeRes<C extends InvokeChannel> = (typeof invokeChannels)[C]['res'];
export type SendPayload<C extends SendChannel> = z.infer<(typeof sendChannels)[C]>;

export { SURFACES, type Surface } from './ipcSurfaces';
import type { SURFACES, Surface } from './ipcSurfaces';

/** The typed API a preload exposes as `window.deskpaws`. */
export interface BridgeApi<S extends Surface> {
  invoke<C extends (typeof SURFACES)[S]['invoke'][number]>(
    channel: C,
    ...args: InvokeReq<C> extends undefined ? [] : [InvokeReq<C>]
  ): Promise<InvokeRes<C>>;
  send<C extends (typeof SURFACES)[S]['send'][number]>(channel: C, payload: SendPayload<C>): void;
  on<C extends (typeof SURFACES)[S]['events'][number]>(
    channel: C,
    listener: (payload: EventPayloads[C]) => void,
  ): () => void;
}

/** Re-exported so callers do not need to know where it lives. */
export { overlayDisplaySchema };
