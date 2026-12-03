import { useTranslation } from 'react-i18next';
import { useUi } from '../store';
import { RELEASE_NOTES } from '../releaseNotes';

export function ChangesTab() {
  const { t } = useTranslation();
  const version = useUi((s) => s.app?.version);
  const language = useUi((s) => s.language);
  return (
    <div className="changes">
      {RELEASE_NOTES.map((n) => (
        <section key={n.version}>
          <h3>
            v{n.version}
            <span className="date">{n.date}</span>
            {n.version === version && <span className="badge">{t('changes.current')}</span>}
          </h3>
          <ul>
            {(language === 'tr' ? n.tr : n.en).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
