/* global window */
/**
 * Opens the real app the way a user would and checks that it lives: every window loads, an
 * animal moves in, the control window can be closed and opened again, a crashed overlay comes
 * back, and it quits cleanly. Used by the release workflow (Windows) before anything is
 * published.
 *
 *   node scripts/smoke.mjs <DeskPaws.exe>     packaged app
 *   node scripts/smoke.mjs                    built app in ./out with the local Electron
 *
 * Needs playwright-core (`npm install --no-save playwright-core`).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { _electron } = require(process.env.PLAYWRIGHT ?? 'playwright-core');
const exe = process.argv[2] ? resolve(process.argv[2]) : require('electron');
const profile = mkdtempSync(join(tmpdir(), 'deskpaws-smoke-'));
const args = [`--user-data-dir=${profile}`];
if (!process.argv[2]) args.unshift(resolve('.'));
if (process.platform === 'linux') args.push('--no-sandbox');

const errors = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) errors.push(what);
};
const until = async (fn, ms = 20_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await Promise.resolve()
      .then(fn)
      .catch(() => null);
    if (v) return v;
    await new Promise((r) => setTimeout(r, 200));
  }
  return null;
};

const app = await _electron.launch({ executablePath: exe, args, timeout: 60_000 });
const proc = app.process();
const page = (name) => app.windows().find((w) => !w.isClosed() && w.url().includes(`/${name}/`));
const watch = (w) => w.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
app.windows().forEach(watch);
app.on('window', watch);
try {
  for (const name of ['overlay', 'dock', 'ui'])
    check(await until(() => page(name)), `${name} window opens`);
  const ui = page('ui');
  const invoke = (w, channel, arg) =>
    w.evaluate(([c, a]) => window.deskpaws.invoke(c, a), [channel, arg]);
  check(
    await until(async () =>
      (await invoke(ui, 'world:get-entities')).some((d) => d.entities.length === 1),
    ),
    'the first animal lives on the desktop',
  );
  const state = await invoke(ui, 'app:get-state');
  console.log(`     v${state.version}, ${state.animals[0]?.species}`);
  await new Promise((r) => setTimeout(r, 5000));
  const memory = await invoke(ui, 'app:memory');
  const total = (list) => list.reduce((n, m) => n + m.mb, 0);
  console.log(
    `     memory ${total(memory)} MB: ${memory.map((m) => `${m.name} ${m.mb}`).join(', ')}`,
  );
  const bad = (await invoke(ui, 'log:history')).filter((l) => l.level === 'error');
  check(bad.length === 0, `no errors in the log${bad.map((l) => `\n     ${l.message}`).join('')}`);

  // Online service, so only reported: an outage there must not block a release.
  const cities = await invoke(ui, 'weather:search', { name: 'Ankara' });
  console.log(`     city search: ${cities ? cities.map((c) => c.name).join(' | ') : 'no answer'}`);
  if (cities?.[0]) {
    await invoke(ui, 'settings:set', { weather: 'real', city: cities[0] });
    const w = await until(async () => (await invoke(ui, 'app:get-state')).system.weather, 10_000);
    console.log(`     weather there: ${w ? `${w.sky}, ${w.temp}°C` : 'no answer'}`);
  }

  // Closing the control window frees its process; opening it again rebuilds it.
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()
      .find((w) => w.webContents.getURL().includes('/ui/'))
      .close();
  });
  check(await until(() => !page('ui')), 'the control window closes');
  const left = await app.evaluate(({ app: a }) =>
    a.getAppMetrics().reduce((n, m) => n + (m.memory.privateBytes ?? m.memory.workingSetSize), 0),
  );
  console.log(`     memory with the panel closed: ${Math.round(left / 1024)} MB`);
  await page('dock').evaluate(() =>
    window.deskpaws.send('dock:action', { action: 'toggle-control' }),
  );
  const again = await until(() => page('ui'));
  check(again, 'the control window opens again');

  // A crashed overlay must come back with its animal.
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()
      .find((w) => w.webContents.getURL().includes('/overlay/'))
      .webContents.forcefullyCrashRenderer();
  });
  await new Promise((r) => setTimeout(r, 2500));
  check(
    await until(async () => {
      const w = page('ui');
      const now = await invoke(w, 'world:get-entities');
      const live = await app.evaluate(
        ({ BrowserWindow }) =>
          BrowserWindow.getAllWindows().filter(
            (x) => x.webContents.getURL().includes('/overlay/') && !x.webContents.isCrashed(),
          ).length,
      );
      return live > 0 && now.some((d) => d.entities.length === 1);
    }),
    'a crashed overlay comes back',
  );

  const gone = new Promise((r) => proc.once('exit', () => r(true)));
  await invoke(page('ui'), 'app:quit').catch(() => undefined);
  check(
    await Promise.race([gone, new Promise((r) => setTimeout(() => r(false), 10_000))]),
    'quits completely from the settings button',
  );
} catch (e) {
  errors.push(String(e?.stack ?? e));
} finally {
  if (proc.exitCode === null) proc.kill();
  await new Promise((r) => setTimeout(r, 500));
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
if (errors.length) {
  console.error(`\nSmoke test failed:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log('\nSmoke test passed');
process.exit(0);
