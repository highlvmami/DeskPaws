/**
 * Win32 worker (runs in an Electron utilityProcess, never in the main process): watches the
 * desktop and reports what animals can stand on:
 *   - visible top-level windows, top-most first (EnumWindows order), with their frame rects
 *   - desktop icon rects (read from explorer's SysListView32 via a remote buffer)
 * Coordinates are physical screen pixels; the main process converts them to DIP.
 * If anything here crashes, only this process dies and the main process restarts it.
 * Nothing about window titles or file names is kept or sent: only rectangles.
 */
import koffi from 'koffi';
import { nextPlaying } from '@core/system';
import { typingLevel } from '@core/fun';
import { audioPeak, keyboardTick, recycleCount, toastVisible } from './media';

type Rect = { x: number; y: number; width: number; height: number };
type Out =
  | {
      type: 'surfaces';
      windows: { id: string; rect: Rect }[];
      icons: { id: string; rect: Rect }[];
      /** Monitors (physical pixels) completely filled by a full-screen window. */
      full: Rect[];
    }
  | { type: 'media'; playing: boolean }
  | { type: 'toast' }
  | { type: 'trash' }
  | { type: 'typing'; level: 0 | 1 | 2 }
  | { type: 'log'; level: 'info' | 'warn' | 'error'; message: string; detail?: string };

type Port = { postMessage(m: Out): void; on(e: string, f: (m: { data: unknown }) => void): void };
/** `--once` (plain node, used by CI): scan once, print the result as JSON and exit. */
const ONCE = process.argv.includes('--once');
const port: Port =
  (process as unknown as { parentPort?: Port }).parentPort ??
  ({
    postMessage: (m: Out) => process.stdout.write(`${JSON.stringify(m)}\n`),
    on: () => undefined,
  } as Port);
const send = (m: Out): void => port.postMessage(m);
const log = (level: 'info' | 'warn' | 'error', message: string, detail?: string): void =>
  send({ type: 'log', level, message, detail });

const user32 = koffi.load('user32.dll');
const kernel32 = koffi.load('kernel32.dll');
const dwmapi = koffi.load('dwmapi.dll');

// Named types used by the declarations below (registered by name in koffi).
koffi.pointer('HWND', koffi.opaque());
koffi.pointer('HANDLE', koffi.opaque());
koffi.proto('bool __stdcall EnumWindowsProc(HWND hwnd, intptr_t lParam)');

const EnumWindows = user32.func('bool __stdcall EnumWindows(EnumWindowsProc *cb, intptr_t lParam)');
const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(HWND hwnd)');
const IsIconic = user32.func('bool __stdcall IsIconic(HWND hwnd)');
const GetWindowLongPtrW = user32.func('intptr_t __stdcall GetWindowLongPtrW(HWND hwnd, int index)');
const GetWindowTextLengthW = user32.func('int __stdcall GetWindowTextLengthW(HWND hwnd)');
const GetClassNameW = user32.func(
  'int __stdcall GetClassNameW(HWND hwnd, _Out_ uint8_t *buf, int max)',
);
const GetWindowThreadProcessId = user32.func(
  'uint32_t __stdcall GetWindowThreadProcessId(HWND hwnd, _Out_ uint32_t *pid)',
);
const GetWindowRect = user32.func('bool __stdcall GetWindowRect(HWND hwnd, _Out_ uint8_t *rect)');
const FindWindowW = user32.func('HWND __stdcall FindWindowW(str16 cls, str16 name)');
const FindWindowExW = user32.func(
  'HWND __stdcall FindWindowExW(HWND parent, HWND after, str16 cls, str16 name)',
);
const SendMessageW = user32.func(
  'intptr_t __stdcall SendMessageW(HWND hwnd, uint32_t msg, uintptr_t wParam, intptr_t lParam)',
);
const ClientToScreen = user32.func('bool __stdcall ClientToScreen(HWND hwnd, _Inout_ uint8_t *pt)');
const GetAsyncKeyState = user32.func('int16_t __stdcall GetAsyncKeyState(int key)');
const MonitorFromWindow = user32.func(
  'HANDLE __stdcall MonitorFromWindow(HWND hwnd, uint32_t flags)',
);
const GetMonitorInfoW = user32.func(
  'bool __stdcall GetMonitorInfoW(HANDLE monitor, _Inout_ uint8_t *info)',
);
const GetWindow = user32.func('HWND __stdcall GetWindow(HWND hwnd, uint32_t cmd)');

