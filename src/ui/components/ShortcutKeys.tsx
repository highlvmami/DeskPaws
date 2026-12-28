import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  accelFrom,
  SHORTCUT_ACTIONS,
  shortcutKeys,
  type Prefs,
  type ShortcutAction,
} from '@core/prefs';
import { bridge } from '../bridge';
import { useUi } from '../store';

const keyLabel = (accel: string): string => accel.replace('CommandOrControl', 'Ctrl');
const TEXT: Record<ShortcutAction, string> = {
  'toggle-pause': 'settings.shortcutPause',
  'toggle-control': 'settings.shortcutControl',
  'feed-all': 'settings.shortcutFeed',
  'toggle-focus': 'settings.shortcutFocus',
  photo: 'settings.shortcutPhoto',
};

/** The global shortcuts; click one and press the new keys (Backspace: off, Esc: cancel). */
export function ShortcutKeys({ prefs }: { prefs: Prefs }) {
  const { t } = useTranslation();
  const taken = useUi((s) => s.app?.takenShortcuts) ?? [];
  const setApp = useUi((s) => s.setApp);
  const [editing, setEditing] = useState<ShortcutAction | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) return;
    const save = (accel: string): void => {
      setMsg(null);
      setEditing(null);
      void bridge
        .invoke('settings:set', { keys: { ...prefs.keys, [editing]: accel } })
        .then(setApp);
    };
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') return setEditing(null);
      if (e.key === 'Backspace') return save('');
      if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) return;
      const accel = accelFrom(e);
      if (!accel) return setMsg(t('settings.keyBad'));
      if (SHORTCUT_ACTIONS.some((a) => a !== editing && shortcutKeys(prefs, a) === accel))
        return setMsg(t('settings.keyUsed'));
      save(accel);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [editing, prefs, setApp, t]);

  return (
    <>
      <ul className="shortcuts muted small">
        {SHORTCUT_ACTIONS.map((a) => {
          const accel = shortcutKeys(prefs, a);
          return (
            <li key={a}>
              <button
                className="key-btn"
                disabled={!prefs.shortcuts}
                title={t('settings.keyChange')}
                onClick={() => {
                  setMsg(null);
                  setEditing(a);
                }}
                onBlur={() => setEditing(null)}
              >
                <kbd>
                  {editing === a
                    ? t('settings.keyPress')
                    : accel
                      ? keyLabel(accel)
                      : t('settings.keyOff')}
                </kbd>
              </button>{' '}
              {t(TEXT[a])}
              {taken.includes(a) && <span className="err"> · {t('settings.keyTaken')}</span>}
            </li>
          );
        })}
      </ul>
      <p className={`small ${msg ? 'err' : 'muted'}`}>
        {msg ?? t('settings.keyHint')}{' '}
        {Object.keys(prefs.keys).length > 0 && (
          <button
            className="link-btn small"
            onClick={() => void bridge.invoke('settings:set', { keys: {} }).then(setApp)}
          >
            {t('settings.keyReset')}
          </button>
        )}
      </p>
    </>
  );
}
