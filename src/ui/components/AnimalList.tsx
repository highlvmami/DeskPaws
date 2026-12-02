import { useTranslation } from 'react-i18next';
import { MAX_ANIMALS } from '@core/ipc';
import { useUi } from '../store';
import { AnimalCard } from './AnimalCard';
import { AnimalPicker } from './AnimalPicker';

export function AnimalList() {
  const { t } = useTranslation();
  const displays = useUi((s) => s.displays);
  const count = useUi((s) => s.app?.animals.length ?? 0);
  const picking = useUi((s) => s.picking);
  const setPicking = useUi((s) => s.setPicking);
  const all = displays.flatMap((d) => d.entities.map((e) => ({ ...e, displayId: d.displayId })));

  return (
    <aside className="panel left" aria-label={t('animals.title')}>
      <div className="panel-head">
        <h2>{t('animals.title')}</h2>
        <span className="muted small">{t('animals.count', { count, limit: MAX_ANIMALS })}</span>
      </div>
      {picking ? (
        <AnimalPicker onClose={() => setPicking(false)} />
      ) : (
        <button
          className="btn btn-primary wide"
          disabled={count >= MAX_ANIMALS}
          onClick={() => setPicking(true)}
        >
          {t('animals.add')}
        </button>
      )}
      <div className="cards">
        {all.length === 0 && <p className="muted">{t('animals.empty')}</p>}
        {all.map((e) => (
          <AnimalCard key={e.id} entity={e} displayId={e.displayId} />
        ))}
      </div>
    </aside>
  );
}
