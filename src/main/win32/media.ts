/**
 * Two coarse signals for the animals, read in the Win32 worker:
 *   - audioPeak(): the current output level (0..1) of the default speakers, via Core Audio's
 *     IAudioMeterInformation. Only a single number is read; no audio is captured or stored.
 *   - toastVisible(): whether a Windows notification toast is on screen right now. Only the
 *     host window's class, owner process name and size are checked; its content is never read.
 */
import koffi from 'koffi';

const ole32 = koffi.load('ole32.dll');
const user32 = koffi.load('user32.dll');
const kernel32 = koffi.load('kernel32.dll');
const dwmapi = koffi.load('dwmapi.dll');

const CoInitializeEx = ole32.func('long __stdcall CoInitializeEx(void *reserved, uint32_t coinit)');
const CoCreateInstance = ole32.func(
  'long __stdcall CoCreateInstance(uint8_t *clsid, void *outer, uint32_t ctx, uint8_t *iid, _Out_ void **out)',
);

// COM methods, called through the object's vtable.
const Release = koffi.proto('uint32_t __stdcall MediaRelease(void *self)');
const GetDefaultAudioEndpoint = koffi.proto(
  'long __stdcall MediaGetDefaultAudioEndpoint(void *self, int flow, int role, _Out_ void **dev)',
);
const Activate = koffi.proto(
  'long __stdcall MediaActivate(void *self, uint8_t *iid, uint32_t ctx, void *params, _Out_ void **out)',
);
const GetPeakValue = koffi.proto('long __stdcall MediaGetPeakValue(void *self, _Out_ float *peak)');

function guid(s: string): Buffer {
  const h = s.replace(/-/g, '');
  const b = Buffer.alloc(16);
  b.writeUInt32LE(parseInt(h.slice(0, 8), 16), 0);
  b.writeUInt16LE(parseInt(h.slice(8, 12), 16), 4);
  b.writeUInt16LE(parseInt(h.slice(12, 16), 16), 6);
  Buffer.from(h.slice(16), 'hex').copy(b, 8);
  return b;
}
const CLSID_MMDeviceEnumerator = guid('BCDE0395-E52F-467C-8E3D-C4579291692E');
const IID_IMMDeviceEnumerator = guid('A95664D2-9614-4F35-A746-DE8DB63617E6');
const IID_IAudioMeterInformation = guid('C02216F6-8C67-4B5B-9D00-D008E73E0064');
const CLSCTX_ALL = 0x17;
const E_RENDER = 0;
const E_MULTIMEDIA = 1;

function method(obj: unknown, index: number): unknown {
  const vtbl = koffi.decode(obj, 'void *');
  return (koffi.decode(vtbl, koffi.array('void *', index + 1)) as unknown[])[index];
}
const release = (obj: unknown): void => {
  if (obj) koffi.call(method(obj, 2), Release, obj);
};

let comReady = false;
let enumerator: unknown = null;
let meter: unknown = null;
let meterAt = 0;

/** Default speakers can change (headphones plugged in): re-open the meter now and then. */
function openMeter(): void {
  if (!comReady) {
    CoInitializeEx(null, 0); // COINIT_MULTITHREADED; S_FALSE when already initialised is fine
    comReady = true;
  }
  if (!enumerator) {
    const out = [null];
    const hr = CoCreateInstance(
      CLSID_MMDeviceEnumerator,
      null,
      CLSCTX_ALL,
      IID_IMMDeviceEnumerator,
      out,
    ) as number;
    if (hr < 0 || !out[0])
      throw new Error(`MMDeviceEnumerator failed (0x${(hr >>> 0).toString(16)})`);
    enumerator = out[0];
  }
  release(meter);
  meter = null;
  const dev = [null];
  const hr = koffi.call(
    method(enumerator, 4),
    GetDefaultAudioEndpoint,
    enumerator,
    E_RENDER,
    E_MULTIMEDIA,
    dev,
  ) as number;
  if (hr < 0 || !dev[0]) return; // no speakers at all: stay silent
  try {
    const out = [null];
    const hr2 = koffi.call(
      method(dev[0], 3),
      Activate,
      dev[0],
      IID_IAudioMeterInformation,
      CLSCTX_ALL,
      null,
      out,
    ) as number;
    if (hr2 >= 0 && out[0]) meter = out[0];
  } finally {
    release(dev[0]);
  }
}

export function audioPeak(): number {
  const now = Date.now();
  if (!meter || now - meterAt > 10_000) {
    meterAt = now;
    openMeter();
  }
  if (!meter) return 0;
  const peak = [0];
  const hr = koffi.call(method(meter, 3), GetPeakValue, meter, peak) as number;
  if (hr < 0) {
    release(meter);
    meter = null;
    return 0;
  }
  return peak[0] ?? 0;
}

// ---- Notification toasts ---------------------------------------------------------------------
koffi.proto('bool __stdcall MediaEnumProc(void *hwnd, intptr_t lParam)');
const EnumWindows = user32.func('bool __stdcall EnumWindows(MediaEnumProc *cb, intptr_t lParam)');
const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(void *hwnd)');
const GetClassNameW = user32.func(
  'int __stdcall GetClassNameW(void *hwnd, _Out_ uint8_t *buf, int max)',
);
const GetWindowThreadProcessId = user32.func(
  'uint32_t __stdcall GetWindowThreadProcessId(void *hwnd, _Out_ uint32_t *pid)',
);
const GetWindowRect = user32.func('bool __stdcall GetWindowRect(void *hwnd, _Out_ uint8_t *rect)');
const MonitorFromWindow = user32.func('void * __stdcall MonitorFromWindow(void *hwnd, uint32_t f)');
const GetMonitorInfoW = user32.func(
  'bool __stdcall GetMonitorInfoW(void *mon, _Inout_ uint8_t *info)',
);
const DwmGetWindowAttribute = dwmapi.func(
  'long __stdcall DwmGetWindowAttribute(void *hwnd, uint32_t attr, _Out_ uint8_t *pv, uint32_t cb)',
);
const OpenProcess = kernel32.func(
  'void * __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)',
);
const CloseHandle = kernel32.func('bool __stdcall CloseHandle(void *h)');
const QueryFullProcessImageNameW = kernel32.func(
  'bool __stdcall QueryFullProcessImageNameW(void *h, uint32_t flags, _Out_ uint8_t *buf, _Inout_ uint32_t *size)',
);

