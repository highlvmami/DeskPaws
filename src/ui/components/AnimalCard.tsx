import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { EntitySnapshot } from '@core/ipc';
import type { AnimalPack } from '@core/pack';
import { frameArt, frameIdFor } from '@core/packArt';
import { rasterize } from '@core/pixelArt';
import { bridge } from '../bridge';
import { useUi } from '../store';

const STATE_KEYS = [
  'idle',
  'walk',
  'run',
  'sit',
  'sleep',
  'groom',
  'look',
  'stretch',
  'pounce',
  'jump',
  'fall',
  'land',
  'dizzy',
  'held',
  'paused',
] as const;

/** Live mini preview: animates the same frames the overlay uses, following the entity's state. */
function Preview({
  pack,
  variant,
  state,
  facing,
}: {
  pack: AnimalPack;
  variant: string;
  state: string;
  facing: 1 | -1;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const scale = 2;
    const cache = new Map<string, ImageData>();
    const img = (id: string): ImageData => {
      let d = cache.get(id);
      if (!d) {
        const r = rasterize(frameArt(pack, variant, id), scale);
        d = new ImageData(new Uint8ClampedArray(r.data), r.width, r.height);
        cache.set(id, d);
      }
      return d;
    };
    c.width = pack.sprites.size * scale;
    c.height = pack.sprites.size * scale;
    const ctx = c.getContext('2d')!;
    const start = performance.now();
    const draw = (): void => {
      const t = (performance.now() - start) / 1000;
      ctx.putImageData(img(frameIdFor(pack.sprites, state === 'paused' ? 'sit' : state, t)), 0, 0);
    };
    draw();
    const id = window.setInterval(draw, 100);
    return () => window.clearInterval(id);
  }, [pack, variant, state]);
  return (
    <canvas
      ref={ref}
      className="pixel preview"
      style={{ transform: facing === -1 ? 'scaleX(-1)' : undefined }}
      aria-hidden="true"
    />
  );
}

export function AnimalCard({ entity, displayId }: { entity: EntitySnapshot; displayId: number }) {
  const { t, i18n } = useTranslation();
  const pack = useUi((s) => s.packs.find((p) => p.manifest.id === entity.kind));
  const stateKey = (STATE_KEYS as readonly string[]).includes(entity.state) ? entity.state : 'idle';
  const lang = i18n.language === 'en' ? 'en' : 'tr';
  const variant = pack?.manifest.variants.find((v) => v.id === entity.name);
  const name = variant ? variant.name[lang] : entity.name;
  const kind = pack ? pack.manifest.name[lang] : entity.kind;

  return (
    <article className="card">
      {pack && (
        <Preview pack={pack} variant={entity.name} state={entity.state} facing={entity.facing} />
      )}
      <div className="card-body">
        <div className="card-title">
          <strong>{name}</strong>
          <span className={`badge badge-state state-${stateKey}`}>
            {t(`animals.state.${stateKey}`)}
          </span>
        </div>
        <div className="card-row">
          <span className="muted small">{kind}</span>
          <button
            className="link-btn small"
            title={t('animals.remove')}
            onClick={() =>
              void bridge.invoke('animals:remove', { id: entity.id }).then(useUi.getState().setApp)
            }
          >
            {t('animals.remove')}
          </button>
        </div>
        <div className="muted small">
          {t('animals.monitor', { id: displayId })} ·{' '}
          {t('animals.position', { x: entity.x, y: entity.y })}
        </div>
      </div>
    </article>
  );
}
