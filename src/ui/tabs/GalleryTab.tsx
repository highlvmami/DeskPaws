import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { bridge } from '../bridge';

type Photo = { name: string; at: number; thumb: string };

export function GalleryTab() {
  const { t, i18n } = useTranslation();
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const refresh = useCallback(() => void bridge.invoke('photos:list').then(setPhotos), []);
  useEffect(refresh, [refresh]);
  const take = (): void => {
    setNote(null);
    void bridge.invoke('photo:take').then((ok) => {
      setNote(ok ? t('gallery.saved') : t('gallery.failed'));
      refresh();
    });
  };
  return (
    <div className="gallery">
      <div className="gallery-head">
        <button className="btn btn-primary" onClick={take}>
          📷 {t('gallery.take')}
        </button>
        <button className="btn" onClick={() => void bridge.invoke('photos:open', {})}>
          {t('gallery.folder')}
        </button>
        <span className="muted small">{note ?? t('gallery.hint')}</span>
      </div>
      {photos && !photos.length && <p className="muted">{t('gallery.empty')}</p>}
      <div className="gallery-grid">
        {photos?.map((p) => (
          <figure key={p.name} className="photo">
            <button
              className="photo-img"
              title={t('gallery.open')}
              onClick={() => void bridge.invoke('photos:open', { name: p.name })}
            >
              <img src={p.thumb} alt="" />
            </button>
            <figcaption className="small muted">
              {new Date(p.at).toLocaleString(i18n.language)}
              <button
                className="link-btn small"
                onClick={() => void bridge.invoke('photos:delete', { name: p.name }).then(refresh)}
              >
                {t('gallery.delete')}
              </button>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
