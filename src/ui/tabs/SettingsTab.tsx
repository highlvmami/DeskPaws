import { useState, type ReactNode } from 'react';
import { CityField } from '../components/CityField';
import { ShortcutKeys } from '../components/ShortcutKeys';
import { AccountSection } from '../components/AccountSection';
import { CalendarSection } from '../components/CalendarSection';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, type Language } from '@core/i18n';
import { PET_SIZES, type PetSize } from '@core/pack';
import {
  ACTIVITY,
  DEFAULT_PREFS,
  FOCUS_OPTIONS,
  PAUSE_OPTIONS,
  THEMES,
  WATER_OPTIONS,
  BREAK_OPTIONS,
  WEATHER_OPTIONS,
  type Prefs,
} from '@core/prefs';
import { bridge } from '../bridge';
import { useUi } from '../store';

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { id: T; text: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={value === o.id}
            className={value === o.id ? 'active' : ''}
            onClick={() => onChange(o.id)}
          >
            {o.text}
          </button>
        ))}
      </div>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: ReactNode;
}) {
  return (
    <>
      <label className="field">
        <span>{label}</span>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      </label>
      {hint && <p className="muted small hint">{hint}</p>}
    </>
  );
}

const LANGUAGE_NAMES: Record<Language, string> = {
  tr: 'Türkçe',
  en: 'English',
  de: 'Deutsch',
  es: 'Español',
};

