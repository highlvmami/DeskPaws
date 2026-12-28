/**
 * Kept free of runtime imports (no zod) so sandboxed preloads can bundle it cheaply.
 */
import type { EventChannel, InvokeChannel, SendChannel } from './ipc';

/** Which channels each window type may use. Preloads enforce this allow-list. */
export const SURFACES = {
  control: {
    invoke: [
      'app:get-state',
      'app:set-paused',
      'app:set-pet-size',
      'app:set-auto-update',
      'update:check',
      'update:install',
      'app:quit',
      'app:memory',
      'animals:add',
      'animals:remove',
      'animals:customize',
      'care:act',
      'settings:set',
      'settings:reset',
      'focus:toggle',
      'shop:buy',
      'notes:set',
      'gift:open',
      'calendar:test',
      'account:status',
      'account:delete',
      'weather:search',
      'account:sign-up',
      'account:sign-in',
      'account:sign-out',
      'account:backup',
      'account:restore',
      'gallery:list',
      'gallery:like',
      'gallery:report',
      'gallery:install',
      'gallery:share',
      'gallery:delete',
      'card:save',
      'photo:take',
      'photos:list',
      'photos:delete',
      'photos:open',
      'packs:list',
      'packs:import',
      'packs:export',
      'packs:remove',
      'log:history',
      'log:clear',
      'log:export',
      'log:open-folder',
      'clipboard:write-text',
      'world:get-entities',
    ],
    send: ['log:write'],
    events: [
      'log:entries',
      'log:cleared',
      'app:state',
      'world:entities',
      'ui:navigate',
      'packs:changed',
    ],
  },
  overlay: {
    invoke: ['app:get-state', 'overlay:get-display', 'packs:list', 'world:get-platforms'],
    send: [
      'log:write',
      'overlay:set-interactive',
      'world:entities',
      'care:petted',
      'photo:data',
      'animal:cross',
      'progress:fun',
    ],
    events: [
      'app:state',
      'overlay:display',
      'world:platforms',
      'overlay:cursor',
      'world:say',
      'world:notice',
      'world:reminder',
      'world:typing',
      'world:trash',
      'photo:snap',
      'packs:changed',
    ],
  },
  /** Small vertical quick menu in the bottom-right corner. */
  dock: {
    invoke: ['app:get-state'],
    send: ['log:write', 'dock:action'],
    events: ['app:state'],
  },
} as const satisfies Record<
  string,
  {
    invoke: readonly InvokeChannel[];
    send: readonly SendChannel[];
    events: readonly EventChannel[];
  }
>;

export type Surface = keyof typeof SURFACES;