const OpenProcess = kernel32.func(
  'HANDLE __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)',
);
const CloseHandle = kernel32.func('bool __stdcall CloseHandle(HANDLE h)');
const VirtualAllocEx = kernel32.func(
  'void * __stdcall VirtualAllocEx(HANDLE h, void *addr, size_t size, uint32_t type, uint32_t protect)',
);
const VirtualFreeEx = kernel32.func(
  'bool __stdcall VirtualFreeEx(HANDLE h, void *addr, size_t size, uint32_t type)',
);
const WriteProcessMemory = kernel32.func(
  'bool __stdcall WriteProcessMemory(HANDLE h, void *addr, uint8_t *buf, size_t size, void *written)',
);
const ReadProcessMemory = kernel32.func(
  'bool __stdcall ReadProcessMemory(HANDLE h, void *addr, _Out_ uint8_t *buf, size_t size, void *read)',
);
const DwmGetWindowAttribute = dwmapi.func(
  'long __stdcall DwmGetWindowAttribute(HWND hwnd, uint32_t attr, _Out_ uint8_t *pv, uint32_t cb)',
);

const GWL_STYLE = -16;
const WS_CAPTION = 0xc00000n;
const MONITOR_DEFAULTTONEAREST = 2;
const VK_LBUTTON = 1;
const GWL_EXSTYLE = -20;
const WS_EX_TOOLWINDOW = 0x80n;
const WS_EX_APPWINDOW = 0x40000n;
const WS_EX_NOACTIVATE = 0x8000000n;
const GW_OWNER = 4;
const DWMWA_EXTENDED_FRAME_BOUNDS = 9;
const DWMWA_CLOAKED = 14;
const LVM_GETITEMCOUNT = 0x1004;
const LVM_GETITEMRECT = 0x100e;
const LVIR_ICON = 1;
const PROCESS_ACCESS = 0x0008 | 0x0010 | 0x0020 | 0x0400;
const MEM_COMMIT_RESERVE = 0x3000;
const MEM_RELEASE = 0x8000;
const PAGE_READWRITE = 0x04;

const SKIP_CLASSES = new Set([
  'Progman',
  'WorkerW',
  'Shell_TrayWnd',
  'Shell_SecondaryTrayWnd',
  'Windows.UI.Core.CoreWindow',
  'NotifyIconOverflowWindow',
  'TopLevelWindowForOverflowXamlIsland',
  'XamlExplorerHostIslandWindow',
]);

/** Our own windows (overlays, dock, control) belong to the main process. */
let ownPid = process.ppid;
/** Our own windows animals may stand on (the control window), by handle. */
let standable = new Set<string>();

const idOf = (h: unknown): string => String(koffi.address(h));

function className(h: unknown): string {
  const buf = Buffer.alloc(512);
  const n = GetClassNameW(h, buf, 256) as number;
  return buf.toString('utf16le', 0, n * 2);
}

function readRect(buf: Buffer): Rect {
  const left = buf.readInt32LE(0);
  const top = buf.readInt32LE(4);
  return { x: left, y: top, width: buf.readInt32LE(8) - left, height: buf.readInt32LE(12) - top };
}

const rectBuf = Buffer.alloc(16);
function frameRect(h: unknown): Rect | null {
  const buf = rectBuf;
  if (DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS, buf, 16) === 0) return readRect(buf);
  return GetWindowRect(h, buf) ? readRect(buf) : null;
}

function cloaked(h: unknown): boolean {
  const buf = Buffer.alloc(4);
  return DwmGetWindowAttribute(h, DWMWA_CLOAKED, buf, 4) === 0 && buf.readUInt32LE(0) !== 0;
}

type Entry = { id: string; rect: Rect; h: unknown };

