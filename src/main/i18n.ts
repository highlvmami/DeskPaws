import type { i18n } from 'i18next';
import { createI18n, type Language } from '@core/i18n';

/** Main-process translator (tray menu, dialogs). Language persistence arrives in Stage 7. */
let inst: i18n = createI18n();

export function setMainLanguage(lng: Language): void {
  inst = createI18n(lng);
}

export const t = (key: string, opts: Record<string, unknown> = {}): string => inst.t(key, opts);
