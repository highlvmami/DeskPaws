import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { City, Prefs } from '@core/prefs';
import { bridge } from '../bridge';
import { useUi } from '../store';

/** Picks the city whose real weather the animals live in. */
export function CityField({ prefs }: { prefs: Prefs }) {
  const { t } = useTranslation();
  const setApp = useUi((s) => s.setApp);
  const now = useUi((s) => s.app?.system.weather);
  const [text, setText] = useState('');
  const [found, setFound] = useState<City[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const search = (): void => {
    if (text.trim().length < 2) return;
    setMsg(null);
    void bridge.invoke('weather:search', { name: text }).then((list) => {
      setFound(list ?? []);
      if (!list) setMsg(t('settings.cityFail'));
      else if (!list.length) setMsg(t('settings.cityNone'));
    });
  };
  const pick = (city: City): void => {
    setFound([]);
    setText('');
    void bridge.invoke('settings:set', { city }).then(setApp);
  };
  return (
    <>
      <form
        className="field"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <span>
          {prefs.city
            ? now
              ? t('settings.cityNow', { city: prefs.city.name, temp: now.temp })
              : prefs.city.name
            : t('settings.city')}
        </span>
        <input
          type="text"
          value={text}
          maxLength={60}
          placeholder={t('settings.citySearch')}
          aria-label={t('settings.city')}
          onChange={(e) => setText(e.target.value)}
        />
      </form>
      {found.map((c) => (
        <button key={`${c.lat},${c.lon}`} className="btn small city" onClick={() => pick(c)}>
          {c.name}
        </button>
      ))}
      {msg && <p className="small err">{msg}</p>}
      <p className="muted small hint">{t('settings.cityHint')}</p>
    </>
  );
}