/** Full scan: every window an animal could stand on, top-most first, with its handle. */
function listWindowEntries(): Entry[] {
  const out: Entry[] = [];
  EnumWindows((h: unknown) => {
    try {
      if (!IsWindowVisible(h) || IsIconic(h) || cloaked(h)) return true;
      const pid = [0];
      GetWindowThreadProcessId(h, pid);
      if (pid[0] === process.pid || (pid[0] === ownPid && !standable.has(idOf(h)))) return true;
      const ex = BigInt(GetWindowLongPtrW(h, GWL_EXSTYLE) as number | bigint);
      const tool = (ex & WS_EX_TOOLWINDOW) !== 0n && (ex & WS_EX_APPWINDOW) === 0n;
      if (tool || (ex & WS_EX_NOACTIVATE) !== 0n) return true;
      if (GetWindow(h, GW_OWNER) && (ex & WS_EX_APPWINDOW) === 0n) {
        // Owned popups (menus, tooltips) are short-lived; dialogs still count if titled.
        if ((GetWindowTextLengthW(h) as number) === 0) return true;
      }
      if ((GetWindowTextLengthW(h) as number) === 0) return true;
      if (SKIP_CLASSES.has(className(h))) return true;
      const r = frameRect(h);
      if (!r || r.width < 80 || r.height < 40) return true;
      out.push({ id: idOf(h), rect: { ...r }, h });
    } catch {
      /* one odd window must not stop the scan */
    }
    return true;
  }, 0);
  return out;
}

/**
 * Monitors whose top-most window is a full-screen one (game, video, slide show). A maximized
 * window with a title bar does not count, even when the taskbar hides itself.
 */
function fullscreenMonitors(entries: Entry[]): Rect[] {
  const seen = new Set<string>();
  const out: Rect[] = [];
  for (const e of entries) {
    const mon = MonitorFromWindow(e.h, MONITOR_DEFAULTTONEAREST);
    if (!mon) continue;
    const info = Buffer.alloc(40);
    info.writeUInt32LE(40, 0);
    if (!GetMonitorInfoW(mon, info)) continue;
    const m = readRect(info.subarray(4, 20));
    const r = e.rect;
    // Small windows on top (a chat, a floating player) do not decide.
    if (r.width * r.height < (m.width * m.height) / 2) continue;
    const key = idOf(mon);
    if (seen.has(key)) continue;
    seen.add(key);
    const covers =
      r.x <= m.x &&
      r.y <= m.y &&
      r.x + r.width >= m.x + m.width &&
      r.y + r.height >= m.y + m.height;
    const style = BigInt(GetWindowLongPtrW(e.h, GWL_STYLE) as number | bigint);
    if (covers && (style & WS_CAPTION) !== WS_CAPTION) out.push(m);
  }
  return out;
}

let full: Rect[] = [];
let cache: Entry[] = [];
let fullAt = 0;
const FULL_MS = 250;

/**
 * Cheap refresh of the known windows (just their rectangles). Returns null when the set of
 * windows may have changed (one closed, minimised or hidden) so a full scan is needed.
 */
function fastWindows(): { id: string; rect: Rect }[] | null {
  const out: { id: string; rect: Rect }[] = [];
  for (const c of cache) {
    if (!IsWindowVisible(c.h) || IsIconic(c.h)) return null;
    const r = frameRect(c.h);
    if (!r || r.width < 80 || r.height < 40) return null;
    out.push({ id: c.id, rect: { ...r } });
  }
  return out;
}

function listWindows(now: number): { id: string; rect: Rect }[] {
  const quick = now - fullAt < FULL_MS ? fastWindows() : null;
  if (quick) return quick;
  cache = listWindowEntries();
  full = fullscreenMonitors(cache);
  fullAt = now;
  return cache.map((c) => ({ id: c.id, rect: c.rect }));
}

// ---- Desktop icons ------------------------------------------------------------------------
function desktopListView(): unknown | null {
  const progman = FindWindowW('Progman', null);
  let defView = progman ? FindWindowExW(progman, null, 'SHELLDLL_DefView', null) : null;
  if (!defView) {
    // With a slideshow wallpaper (or after Win+Tab) the view lives under a WorkerW.
    let w: unknown = null;
    for (let i = 0; i < 64; i++) {
      w = FindWindowExW(null, w, 'WorkerW', null);
      if (!w) break;
      defView = FindWindowExW(w, null, 'SHELLDLL_DefView', null);
      if (defView) break;
    }
  }
  if (!defView) return null;
  return FindWindowExW(defView, null, 'SysListView32', null) || null;
}

