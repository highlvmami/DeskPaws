import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnimalPack } from '@core/pack';
import { frameArt } from '@core/packArt';
import { rasterize } from '@core/pixelArt';
import { bridge } from '../bridge';
import { useUi } from '../store';

function PackThumb({ pack }: { pack: AnimalPack }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const first = pack.sprites.animations.idle?.frames[0];
    if (!c || !first) return;
    const r = rasterize(frameArt(pack, pack.manifest.variants[0]!.id, first), 2);
    c.width = r.width;
    c.height = r.height;
    c.getContext('2d')!.putImageData(
      new ImageData(new Uint8ClampedArray(r.data), r.width, r.height),
      0,
      0,
    );
  }, [pack]);
  return <canvas ref={ref} className="pixel" aria-hidden="true" />;
}

export function PacksTab() {
  const { t, i18n } = useTranslation();
  const packs = useUi((s) => s.packs);
  const setApp = useUi((s) => s.setApp);
  const [note, setNote] = useState<string | null>(null);
  const lang = i18n.language === 'en' ? 'en' : 'tr';
  const doImport = (): void => {
    setNote(null);
    void bridge.invoke('packs:import').then(({ id, error }) => {
      if (error) setNote(t('packs.importFailed', { error }));
      else if (id) setNote(t('packs.imported', { id }));
    });
  };
  return (
    <div className="packs">
      <div className="gallery-head">
        <button className="btn btn-primary" onClick={doImport}>
          ＋ {t('packs.import')}
        </button>
        <span className="muted small">{note ?? t('packs.hint')}</span>
      </div>
      <div className="pack-list">
        {packs.map((p) => (
          <div key={p.manifest.id} className="pack-row">
            <PackThumb pack={p} />
            <div className="pack-info">
              <strong>{p.manifest.name[lang]}</strong>
              <span className="muted small">
                {t('packs.variants', { count: p.manifest.variants.length })} ·{' '}
                {Object.keys(p.sprites.animations).length} {t('packs.animations')} ·{' '}
                {p.source === 'user' ? t('packs.user') : t('packs.builtin')}
              </span>
            </div>
            <div className="pack-actions">
              <button
                className="link-btn small"
                onClick={() =>
                  void bridge.invoke('packs:export', { id: p.manifest.id }).then((path) => {
                    if (path) setNote(t('packs.exported', { path }));
                  })
                }
              >
                {t('packs.export')}
              </button>
              {p.source === 'user' && (
                <button
                  className="link-btn small"
                  onClick={() =>
                    void bridge.invoke('packs:remove', { id: p.manifest.id }).then(setApp)
                  }
                >
                  {t('packs.remove')}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
