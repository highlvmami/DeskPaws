import type { WebContents } from 'electron';
import { isTrustedUrl } from '../rendererUrl';
import { createLogger } from '../logger';

const log = createLogger('window');

/** No remote content: block navigation, new windows and webviews. */
export function hardenWebContents(wc: WebContents): void {
  wc.setWindowOpenHandler(({ url }) => {
    log.warn('Blocked window.open', url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    if (!isTrustedUrl(url)) {
      e.preventDefault();
      log.warn('Blocked navigation', url);
    }
  });
  wc.on('will-attach-webview', (e) => {
    e.preventDefault();
    log.warn('Blocked <webview>');
  });
  wc.on('render-process-gone', (_e, details) => {
    log.error(`Renderer gone: ${details.reason}`, `exitCode=${details.exitCode}`);
  });
}
