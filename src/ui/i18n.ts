import { initReactI18next } from 'react-i18next';
import { createI18n } from '@core/i18n';

/** One i18next instance for the UI; switching language re-renders without restart. */
export const i18n = createI18n();
void i18n.use(initReactI18next).init();
