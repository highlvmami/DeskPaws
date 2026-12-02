import type { BridgeApi, DockAction } from '@core/ipc';
import { rasterize } from '@core/pixelArt';
import { createI18n } from '@core/i18n';
import { ICONS, type IconName } from './icons';

const bridge = window.deskpaws as BridgeApi<'dock'>;
const i18n = createI18n();
const dock = document.getElementById('dock')!;

const urlCache = new Map<IconName, string>();
function iconUrl(name: IconName): string {
  let url = urlCache.get(name);
  if (!url) {
    const { width, height, data } = rasterize(ICONS[name], 2);
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    c.getContext('2d')!.putImageData(
      new ImageData(new Uint8ClampedArray(data), width, height),
      0,
      0,
    );
    url = c.toDataURL('image/png');
    urlCache.set(name, url);
  }
  return url;
}

function button(action: DockAction): {
  el: HTMLButtonElement;
  set(icon: IconName, label: string): void;
} {
  const el = document.createElement('button');
  const icon = document.createElement('span');
  icon.className = 'icon';
  el.append(icon);
  el.addEventListener('click', () => bridge.send('dock:action', { action }));
  dock.append(el);
  return {
    el,
    set(name, label) {
      const url = `url(${iconUrl(name)})`;
      icon.style.setProperty('-webkit-mask-image', url);
      icon.style.setProperty('mask-image', url);
      el.title = label;
      el.setAttribute('aria-label', label);
    },
  };
}

const home = button('toggle-control');
const pause = button('toggle-pause');
const settings = button('open-settings');
let lang = '';
function render(paused: boolean, language = lang): void {
  if (language && language !== lang) {
    lang = language;
    void i18n.changeLanguage(language);
  }
  home.set('paw', i18n.t('dock.control'));
  settings.set('gear', i18n.t('dock.settings'));
  pause.set(paused ? 'play' : 'pause', paused ? i18n.t('tray.resume') : i18n.t('tray.pause'));
}

void bridge.invoke('app:get-state').then((s) => render(s.paused, s.prefs.language));
bridge.on('app:state', (s) => render(s.paused, s.prefs.language));
