import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ACCESSORY_ART } from '@core/accessories';
import { rasterize } from '@core/pixelArt';
import { EMPTY_PROGRESS, priceOf, SHOP } from '@core/progress';
import { bridge } from '../bridge';
import { useUi } from '../store';

function ItemArt({ item }: { item: keyof typeof ACCESSORY_ART }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const r = rasterize(ACCESSORY_ART[item], 5);
    c.width = r.width;
    c.height = r.height;
    c.getContext('2d')!.putImageData(
      new ImageData(new Uint8ClampedArray(r.data), r.width, r.height),
      0,
      0,
    );
  }, [item]);
  return <canvas ref={ref} className="pixel" aria-hidden="true" />;
}

export function StoreTab() {
  const { t } = useTranslation();
  const p = useUi((s) => s.app?.progress) ?? EMPTY_PROGRESS;
  const setApp = useUi((s) => s.setApp);
  return (
    <div className="store">
      <div className="store-head">
        <strong className="points">⭐ {t('progress.points', { count: p.points })}</strong>
        <span className="muted small">{t('progress.storeHint')}</span>
      </div>
      <div className="store-grid">
        {SHOP.map(({ item, season }) => {
          const owned = p.owned.includes(item);
          const price = priceOf(item);
          const free = price === 0;
          return (
            <div key={item} className={`store-item ${owned ? 'owned' : ''}`}>
              <ItemArt item={item} />
              <strong>{t(`accessory.${item}`)}</strong>
              {owned ? (
                <span className="small ok">✓ {t('progress.owned')}</span>
              ) : (
                <button
                  className="btn small"
                  disabled={p.points < price}
                  title={p.points < price ? t('progress.notEnough') : undefined}
                  onClick={() => void bridge.invoke('shop:buy', { item }).then(setApp)}
                >
                  {free
                    ? season
                      ? t('progress.seasonFree')
                      : t('progress.free')
                    : `${t('progress.buy')} · ⭐ ${price}`}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
