import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { EntitySnapshot } from '@core/ipc';
import { rasterize } from '@core/pixelArt';
import { PLACEHOLDER_FRAMES } from '@core/placeholderArt';

const STATE_KEYS = ['idle', 'walk', 'jump', 'fall', 'land', 'dizzy', 'held', 'paused'] as const;

/** Live mini preview: animates the same frames the overlay uses, following the entity's state. */
function Preview({ state, facing }: { state: string; facing: 1 | -1 }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const scale = 3;
    const imgs = PLACEHOLDER_FRAMES.map((f) => {
      const r = rasterize(f, scale);
      return new ImageData(new Uint8ClampedArray(r.data), r.width, r.height);
    });
    const first = imgs[0]!;
    c.width = first.width;
    c.height = first.height;
    const ctx = c.getContext('2d')!;
    let i = 0;
    const draw = (): void => {
      ctx.putImageData(imgs[state === 'walk' ? i++ % imgs.length : 0]!, 0, 0);
    };
    draw();
    const id = window.setInterval(draw, 125);
    return () => window.clearInterval(id);
  }, [state]);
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
  const { t } = useTranslation();
  const stateKey = (STATE_KEYS as readonly string[]).includes(entity.state) ? entity.state : 'idle';
  const name = entity.kind === 'placeholder' ? t('animals.placeholderName') : entity.name;
  const kind = entity.kind === 'placeholder' ? t('animals.placeholderKind') : entity.kind;

  return (
    <article className="card">
      <Preview state={entity.state} facing={entity.facing} />
      <div className="card-body">
        <div className="card-title">
          <strong>{name}</strong>
          <span className={`badge badge-state state-${stateKey}`}>
            {t(`animals.state.${stateKey}`)}
          </span>
        </div>
        <div className="muted small">{kind}</div>
        <div className="muted small">
          {t('animals.monitor', { id: displayId })} ·{' '}
          {t('animals.position', { x: entity.x, y: entity.y })}
        </div>
      </div>
    </article>
  );
}
