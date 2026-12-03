import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnimalPack } from '@core/pack';
import { frameArt } from '@core/packArt';
import { rasterize } from '@core/pixelArt';
import { bridge } from '../bridge';
import { useUi } from '../store';

function Thumb({ pack, variant }: { pack: AnimalPack; variant: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const first = pack.sprites.animations.idle?.frames[0];
    if (!c || !first) return;
    const r = rasterize(frameArt(pack, variant, first), 2);
    c.width = r.width;
    c.height = r.height;
    c.getContext('2d')!.putImageData(
      new ImageData(new Uint8ClampedArray(r.data), r.width, r.height),
      0,
      0,
    );
  }, [pack, variant]);
  return <canvas ref={ref} className="pixel thumb" aria-hidden="true" />;
}

/** "Add animal": pick a species, then a colour. */
export function AnimalPicker({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const packs = useUi((s) => s.packs);
  const setApp = useUi((s) => s.setApp);
  const [species, setSpecies] = useState(packs[0]?.manifest.id ?? '');
  const lang = i18n.language === 'tr' ? 'tr' : 'en';
  const pack = packs.find((p) => p.manifest.id === species);

  const add = (variant: string): void => {
    void bridge.invoke('animals:add', { species, variant }).then((s) => {
      setApp(s);
      onClose();
    });
  };

  return (
    <div className="picker" role="dialog" aria-label={t('animals.add')}>
      <div className="picker-tabs" role="tablist">
        {packs.map((p) => (
          <button
            key={p.manifest.id}
            role="tab"
            aria-selected={p.manifest.id === species}
            className={p.manifest.id === species ? 'active' : ''}
            onClick={() => setSpecies(p.manifest.id)}
          >
            {p.manifest.name[lang]}
          </button>
        ))}
      </div>
      <div className="picker-grid">
        {pack?.manifest.variants.map((v) => (
          <button key={v.id} className="picker-item" onClick={() => add(v.id)}>
            <Thumb pack={pack} variant={v.id} />
            <span>{v.name[lang]}</span>
          </button>
        ))}
      </div>
      <button className="btn wide" onClick={onClose}>
        {t('animals.cancel')}
      </button>
    </div>
  );
}
