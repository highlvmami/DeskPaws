import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatLogLine, LOG_LEVELS, type LogEntry } from '@core/log';
import { filterLogs } from '@core/logFilter';
import { bridge, uiLog } from '../bridge';
import { useUi } from '../store';

const ROW_H = 24;
const OVERSCAN = 20;

function time(ts: number): string {
  const d = new Date(ts);
  const p = (n: number, w = 2): string => String(n).padStart(w, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
}

/** Stable colour per module tag so the same module always gets the same badge colour. */
function moduleHue(m: string): number {
  let h = 0;
  for (const c of m) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

function Row({ e, selected, onClick }: { e: LogEntry; selected: boolean; onClick(): void }) {
  return (
    <div
      className={`log-row lvl-${e.level} ${selected ? 'selected' : ''}`}
      style={{ height: ROW_H }}
      onClick={onClick}
      role="row"
      aria-selected={selected}
    >
      <span className="log-time">{time(e.ts)}</span>
      <span className={`log-level lvl-${e.level}`}>{e.level.toUpperCase()}</span>
      <span className="log-mod" style={{ ['--hue' as string]: moduleHue(e.module) }}>
        {e.module}
      </span>
      <span className="log-msg">
        {e.message}
        {e.detail ? <span className="log-more"> ⋯</span> : null}
      </span>
    </div>
  );
}

export function LogsTab() {
  const { t } = useTranslation();
  const s = useUi();
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewH, setViewH] = useState(400);
  const [toast, setToast] = useState<string | null>(null);

  const filtered = useMemo(() => filterLogs(s.logs, s.filters), [s.logs, s.filters]);
  const modules = useMemo(() => [...new Set(s.logs.map((e) => e.module))].sort(), [s.logs]);
  const selected = s.selectedLogId === null ? null : s.logs.find((e) => e.id === s.selectedLogId);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewH(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Auto-scroll to the newest line.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && s.autoscroll && !s.logsFrozen) el.scrollTop = el.scrollHeight;
  }, [filtered.length, s.autoscroll, s.logsFrozen]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const first = Math.max(0, Math.floor(scrollTop / ROW_H) - OVERSCAN);
  const last = Math.min(filtered.length, Math.ceil((scrollTop + viewH) / ROW_H) + OVERSCAN);

  const copy = async (): Promise<void> => {
    const text = filtered.map(formatLogLine).join('\n');
    await bridge.invoke('clipboard:write-text', { text });
    setToast(t('logs.copied', { count: filtered.length }));
  };
  /** One paste-able report for bug hunting: versions, settings (without private ones), logs. */
  const copyReport = async (): Promise<void> => {
    const st = await bridge.invoke('app:get-state');
    // Private settings (calendar link and titles, birthday) never go into a report.
    const prefs: Record<string, unknown> = { ...st.prefs };
    for (const k of ['calendarUrl', 'calendarTitles', 'birthday']) delete prefs[k];
    const memory = await bridge.invoke('app:memory');
    const recent = s.logs.slice(-300).map(formatLogLine);
    const text = [
      `DeskPaws ${st.version} on ${st.platform}`,
      `screen ${window.screen.width}x${window.screen.height} @${window.devicePixelRatio}x`,
      `animals: ${st.animals.map((a) => a.species).join(', ') || '-'}`,
      `focus: ${st.focus.phase}, paused: ${String(st.paused)}`,
      `memory: ${memory.reduce((n, m) => n + m.mb, 0)} MB (${memory.map((m) => `${m.name} ${m.mb}`).join(', ')})`,
      `settings: ${JSON.stringify(prefs)}`,
      '--- last log lines ---',
      ...recent,
    ].join('\n');
    await bridge.invoke('clipboard:write-text', { text });
    setToast(t('logs.reportCopied'));
  };
  const exportFile = async (): Promise<void> => {
    try {
      const res = await bridge.invoke('log:export');
      if (res) setToast(t('logs.exported', { path: res.path }));
    } catch (e) {
      uiLog('error', 'Log export failed', e);
    }
  };

  return (
    <div className="logs">
      <div className="logs-toolbar">
        <input
          className="input"
          type="search"
          placeholder={t('logs.search')}
          aria-label={t('logs.search')}
          value={s.filters.search}
          onChange={(e) => s.setSearch(e.target.value)}
        />
        <div className="chips" role="group" aria-label={t('logs.levels')}>
          {LOG_LEVELS.map((l) => (
            <button
              key={l}
              className={`chip lvl-${l} ${s.filters.levels[l] ? 'on' : ''}`}
              aria-pressed={s.filters.levels[l]}
              onClick={() => s.toggleLevel(l)}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="logs-toolbar">
        <div className="chips" role="group" aria-label={t('logs.modules')}>
          <button
            className={`chip ${s.filters.modules.length === 0 ? 'on' : ''}`}
            aria-pressed={s.filters.modules.length === 0}
            onClick={s.clearModuleFilter}
          >
            {t('logs.allModules')}
          </button>
          {modules.map((m) => (
            <button
              key={m}
              className={`chip mod ${s.filters.modules.includes(m) ? 'on' : ''}`}
              style={{ ['--hue' as string]: moduleHue(m) }}
              aria-pressed={s.filters.modules.includes(m)}
              onClick={() => s.toggleModule(m)}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      <div className="logs-toolbar actions">
        <label className="check">
          <input
            type="checkbox"
            checked={s.autoscroll}
            onChange={(e) => s.setAutoscroll(e.target.checked)}
          />
          {t('logs.autoscroll')}
        </label>
        <button
          className="btn"
          onClick={() => s.setFrozen(!s.logsFrozen)}
          aria-pressed={s.logsFrozen}
        >
          {s.logsFrozen ? `▶ ${t('logs.resume')}` : `❚❚ ${t('logs.pause')}`}
        </button>
        {s.logsFrozen && s.frozenBacklog.length > 0 && (
          <span className="badge badge-warn">
            {t('logs.newWhilePaused', { count: s.frozenBacklog.length })}
          </span>
        )}
        <span className="spacer" />
        <span className="muted small">
          {t('logs.shown', { shown: filtered.length, total: s.logs.length })}
        </span>
        <button className="btn" onClick={() => void copy()}>
          {t('logs.copy')}
        </button>
        <button className="btn" onClick={() => void copyReport()}>
          {t('logs.report')}
        </button>
        <button className="btn" onClick={() => void exportFile()}>
          {t('logs.export')}
        </button>
        <button className="btn" onClick={() => void bridge.invoke('log:open-folder')}>
          {t('logs.openFolder')}
        </button>
        <button className="btn btn-danger" onClick={() => void bridge.invoke('log:clear')}>
          {t('logs.clear')}
        </button>
      </div>

      <div
        className="log-list"
        ref={listRef}
        role="grid"
        aria-rowcount={filtered.length}
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          setScrollTop(el.scrollTop);
          const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < ROW_H * 2;
          if (s.autoscroll !== atBottom) s.setAutoscroll(atBottom);
        }}
      >
        {filtered.length === 0 ? (
          <p className="muted placeholder">{t('logs.empty')}</p>
        ) : (
          <div style={{ height: filtered.length * ROW_H, position: 'relative' }}>
            <div style={{ position: 'absolute', top: first * ROW_H, left: 0, right: 0 }}>
              {filtered.slice(first, last).map((e) => (
                <Row
                  key={e.id}
                  e={e}
                  selected={e.id === s.selectedLogId}
                  onClick={() => s.selectLog(e.id === s.selectedLogId ? null : e.id)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="log-detail" aria-live="polite">
        {selected ? (
          <>
            <div className="log-detail-head">
              <span className={`log-level lvl-${selected.level}`}>
                {selected.level.toUpperCase()}
              </span>
              <span className="log-mod" style={{ ['--hue' as string]: moduleHue(selected.module) }}>
                {selected.module}
              </span>
              <span className="muted small">
                {new Date(selected.ts).toLocaleString()} · {selected.origin} · #{selected.id}
              </span>
            </div>
            <div className="log-detail-msg">{selected.message}</div>
            <pre>{selected.detail ?? t('logs.noDetail')}</pre>
          </>
        ) : (
          <span className="muted small">{t('logs.selectHint')}</span>
        )}
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