function listIcons(): { id: string; rect: Rect }[] {
  const lv = desktopListView();
  if (!lv || !IsWindowVisible(lv)) return [];
  const count = Math.min(Number(SendMessageW(lv, LVM_GETITEMCOUNT, 0, 0)), 400);
  if (count <= 0) return [];
  const pid = [0];
  GetWindowThreadProcessId(lv, pid);
  const proc = OpenProcess(PROCESS_ACCESS, false, pid[0]!);
  if (!proc) throw new Error('OpenProcess(explorer) failed');
  const remote = VirtualAllocEx(proc, null, 16, MEM_COMMIT_RESERVE, PAGE_READWRITE);
  const out: { id: string; rect: Rect }[] = [];
  try {
    if (!remote) throw new Error('VirtualAllocEx failed');
    const origin = Buffer.alloc(8);
    ClientToScreen(lv, origin);
    const ox = origin.readInt32LE(0);
    const oy = origin.readInt32LE(4);
    const buf = Buffer.alloc(16);
    const lparam = koffi.address(remote);
    for (let i = 0; i < count; i++) {
      buf.fill(0);
      buf.writeInt32LE(LVIR_ICON, 0);
      if (!WriteProcessMemory(proc, remote, buf, 16, null)) continue;
      if (!SendMessageW(lv, LVM_GETITEMRECT, i, lparam)) continue;
      if (!ReadProcessMemory(proc, remote, buf, 16, null)) continue;
      const r = readRect(buf);
      if (r.width <= 0 || r.height <= 0) continue;
      out.push({ id: String(i), rect: { ...r, x: r.x + ox, y: r.y + oy } });
    }
  } finally {
    if (remote) VirtualFreeEx(proc, remote, 0, MEM_RELEASE);
    CloseHandle(proc);
  }
  return out;
}

// ---- Loop ---------------------------------------------------------------------------------
let icons: { id: string; rect: Rect }[] = [];
let iconsAt = 0;
let iconErrors = 0;
let last = '';
/** What the main process needs right now; everything else stays switched off. */
const need = { scan: true, music: true, notifications: true, typing: true };
/** Nothing moves: a slow look is enough. A held mouse button may be the start of a drag. */
const IDLE_MS = 50;
const BUTTON_MS = 8;
/** While a window is being dragged, scan about once per frame so animals ride along smoothly. */
const MOVING_MS = 4;
const MOVING_GRACE_MS = 500;
const ICON_MS = 2000;
let movedAt = 0;

/** Returns true when something changed (a window moved, opened or closed). */
function tick(): boolean {
  const now = Date.now();
  if (iconErrors < 5 && now - iconsAt > ICON_MS) {
    iconsAt = now;
    try {
      icons = listIcons();
      iconErrors = 0;
    } catch (e) {
      iconErrors++;
      icons = [];
      if (iconErrors === 5) log('warn', 'Desktop icons unavailable; using windows only', String(e));
    }
  }
  const windows = listWindows(now);
  const msg: Out = { type: 'surfaces', windows, icons, full };
  const key = JSON.stringify(msg);
  if (key === last) return false;
  last = key;
  send(msg);
  return true;
}

// ---- Music and notifications ----------------------------------------------------------------
// Only "sound is playing" (yes/no) and "a toast appeared" leave this process.
const peaks: number[] = [];
let playing = false;
let audioErrors = 0;
let toast = false;
let toastErrors = 0;

function mediaTick(): void {
  if (need.music && audioErrors < 5) {
    try {
      peaks.push(audioPeak());
      if (peaks.length > 12) peaks.shift();
      audioErrors = 0;
      const next = nextPlaying(playing, peaks);
      if (next !== playing) send({ type: 'media', playing: (playing = next) });
    } catch (e) {
      if (++audioErrors === 5) log('warn', 'Speaker level unavailable; no dancing', String(e));
    }
  }
  if (need.notifications && toastErrors < 5) {
    try {
      const now = toastVisible();
      if (now && !toast) send({ type: 'toast' });
      toast = now;
      toastErrors = 0;
    } catch (e) {
      if (++toastErrors === 5) log('warn', 'Notification watch unavailable', String(e));
    }
  }
}

