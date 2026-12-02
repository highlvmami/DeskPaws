import { describe, expect, it } from 'vitest';
import { invokeChannels, sendChannels, SURFACES } from '@core/ipc';

describe('IPC contract', () => {
  it('every surface only references declared channels', () => {
    for (const s of Object.values(SURFACES)) {
      for (const c of s.invoke) expect(invokeChannels).toHaveProperty(c);
      for (const c of s.send) expect(sendChannels).toHaveProperty(c);
    }
  });
  it('overlay cannot clear logs or touch the clipboard', () => {
    expect(SURFACES.overlay.invoke as readonly string[]).not.toContain('log:clear');
    expect(SURFACES.overlay.invoke as readonly string[]).not.toContain('clipboard:write-text');
  });
  it('validates payloads', () => {
    expect(sendChannels['overlay:set-interactive'].safeParse({ interactive: 'yes' }).success).toBe(
      false,
    );
    expect(invokeChannels['app:set-paused'].req.safeParse({ paused: true }).success).toBe(true);
    expect(invokeChannels['log:history'].req.safeParse(undefined).success).toBe(true);
    expect(invokeChannels['log:history'].req.safeParse({ evil: 1 }).success).toBe(false);
  });
});

describe('quick dock surface', () => {
  it('can only send dock actions and logs', () => {
    expect([...SURFACES.dock.send].sort()).toEqual(['dock:action', 'log:write']);
    expect(SURFACES.dock.invoke as readonly string[]).not.toContain('log:clear');
  });
  it('rejects unknown dock actions', () => {
    expect(sendChannels['dock:action'].safeParse({ action: 'toggle-pause' }).success).toBe(true);
    expect(sendChannels['dock:action'].safeParse({ action: 'rm -rf' }).success).toBe(false);
  });
});
