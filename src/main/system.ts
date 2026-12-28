import { cpus } from 'node:os';
import { powerMonitor } from 'electron';
import { FOCUS_OFF, isNight, nextBusy, type FocusState, type SystemStatus } from '@core/system';
import { createLogger } from './logger';
import { appState } from './state';
import { t } from './i18n';
import { track } from './progress';
import { workMinutes } from '@core/fun';

/**
 * Watches battery, CPU load and the clock; runs the water reminder and the focus timer.
 * Only coarse numbers are read (total CPU %, on battery or not). Nothing is stored or sent.
 */
const log = createLogger('system');

type Say = (icon: 'water' | 'coffee' | 'heart') => void;
type Notice = (text: string) => void;

function setSystem(patch: Partial<SystemStatus>): void {
  const cur = appState.get().system;
  const next = { ...cur, ...patch };
  if ((Object.keys(patch) as (keyof SystemStatus)[]).some((k) => cur[k] !== next[k]))
    appState.update({ system: next });
}

// ---- CPU -------------------------------------------------------------------------------------
let lastCpu = cpus().map((c) => c.times);
const samples: number[] = [];
function sampleCpu(): void {
  const now = cpus().map((c) => c.times);
  let idle = 0;
  let total = 0;
  now.forEach((c, i) => {
    const p = lastCpu[i];
    if (!p) return;
    const d = (k: keyof typeof c): number => c[k] - p[k];
    const all = d('user') + d('nice') + d('sys') + d('idle') + d('irq');
    total += all;
    idle += d('idle');
  });
  lastCpu = now;
  if (total <= 0) return;
  samples.push(1 - idle / total);
  if (samples.length > 6) samples.shift();
  const busy = nextBusy(appState.get().system.busy, samples);
  if (busy !== appState.get().system.busy)
    log.info(busy ? 'Computer is busy, animals keep quiet' : 'Computer is calm again');
  setSystem({ busy });
}

// ---- Music -----------------------------------------------------------------------------------
/** From the Win32 worker: sound is (not) playing. Only this yes/no is ever known. */
export function setMusic(music: boolean): void {
  if (music !== appState.get().system.music)
    log.info(music ? 'Music on, animals dance' : 'Music stopped');
  setSystem({ music });
}

// ---- Focus (Pomodoro) ------------------------------------------------------------------------
let focusTimer: NodeJS.Timeout | null = null;
let say: Say = () => undefined;
let notice: Notice = () => undefined;

function setFocus(f: FocusState): void {
  if (focusTimer) clearTimeout(focusTimer);
  focusTimer = null;
  appState.update({ focus: f });
  if (f.endsAt) focusTimer = setTimeout(phaseEnded, Math.max(0, f.endsAt - Date.now()));
}

function phaseEnded(): void {
  const f = appState.get().focus;
  const { breakMin } = appState.get().prefs;
  if (f.phase === 'focus') {
    log.success(`Focus round ${f.rounds + 1} done, time for a break`);
    say('coffee');
    track({ type: 'focus' });
    notice(t('notify.focusDone', { min: breakMin }));
    setFocus({ phase: 'break', endsAt: Date.now() + breakMin * 60_000, rounds: f.rounds + 1 });
  } else if (f.phase === 'break') {
    log.info('Break over');
    say('heart');
    notice(t('notify.breakDone'));
    setFocus({ ...FOCUS_OFF, rounds: f.rounds });
  }
}

export function toggleFocus(): void {
  const f = appState.get().focus;
  const { focusMin } = appState.get().prefs;
  if (f.phase === 'off') {
    log.info(`Focus started (${focusMin} min)`);
    setFocus({ phase: 'focus', endsAt: Date.now() + focusMin * 60_000, rounds: f.rounds });
  } else {
    log.info('Focus stopped');
    setFocus({ ...FOCUS_OFF, rounds: f.rounds });
  }
}

// ---- Long work without a break ---------------------------------------------------------------
let worked = 0;
function breakCheck(): void {
  const s = appState.get();
  const every = s.prefs.breakEvery;
  if (!every || s.paused || s.focus.phase !== 'off') {
    worked = 0;
    return;
  }
  const r = workMinutes(worked, powerMonitor.getSystemIdleTime(), every);
  worked = r.minutes;
  if (!r.remind) return;
  log.info(`Worked ${every} min without a break`);
  say('coffee');
  notice(t('notify.takeBreak', { min: every }));
}

// ---- Water reminder --------------------------------------------------------------------------
let lastWater = Date.now();
function waterCheck(): void {
  const every = appState.get().prefs.water;
  const s = appState.get();
  if (!every || s.paused || s.system.locked || s.focus.phase === 'focus') return;
  if (Date.now() - lastWater < every * 60_000) return;
  lastWater = Date.now();
  log.info('Water reminder');
  say('water');
  track({ type: 'water' });
}

export function startSystemWatch(opts: { say: Say; notice: Notice }): void {
  say = opts.say;
  notice = opts.notice;
  const battery = (): void => setSystem({ onBattery: powerMonitor.isOnBatteryPower() });
  battery();
  powerMonitor.on('on-battery', battery);
  powerMonitor.on('on-ac', battery);
  const lock = (locked: boolean): void => {
    if (locked === appState.get().system.locked) return;
    log.info(locked ? 'Screen locked, animals rest' : 'Screen unlocked, animals are back');
    setSystem({ locked });
  };
  powerMonitor.on('lock-screen', () => lock(true));
  powerMonitor.on('unlock-screen', () => lock(false));
  // The unlock event can get lost around sleep: never leave the animals hidden because of it.
  setInterval(() => {
    if (appState.get().system.locked && powerMonitor.getSystemIdleState(60) !== 'locked')
      lock(false);
  }, 5_000).unref();
  // After sleep the CPU deltas and timers are stale.
  powerMonitor.on('resume', () => {
    lastCpu = cpus().map((c) => c.times);
    samples.length = 0;
    lastWater = Date.now();
    worked = 0;
  });
  const night = (): void =>
    setSystem({
      night: isNight(new Date(), appState.get().prefs.nightFrom, appState.get().prefs.nightTo),
    });
  night();
  appState.onChange(night);
  setInterval(sampleCpu, 5_000).unref();
  setInterval(() => {
    night();
    waterCheck();
    breakCheck();
  }, 60_000).unref();
}