// Typing: how often keys are pressed (never which). Recycle bin: only its item count.
const keys: number[] = [];
let typing: 0 | 1 | 2 = 0;
let keyErrors = 0;
let bin = -1;
let binErrors = 0;
let binAt = 0;

function inputTick(): void {
  const now = Date.now();
  if (need.typing && keyErrors < 5) {
    try {
      if (keyboardTick()) keys.push(now);
      while (keys.length && now - keys[0]! > 3000) keys.shift();
      const level = typingLevel(keys, now);
      if (level !== typing) send({ type: 'typing', level: (typing = level) });
      keyErrors = 0;
    } catch (e) {
      if (++keyErrors === 5) log('warn', 'Typing watch unavailable', String(e));
    }
  }
  if (need.notifications && binErrors < 5 && now - binAt > 3000) {
    binAt = now;
    try {
      const n = recycleCount();
      if (n > bin && bin >= 0) send({ type: 'trash' });
      bin = n;
      binErrors = 0;
    } catch (e) {
      if (++binErrors === 5) log('warn', 'Recycle bin watch unavailable', String(e));
    }
  }
}

function setNeed(next: typeof need): void {
  const resume = next.scan && !need.scan;
  if (!next.music && need.music) {
    peaks.length = 0;
    if (playing) send({ type: 'media', playing: (playing = false) });
  }
  if (!next.typing && need.typing) {
    keys.length = 0;
    if (typing) send({ type: 'typing', level: (typing = 0) });
  }
  // Files deleted or notices shown while nobody watched are old news.
  if (next.notifications && !need.notifications) {
    bin = -1;
    toast = true;
  }
  Object.assign(need, next);
  schedule();
  if (resume) {
    last = '';
    fullAt = 0;
    scanLoop();
  }
}

port.on('message', (e) => {
  const m = e.data as { type?: string; ownPid?: number; allow?: unknown; need?: unknown };
  if (m?.type === 'hello' && typeof m.ownPid === 'number') ownPid = m.ownPid;
  if (m?.type === 'own' && Array.isArray(m.allow))
    standable = new Set(m.allow.filter((x): x is string => typeof x === 'string'));
  if (m?.type === 'need' && m.need && typeof m.need === 'object') setNeed(m.need as typeof need);
});

if (ONCE) {
  tick();
  try {
    send({
      type: 'log',
      level: 'info',
      message: `peak ${audioPeak()}, toast ${toastVisible()}, bin ${recycleCount()}, key ${keyboardTick()}`,
    });
  } catch (e) {
    log('error', 'Media probe failed', e instanceof Error ? e.stack : String(e));
    process.exit(1);
  }
  process.exit(0);
}

log('info', 'Win32 worker started');
let scanTimer: NodeJS.Timeout | null = null;
function scanLoop(): void {
  if (scanTimer) clearTimeout(scanTimer);
  scanTimer = null;
  if (!need.scan) return;
  let button = false;
  try {
    if (tick()) movedAt = Date.now();
    button = ((GetAsyncKeyState(VK_LBUTTON) as number) & 0x8000) !== 0;
  } catch (e) {
    log('error', 'Win32 scan failed', e instanceof Error ? e.stack : String(e));
  }
  const moving = Date.now() - movedAt < MOVING_GRACE_MS;
  scanTimer = setTimeout(scanLoop, moving ? MOVING_MS : button ? BUTTON_MS : IDLE_MS);
}

/** Runs the media and input timers only while something they watch is wanted. */
let mediaTimer: NodeJS.Timeout | null = null;
let inputTimer: NodeJS.Timeout | null = null;
function schedule(): void {
  const media = need.music || need.notifications;
  if (media && !mediaTimer) mediaTimer = setInterval(mediaTick, 250);
  if (!media && mediaTimer) {
    clearInterval(mediaTimer);
    mediaTimer = null;
  }
  const input = need.typing || need.notifications;
  if (input && !inputTimer) inputTimer = setInterval(inputTick, 100);
  if (!input && inputTimer) {
    clearInterval(inputTimer);
    inputTimer = null;
  }
}
scanLoop();
schedule();