export function SettingsTab() {
  const { t } = useTranslation();
  const { app, setApp } = useUi();
  const prefs: Prefs = app?.prefs ?? DEFAULT_PREFS;
  const size = app?.petSize ?? 'classic';
  const [checked, setChecked] = useState<string | null>(null);
  const set = (patch: Partial<Prefs>): void => {
    void bridge.invoke('settings:set', patch).then(setApp);
  };
  const checkNow = (): void => {
    void bridge.invoke('update:check').then(({ ok, version }) => {
      setChecked(
        !ok
          ? t('settings.checkFailed')
          : version
            ? t('header.update', { version })
            : t('settings.upToDate'),
      );
      void bridge.invoke('app:get-state').then(setApp);
    });
  };
  const setSize = (next: PetSize): void => {
    void bridge.invoke('app:set-pet-size', { size: next }).then(setApp);
  };
  const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);
  return (
    <div className="settings">
      <h3>{t('settings.general')}</h3>
      <label className="field">
        <span>{t('settings.language')}</span>
        <select
          value={prefs.language}
          onChange={(e) => set({ language: e.target.value as Language })}
        >
          {SUPPORTED_LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {LANGUAGE_NAMES[l]}
            </option>
          ))}
        </select>
      </label>
      <Segmented
        label={t('settings.theme')}
        value={prefs.theme}
        options={THEMES.map((id) => ({ id, text: t(`settings.theme${cap(id)}`) }))}
        onChange={(theme) => set({ theme })}
      />
      <Toggle
        label={t('settings.startWithWindows')}
        checked={prefs.startWithWindows}
        onChange={(v) => set({ startWithWindows: v })}
      />

      <AccountSection />

      <h3>{t('settings.animals')}</h3>
      <Segmented
        label={t('settings.size')}
        value={size}
        options={PET_SIZES.map((id) => ({
          id,
          text: t(id === 'classic' ? 'settings.sizeClassic' : 'settings.sizeMini'),
        }))}
        onChange={setSize}
      />
      <Segmented
        label={t('settings.activity')}
        value={prefs.activity}
        options={ACTIVITY.map((id) => ({ id, text: t(`settings.activity${cap(id)}`) }))}
        onChange={(activity) => set({ activity })}
      />
      <label className="field">
        <span>{t('settings.weather')}</span>
        <select
          value={prefs.weather}
          onChange={(e) => set({ weather: e.target.value as Prefs['weather'] })}
        >
          {WEATHER_OPTIONS.map((w) => (
            <option key={w} value={w}>
              {t(`settings.weather${w[0]!.toUpperCase()}${w.slice(1)}`)}
            </option>
          ))}
        </select>
      </label>
      {prefs.weather === 'real' && <CityField prefs={prefs} />}
      <Toggle
        label={t('settings.climb')}
        checked={prefs.climb}
        onChange={(v) => set({ climb: v })}
      />
      <Toggle
        label={t('settings.social')}
        checked={prefs.social}
        onChange={(v) => set({ social: v })}
      />
      <Toggle
        label={t('settings.bubbles')}
        checked={prefs.bubbles}
        onChange={(v) => set({ bubbles: v })}
      />
      <Toggle
        label={t('settings.music')}
        checked={prefs.music}
        onChange={(v) => set({ music: v })}
      />
      <Toggle
        label={t('settings.notifications')}
        checked={prefs.notifications}
        onChange={(v) => set({ notifications: v })}
        hint={t('settings.reactionsHint')}
      />

      <h3>{t('settings.fun')}</h3>
      <Toggle
        label={t('settings.chase')}
        checked={prefs.chase}
        onChange={(v) => set({ chase: v })}
      />
      <Toggle
        label={t('settings.tricks')}
        checked={prefs.tricks}
        onChange={(v) => set({ tricks: v })}
      />
      <Toggle
        label={t('settings.hourly')}
        checked={prefs.hourly}
        onChange={(v) => set({ hourly: v })}
      />
      <Toggle
        label={t('settings.typing')}
        checked={prefs.typing}
        onChange={(v) => set({ typing: v })}
        hint={t('settings.typingHint')}
      />
      <Toggle label={t('settings.sky')} checked={prefs.sky} onChange={(v) => set({ sky: v })} />
      <Toggle label={t('settings.roam')} checked={prefs.roam} onChange={(v) => set({ roam: v })} />
      <label className="field">
        <span>{t('settings.birthday')}</span>
        <input
          type="date"
          value={
            prefs.birthday.length > 5
              ? prefs.birthday
              : prefs.birthday
                ? `2000-${prefs.birthday}`
                : ''
          }
          onChange={(e) => set({ birthday: e.target.value })}
        />
      </label>
      <p className="muted small hint">{t('settings.birthdayHint')}</p>

      <h3>{t('settings.care')}</h3>
      <Toggle
        label={t('settings.careDecay')}
        checked={prefs.careDecay}
        onChange={(v) => set({ careDecay: v })}
        hint={t('settings.careDecayHint')}
      />

      <CalendarSection prefs={prefs} />

      <h3>{t('settings.health')}</h3>
      <label className="field">
        <span>{t('settings.water')}</span>
        <select
          value={prefs.water}
          onChange={(e) => set({ water: Number(e.target.value) as Prefs['water'] })}
        >
          {WATER_OPTIONS.map((m) => (
            <option key={m} value={m}>
              {m ? t('settings.waterEvery', { min: m }) : t('settings.waterOff')}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{t('settings.breakEvery')}</span>
        <select
          value={prefs.breakEvery}
          onChange={(e) => set({ breakEvery: Number(e.target.value) as Prefs['breakEvery'] })}
        >
          {BREAK_OPTIONS.map((m) => (
            <option key={m} value={m}>
              {m ? t('settings.breakAfter', { min: m }) : t('settings.breakOff')}
            </option>
          ))}
        </select>
      </label>
      <Toggle
        label={t('settings.nightMode')}
        checked={prefs.nightMode}
        onChange={(v) => set({ nightMode: v })}
      />
      {prefs.nightMode && (
        <div className="field">
          <span>{t('settings.nightHours')}</span>
          <span>
            {(['nightFrom', 'nightTo'] as const).map((k, i) => (
              <span key={k}>
                {i > 0 && ' – '}
                <select
                  value={prefs[k]}
                  aria-label={t(`settings.${k}`)}
                  onChange={(e) => set({ [k]: Number(e.target.value) })}
                >
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
              </span>
            ))}
          </span>
        </div>
      )}
      <Toggle
        label={t('settings.hideFullscreen')}
        checked={prefs.hideFullscreen}
        onChange={(v) => set({ hideFullscreen: v })}
        hint={t('settings.hideFullscreenHint')}
      />
      <Toggle
        label={t('settings.quietWhenBusy')}
        checked={prefs.quietWhenBusy}
        onChange={(v) => set({ quietWhenBusy: v })}
      />
      <Toggle
        label={t('settings.sounds')}
        checked={prefs.sounds}
        onChange={(v) => set({ sounds: v })}
        hint={t('settings.soundsHint')}
      />
      <Toggle
        label={t('settings.batterySaver')}
        checked={prefs.batterySaver}
        onChange={(v) => set({ batterySaver: v })}
        hint={t('settings.batterySaverHint')}
      />
      <label className="field">
        <span>{t('settings.focusMin')}</span>
        <select
          value={prefs.focusMin}
          onChange={(e) => set({ focusMin: Number(e.target.value) as Prefs['focusMin'] })}
        >
          {FOCUS_OPTIONS.map((m) => (
            <option key={m} value={m}>
              {t('settings.minutes', { min: m })}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{t('settings.breakMin')}</span>
        <select
          value={prefs.breakMin}
          onChange={(e) => set({ breakMin: Number(e.target.value) as Prefs['breakMin'] })}
        >
          {PAUSE_OPTIONS.map((m) => (
            <option key={m} value={m}>
              {t('settings.minutes', { min: m })}
            </option>
          ))}
        </select>
      </label>
      <p className="muted small">{t('settings.focusHint')}</p>

      <h3>{t('settings.shortcuts')}</h3>
      <Toggle
        label={t('settings.shortcuts')}
        checked={prefs.shortcuts}
        onChange={(v) => set({ shortcuts: v })}
      />
      <ShortcutKeys prefs={prefs} />

      <h3>{t('settings.updates')}</h3>
      <Toggle
        label={t('settings.checkUpdates')}
        checked={app?.autoUpdate ?? true}
        onChange={(v) => void bridge.invoke('app:set-auto-update', { enabled: v }).then(setApp)}
      />
      <div className="field">
        <span className="muted small">
          v{app?.version} {checked ? `· ${checked}` : ''}
        </span>
        {app?.update ? (
          <button className="btn btn-primary" onClick={() => void bridge.invoke('update:install')}>
            ⬆ {t('header.update', { version: app.update })}
          </button>
        ) : (
          <button className="btn" onClick={checkNow}>
            {t('settings.checkNow')}
          </button>
        )}
      </div>
      <div>
        <button
          className="link-btn small"
          onClick={() => void bridge.invoke('settings:reset').then(setApp)}
        >
          {t('settings.reset')}
        </button>{' '}
        <button className="link-btn small" onClick={() => set({ tourDone: false })}>
          {t('settings.tourAgain')}
        </button>
      </div>
      <div>
        <button className="btn" onClick={() => void bridge.invoke('app:quit')}>
          ⏻ {t('settings.quit')}
        </button>
        <p className="muted small">{t('settings.quitHint')}</p>
      </div>
    </div>
  );
}
