import { useRef, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { TAB_IDS, useUi, type TabId } from '../store';
import { LogsTab } from '../tabs/LogsTab';
import { SettingsTab } from '../tabs/SettingsTab';
import { AboutTab } from '../tabs/AboutTab';
import { ChangesTab } from '../tabs/ChangesTab';
import { StatsTab } from '../tabs/StatsTab';
import { AchievementsTab } from '../tabs/AchievementsTab';
import { StoreTab } from '../tabs/StoreTab';
import { GalleryTab } from '../tabs/GalleryTab';
import { PacksTab } from '../tabs/PacksTab';
import { NotesTab } from '../tabs/NotesTab';
import { PlaceholderTab } from '../tabs/PlaceholderTab';

/** Which stage brings each not-yet-built tab. New tabs only need an entry here + TAB_IDS. */
const COMING: Partial<Record<TabId, number>> = {};

export function RightPanel() {
  const { t } = useTranslation();
  const tab = useUi((s) => s.tab);
  const setTab = useUi((s) => s.setTab);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Arrow-key navigation between tabs (WAI-ARIA tabs pattern).
  const onKey = (e: KeyboardEvent): void => {
    const i = TAB_IDS.indexOf(tab);
    let next = i;
    if (e.key === 'ArrowRight') next = (i + 1) % TAB_IDS.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + TAB_IDS.length) % TAB_IDS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TAB_IDS.length - 1;
    else return;
    e.preventDefault();
    const id = TAB_IDS[next]!;
    setTab(id);
    refs.current[id]?.focus();
  };

  const coming = COMING[tab];
  return (
    <section className="panel right">
      <div className="tabs" role="tablist" onKeyDown={onKey}>
        {TAB_IDS.map((id) => (
          <button
            key={id}
            ref={(el) => {
              refs.current[id] = el;
            }}
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`tabpanel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            className={`tab ${tab === id ? 'active' : ''}`}
            onClick={() => setTab(id)}
          >
            {t(`tabs.${id}`)}
          </button>
        ))}
      </div>
      <div
        className="tab-body"
        role="tabpanel"
        id={`tabpanel-${tab}`}
        aria-labelledby={`tab-${tab}`}
      >
        {tab === 'logs' && <LogsTab />}
        {tab === 'settings' && <SettingsTab />}
        {tab === 'changes' && <ChangesTab />}
        {tab === 'stats' && <StatsTab />}
        {tab === 'achievements' && <AchievementsTab />}
        {tab === 'store' && <StoreTab />}
        {tab === 'gallery' && <GalleryTab />}
        {tab === 'packs' && <PacksTab />}
        {tab === 'notes' && <NotesTab />}
        {tab === 'about' && <AboutTab />}
        {coming !== undefined && <PlaceholderTab stage={coming} />}
      </div>
    </section>
  );
}
