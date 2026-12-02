import { useTranslation } from 'react-i18next';

export function PlaceholderTab({ stage }: { stage: number }) {
  const { t } = useTranslation();
  return <p className="muted placeholder">{t('placeholder.stage', { stage })}</p>;
}