const exeCache = new Map<number, string>();
function exeName(pid: number): string {
  const hit = exeCache.get(pid);
  if (hit !== undefined) return hit;
  let name = '';
  const h = OpenProcess(0x1000, false, pid); // PROCESS_QUERY_LIMITED_INFORMATION
  if (h) {
    try {
      const buf = Buffer.alloc(1040);
      const size = [520];
      if (QueryFullProcessImageNameW(h, 0, buf, size))
        name = (
          buf
            .toString('utf16le', 0, size[0]! * 2)
            .split('\\')
            .pop() ?? ''
        ).toLowerCase();
    } finally {
      CloseHandle(h);
    }
  }
  if (exeCache.size > 200) exeCache.clear();
  exeCache.set(pid, name);
  return name;
}

function rectOf(h: unknown): { l: number; t: number; r: number; b: number } | null {
  const buf = Buffer.alloc(16);
  if (!GetWindowRect(h, buf)) return null;
  return {
    l: buf.readInt32LE(0),
    t: buf.readInt32LE(4),
    r: buf.readInt32LE(8),
    b: buf.readInt32LE(12),
  };
}

/** Work area of the window's monitor (physical pixels). */
function workArea(h: unknown): { l: number; t: number; r: number; b: number } | null {
  const mon = MonitorFromWindow(h, 2);
  if (!mon) return null;
  const info = Buffer.alloc(40);
  info.writeUInt32LE(40, 0);
  if (!GetMonitorInfoW(mon, info)) return null;
  return {
    l: info.readInt32LE(20),
    t: info.readInt32LE(24),
    r: info.readInt32LE(28),
    b: info.readInt32LE(32),
  };
}

/** Toast popups: a small uncloaked CoreWindow of the shell, in the bottom-right corner. */
export function toastVisible(): boolean {
  let found = false;
  EnumWindows((h: unknown) => {
    try {
      if (!IsWindowVisible(h)) return true;
      const cls = Buffer.alloc(128);
      const n = GetClassNameW(h, cls, 64) as number;
      if (cls.toString('utf16le', 0, n * 2) !== 'Windows.UI.Core.CoreWindow') return true;
      const cloak = Buffer.alloc(4);
      if (DwmGetWindowAttribute(h, 14, cloak, 4) === 0 && cloak.readUInt32LE(0) !== 0) return true;
      const r = rectOf(h);
      const wa = workArea(h);
      if (!r || !wa) return true;
      const w = r.r - r.l;
      const ht = r.b - r.t;
      const waW = wa.r - wa.l;
      const waH = wa.b - wa.t;
      // Toasts are narrow and short; the notification centre and quick settings are tall.
      if (w <= 0 || ht <= 0 || w > waW * 0.4 || ht > waH * 0.35) return true;
      if (r.r < wa.r - waW * 0.15 || r.b < wa.b - waH * 0.4) return true;
      const pid = [0];
      GetWindowThreadProcessId(h, pid);
      if (exeName(pid[0]!) !== 'shellexperiencehost.exe') return true;
      found = true;
      return false;
    } catch {
      return true;
    }
  }, 0);
  return found;
}

// ---- Typing (counts only) ----------------------------------------------------------------------
const GetLastInputInfo = user32.func('bool __stdcall GetLastInputInfo(_Inout_ uint8_t *info)');
const GetCursorPos = user32.func('bool __stdcall GetCursorPos(_Out_ uint8_t *pt)');
let lastInput = -1;
let lastCursor = '';

/**
 * True when there was new input since the last call while the pointer did not move: almost
 * always a key press. Which key, or what was typed, is never known.
 */
export function keyboardTick(): boolean {
  const info = Buffer.alloc(8);
  info.writeUInt32LE(8, 0);
  if (!GetLastInputInfo(info)) return false;
  const t = info.readUInt32LE(4);
  const pt = Buffer.alloc(8);
  GetCursorPos(pt);
  const cursor = pt.toString('hex');
  const key = lastInput >= 0 && t !== lastInput && cursor === lastCursor;
  lastInput = t;
  lastCursor = cursor;
  return key;
}

// ---- Recycle bin (item count only) --------------------------------------------------------------
const shell32 = koffi.load('shell32.dll');
const SHQueryRecycleBinW = shell32.func(
  'long __stdcall SHQueryRecycleBinW(str16 root, _Inout_ uint8_t *info)',
);

/** Number of items in all recycle bins, or -1 if unknown. File names are never read. */
export function recycleCount(): number {
  // SHQUERYRBINFO is 24 bytes on 64-bit Windows (cbSize, padding, i64Size, i64NumItems).
  const info = Buffer.alloc(24);
  info.writeUInt32LE(24, 0);
  if ((SHQueryRecycleBinW(null, info) as number) !== 0) return -1;
  return Number(info.readBigInt64LE(16));
}
