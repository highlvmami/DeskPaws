import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnimalPack } from '@core/pack';
import {
  GALLERY_SORTS,
  REPORT_REASONS,
  type GalleryItem,
  type GallerySort,
  type ReportReason,
} from '@core/cloud';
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

function OnlineGallery() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'tr' ? 'tr' : 'en';
  const [items, setItems] = useState<GalleryItem[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [sort, setSort] = useState<GallerySort>('popular');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [reporting, setReporting] = useState<string | null>(null);
  useEffect(() => {
    const id = window.setTimeout(() => setSearch(typed.trim()), 400);
    return () => window.clearTimeout(id);
  }, [typed]);
  const load = useCallback(
    () =>
      void bridge.invoke('gallery:list', { sort, search }).then((r) => {
        setItems(r.items);
        if (r.error) setNote(t(`account.err.${r.error}`));
      }),
    [t, sort, search],
  );
  useEffect(load, [load]);
  const like = (g: GalleryItem): void => {
    // Show it right away; the server keeps the real count.
    setItems(
      (list) =>
        list?.map((x) =>
          x.id === g.id ? { ...x, liked: !g.liked, likes: x.likes + (g.liked ? -1 : 1) } : x,
        ) ?? null,
    );
    void bridge.invoke('gallery:like', { id: g.id, like: !g.liked }).then((r) => {
      if (!r.ok) {
        setNote(r.error === 'invalid' ? t('cloudPacks.likeLogin') : t(`account.err.${r.error}`));
        load();
      }
    });
  };
  const act = (id: string, kind: 'gallery:install' | 'gallery:delete', okText: string): void => {
    setBusy(id);
    void bridge
      .invoke(kind, { id })
      .then((r) => setNote(r.ok ? okText : t(`account.err.${r.error}`)))
      .finally(() => {
        setBusy(null);
        load();
      });
  };
  const report = (id: string, reason: ReportReason): void => {
    setReporting(null);
    void bridge
      .invoke('gallery:report', { id, reason })
      .then((r) =>
        setNote(
          r.ok
            ? t('cloudPacks.reported')
            : r.error === 'invalid'
              ? t('cloudPacks.reportLogin')
              : t(`account.err.${r.error}`),
        ),
      );
  };
  return (
    <>
      <input
        className="name-input"
        type="search"
        maxLength={40}
        placeholder={t('cloudPacks.search')}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
      />
      <div className="gallery-head">
        <div className="segmented" role="radiogroup">
          {GALLERY_SORTS.map((v) => (
            <button
              key={v}
              role="radio"
              aria-checked={sort === v}
              className={sort === v ? 'active' : ''}
              onClick={() => setSort(v)}
            >
              {t(`cloudPacks.sort.${v}`)}
            </button>
          ))}
        </div>
        <span className="muted small">{note ?? t('cloudPacks.hint')}</span>
      </div>
      <div className="pack-list">
        {items === null && <span className="muted">{t('cloudPacks.loading')}</span>}
        {items?.length === 0 && (
          <span className="muted">{t(search ? 'cloudPacks.noMatch' : 'cloudPacks.empty')}</span>
        )}
        {items?.map((g) => (
          <div key={g.id} className="pack-row">
            <PackThumb pack={g.data as AnimalPack} />
            <div className="pack-info">
              <strong>{g.name[lang]}</strong>
              <span className="muted small">
                {g.author ? `${t('cloudPacks.by', { author: g.author })} · ` : ''}
                {t('cloudPacks.downloads', { n: g.downloads })}
              </span>
            </div>
            <div className="pack-actions">
              <button
                className={`like-btn ${g.liked ? 'on' : ''}`}
                aria-pressed={g.liked}
                title={t('cloudPacks.like')}
                onClick={() => like(g)}
              >
                {g.liked ? '♥' : '♡'} {g.likes}
              </button>
              {g.installed ? (
                <span className="small ok">✓ {t('cloudPacks.have')}</span>
              ) : (
                <button
                  className="btn small"
                  disabled={busy === g.id}
                  onClick={() => act(g.id, 'gallery:install', t('cloudPacks.got'))}
                >
                  {t('cloudPacks.get')}
                </button>
              )}
              {!g.mine &&
                (reporting === g.id ? (
                  REPORT_REASONS.map((r) => (
                    <button key={r} className="link-btn small" onClick={() => report(g.id, r)}>
                      {t(`cloudPacks.reason.${r}`)}
                    </button>
                  ))
                ) : (
                  <button className="link-btn small" onClick={() => setReporting(g.id)}>
                    {t('cloudPacks.report')}
                  </button>
                ))}
              {g.mine && (
                <button
                  className="link-btn small"
                  disabled={busy === g.id}
                  onClick={() => act(g.id, 'gallery:delete', t('cloudPacks.delete'))}
                >
                  {t('cloudPacks.delete')}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export function PacksTab() {
  const { t, i18n } = useTranslation();
  const packs = useUi((s) => s.packs);
  const setApp = useUi((s) => s.setApp);
  const [note, setNote] = useState<string | null>(null);
  const [view, setView] = useState<'installed' | 'online'>('installed');
  const lang = i18n.language === 'tr' ? 'tr' : 'en';
  const [author, setAuthor] = useState(() => {
    try {
      return window.localStorage.getItem('deskpaws-author') ?? '';
    } catch {
      return '';
    }
  });
  const share = (id: string): void => {
    try {
      window.localStorage.setItem('deskpaws-author', author);
    } catch {
      /* only a convenience */
    }
    void bridge.invoke('gallery:share', { packId: id, author }).then((r) => {
      setNote(
        r.ok
          ? t('cloudPacks.shared')
          : r.error === 'invalid'
            ? t('cloudPacks.needLogin')
            : t(`account.err.${r.error}`),
      );
    });
  };
  const doImport = (): void => {
    setNote(null);
    void bridge.invoke('packs:import').then(({ id, error }) => {
      if (error) setNote(t('packs.importFailed', { error }));
      else if (id) setNote(t('packs.imported', { id }));
    });
  };
  return (
    <div className="packs">
      <div className="segmented" role="tablist">
        {(['installed', 'online'] as const).map((v) => (
          <button
            key={v}
            role="tab"
            aria-selected={view === v}
            className={view === v ? 'active' : ''}
            onClick={() => setView(v)}
          >
            {t(`cloudPacks.${v}`)}
          </button>
        ))}
      </div>
      {view === 'online' ? (
        <OnlineGallery />
      ) : (
        <>
          <div className="gallery-head">
            <button className="btn btn-primary" onClick={doImport}>
              ＋ {t('packs.import')}
            </button>
            <span className="muted small">{note ?? t('packs.hint')}</span>
          </div>
          {packs.some((p) => p.source === 'user') && (
            <input
              className="name-input"
              maxLength={30}
              placeholder={t('cloudPacks.author')}
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
            />
          )}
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
                    <button className="link-btn small" onClick={() => share(p.manifest.id)}>
                      {t('cloudPacks.share')}
                    </button>
                  )}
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
        </>
      )}
    </div>
  );
}
