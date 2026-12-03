import i18next, { type i18n } from 'i18next';
import tr from './locales/tr.json';
import en from './locales/en.json';
import de from './locales/de.json';
import es from './locales/es.json';

/**
 * Adding a language = adding a JSON file here (and to SUPPORTED_LANGUAGES).
 * A unit test makes sure every locale has exactly the same key set as Turkish.
 */
export const RESOURCES = { tr, en, de, es } as const;
export type Language = keyof typeof RESOURCES;
export const SUPPORTED_LANGUAGES = Object.keys(RESOURCES) as Language[];
export const DEFAULT_LANGUAGE: Language = 'tr';

export function createI18n(lng: Language = DEFAULT_LANGUAGE): i18n {
  const inst = i18next.createInstance();
  void inst.init({
    lng,
    fallbackLng: DEFAULT_LANGUAGE,
    resources: Object.fromEntries(
      Object.entries(RESOURCES).map(([k, v]) => [k, { translation: v }]),
    ),
    interpolation: { escapeValue: false },
    initAsync: false,
    returnNull: false,
  });
  return inst;
}

/** Flattens nested keys: { a: { b: 'x' } } → ['a.b']. Used by tests and tooling. */
export function flattenKeys(obj: unknown, prefix = ''): string[] {
  if (obj === null || typeof obj !== 'object') return [prefix];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    flattenKeys(v, prefix ? `${prefix}.${k}` : k),
  );
}
