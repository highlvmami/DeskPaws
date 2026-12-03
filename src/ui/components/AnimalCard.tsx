import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { ACCESSORIES, type Accessory } from '@core/accessories';
import { FULL_NEEDS, type CareAction, type Needs } from '@core/care';
import { useTranslation } from 'react-i18next';
import type { AnimalSpec, EntitySnapshot } from '@core/ipc';
import type { AnimalPack } from '@core/pack';
import { frameArt, frameIdFor } from '@core/packArt';
import { rasterize } from '@core/pixelArt';
import { daysTogether, favouriteFood, traitOf } from '@core/profile';
import { bridge, uiLog } from '../bridge';
import { renderCard } from '../shareCard';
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
  'eat',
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
  color,
}: {
  pack: AnimalPack;
  variant: string;
  color?: string | null;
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
        const r = rasterize(frameArt(pack, variant, id, color), scale);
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
  }, [pack, variant, state, color]);
  return (
    <canvas
      ref={ref}
      className="pixel preview"
      style={{ transform: facing === -1 ? 'scaleX(-1)' : undefined }}
      aria-hidden="true"
    />
  );
}

function NeedBar({ label, value }: { label: string; value: number }) {
  const level = value < 25 ? 'low' : value < 55 ? 'mid' : 'ok';
  return (
    <div className="need" title={`${label}: ${Math.round(value)}`}>
      <span className="small muted">{label}</span>
      <span className="need-track">
        <span className={`need-fill ${level}`} style={{ width: `${value}%` }} />
      </span>
    </div>
  );
}

function ProfilePanel({
  spec,
  pack,
  name,
  kind,
}: {
  spec: AnimalSpec;
  pack?: AnimalPack;
  name: string;
  kind: string;
}) {
  const { t } = useTranslation();
  const [msg, setMsg] = useState<string | null>(null);
  const days = daysTogether(spec.adoptedAt);
  const daysText = days ? t('profile.daysN', { n: days }) : t('profile.daysToday');
  const trait = t(`profile.traits.${traitOf(spec.id)}`);
  const food = t(`profile.foods.${favouriteFood(spec.species)}`);
  const care = spec.care ?? { feed: 0, play: 0, pet: 0 };
  const counts = [
    { label: t('profile.fed'), value: care.feed },
    { label: t('profile.played'), value: care.play },
    { label: t('profile.petted'), value: care.pet },
  ];
  const share = (): void => {
    if (!pack) return;
    void renderCard(spec, pack, {
      name,
      kind,
      trait,
      traitLabel: t('profile.trait'),
      days: daysText,
      daysLabel: t('profile.days'),
      food,
      foodLabel: t('profile.food'),
      counts,
    })
      .then((dataUrl) => bridge.invoke('card:save', { dataUrl }))
      .then((r) => setMsg(r ? t('profile.shared') : t('profile.shareFail')))
      .catch((e: unknown) => {
        uiLog('error', 'Card failed', e);
        setMsg(t('profile.shareFail'));
      });
  };
  return (
    <div className="profile">
      <dl className="profile-list small">
        <dt className="muted">{t('profile.trait')}</dt>
        <dd>{trait}</dd>
        <dt className="muted">{t('profile.days')}</dt>
        <dd>{daysText}</dd>
        <dt className="muted">{t('profile.food')}</dt>
        <dd>{food}</dd>
        {counts.map((c) => (
          <Fragment key={c.label}>
            <dt className="muted">{c.label}</dt>
            <dd>{c.value}</dd>
          </Fragment>
        ))}
      </dl>
      <div className="card-row">
        <button className="btn small" onClick={share} disabled={!pack}>
          {t('profile.share')}
        </button>
        {msg && <span className="small ok">{msg}</span>}
      </div>
    </div>
  );
}

function CarePanel({ spec, profile }: { spec: AnimalSpec; profile: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState(false);
  const needs: Needs = spec.needs ?? FULL_NEEDS;
  const owned = useUi((s) => s.app?.progress.owned) ?? [];
  const act = (action: CareAction): void =>
    void bridge.invoke('care:act', { id: spec.id, action }).then(useUi.getState().setApp);
  const customize = (change: {
    name?: string;
    color?: string | null;
    accessory?: Accessory;
  }): void =>
    void bridge
      .invoke('animals:customize', { id: spec.id, ...change })
      .then(useUi.getState().setApp);
  return (
    <div className="care">
      <NeedBar label={t('care.hunger')} value={needs.hunger} />
      <NeedBar label={t('care.happiness')} value={needs.happiness} />
      <NeedBar label={t('care.energy')} value={needs.energy} />
      <div className="card-row">
        <span className="care-buttons">
          <button className="btn small" onClick={() => act('feed')}>
            {t('care.feed')}
          </button>
          <button className="btn small" onClick={() => act('play')}>
            {t('care.play')}
          </button>
        </span>
        <span className="care-buttons">
          <button className="link-btn small" onClick={() => setInfo(!info)} aria-expanded={info}>
            {t('profile.title')}
          </button>
          <button className="link-btn small" onClick={() => setOpen(!open)} aria-expanded={open}>
            {t('care.customize')}
          </button>
        </span>
      </div>
      {info && profile}
      {open && (
        <div className="customize">
          <label className="small">
            {t('care.name')}{' '}
            <input
              className="name-input"
              defaultValue={spec.name ?? ''}
              maxLength={20}
              placeholder={t('care.namePlaceholder')}
              onBlur={(e) => {
                if (e.target.value.trim() !== (spec.name ?? ''))
                  customize({ name: e.target.value });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
          </label>
          <label className="small">
            {t('care.color')}{' '}
            <input
              type="color"
              value={spec.color ?? '#e8b25c'}
              onChange={(e) => customize({ color: e.target.value })}
            />
          </label>
          {spec.color && (
            <button className="link-btn small" onClick={() => customize({ color: null })}>
              {t('care.resetColor')}
            </button>
          )}
          <label className="small">
            {t('care.accessory')}{' '}
            <select
              value={spec.accessory ?? 'none'}
              onChange={(e) => customize({ accessory: e.target.value as Accessory })}
            >
              {ACCESSORIES.filter((a) => a === 'none' || owned.includes(a)).map((a) => (
                <option key={a} value={a}>
                  {t(`accessory.${a}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

export function AnimalCard({ entity, displayId }: { entity: EntitySnapshot; displayId: number }) {
  const { t, i18n } = useTranslation();
  const pack = useUi((s) => s.packs.find((p) => p.manifest.id === entity.kind));
  const spec = useUi((s) => s.app?.animals.find((a) => a.id === entity.id));
  const stateKey = (STATE_KEYS as readonly string[]).includes(entity.state) ? entity.state : 'idle';
  const lang = i18n.language === 'en' ? 'en' : 'tr';
  const variant = pack?.manifest.variants.find((v) => v.id === entity.name);
  const name = spec?.name || (variant ? variant.name[lang] : entity.name);
  const kind = pack ? pack.manifest.name[lang] : entity.kind;

  return (
    <article className="card">
      {pack && (
        <Preview
          pack={pack}
          variant={entity.name}
          color={spec?.color}
          state={entity.state}
          facing={entity.facing}
        />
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
        {spec && (
          <CarePanel
            spec={spec}
            profile={<ProfilePanel spec={spec} pack={pack} name={name} kind={kind} />}
          />
        )}
      </div>
    </article>
  );
}
