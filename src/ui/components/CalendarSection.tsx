import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CALENDAR_LEADS, type Prefs } from '@core/prefs';
import { bridge } from '../bridge';
import { useUi } from '../store';

/** Meeting heads-up from a private iCal link (Google / Outlook calendar). */
export function CalendarSection({ prefs }: { prefs: Prefs }) {
  const { t } = useTranslation();
  const setApp = useUi((s) => s.setApp);
  const [url, setUrl] = useState(prefs.calendarUrl);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (patch: Partial<Prefs>): Promise<void> =>
    bridge.invoke('settings:set', patch).then(setApp);
  const valid = url === '' || /^(https|webcal):\/\/\S+$/i.test(url.trim());
  const save = (): void => {
    if (!valid) return setMsg({ ok: false, text: t('calendar.badLink') });
    setMsg(null);
    void set({ calendarUrl: url.trim() }).then(() => {
      if (!url.trim()) return;
      void bridge
        .invoke('calendar:test')
        .then((r) =>
          setMsg(
            r.ok
              ? { ok: true, text: t('calendar.ok', { n: r.count }) }
              : { ok: false, text: t('calendar.fail') },
          ),
        );
    });
  };
  return (
    <>
      <h3>{t('calendar.title')}</h3>
      <p className="muted small">{t('calendar.hint')}</p>
      <div className="account">
        <input
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={t('calendar.placeholder')}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        <div className="account-actions">
          <label className="small">
            {t('calendar.lead')}{' '}
            <select
              value={prefs.calendarLead}
              onChange={(e) =>
                void set({ calendarLead: Number(e.target.value) as Prefs['calendarLead'] })
              }
            >
              {CALENDAR_LEADS.map((m) => (
                <option key={m} value={m}>
                  {t('calendar.minutes', { n: m })}
                </option>
              ))}
            </select>
          </label>
          <label className="small">
            <input
              type="checkbox"
              checked={prefs.calendarTitles}
              onChange={(e) => void set({ calendarTitles: e.target.checked })}
            />{' '}
            {t('calendar.titles')}
          </label>
          {prefs.calendarUrl && (
            <button
              className="link-btn small"
              onClick={() => {
                setUrl('');
                setMsg(null);
                void set({ calendarUrl: '' });
              }}
            >
              {t('calendar.remove')}
            </button>
          )}
        </div>
        {msg && <p className={`small ${msg.ok ? 'ok' : 'err'}`}>{msg.text}</p>}
      </div>
    </>
  );
}
