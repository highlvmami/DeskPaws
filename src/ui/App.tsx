import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { bridge, uiLog } from './bridge';
import { TAB_IDS, useUi, type TabId } from './store';
import { Header } from './components/Header';
import { AnimalList } from './components/AnimalList';
import { Tour } from './components/Tour';
import { RightPanel } from './components/RightPanel';

export function App() {
  const theme = useUi((s) => s.theme);
  const language = useUi((s) => s.language);
  const { i18n } = useTranslation();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    void i18n.changeLanguage(language);
    document.documentElement.lang = language;
  }, [i18n, language]);

  // Wire main-process pushes into the store once.
  useEffect(() => {
    const s = useUi.getState();
    const refreshLogs = (): void => {
      void bridge.invoke('log:history').then((h) => useUi.getState().replaceLogs(h));
    };
    void bridge.invoke('app:get-state').then(s.setApp);
    void bridge.invoke('world:get-entities').then(s.setDisplays);
    void bridge.invoke('packs:list').then(s.setPacks);
    refreshLogs();

    let wasVisible = false;
    const offs = [
      bridge.on('log:entries', (batch) => useUi.getState().appendLogs(batch)),
      bridge.on('log:cleared', () => useUi.getState().clearLogs()),
      bridge.on('world:entities', (d) => useUi.getState().setDisplays(d)),
      bridge.on('packs:changed', () => {
        void bridge.invoke('packs:list').then(useUi.getState().setPacks);
      }),
      bridge.on('ui:navigate', ({ tab }) => {
        if (tab === 'add-animal') useUi.getState().setPicking(true);
        else if ((TAB_IDS as readonly string[]).includes(tab))
          useUi.getState().setTab(tab as TabId);
      }),
      bridge.on('app:state', (st) => {
        useUi.getState().setApp(st);
        // While hidden the main process stops pushing; resync when we come back.
        if (st.controlVisible && !wasVisible) refreshLogs();
        wasVisible = st.controlVisible;
      }),
    ];
    uiLog('debug', 'Control window UI mounted');
    return () => offs.forEach((off) => off());
  }, []);

  return (
    <div className="app">
      <Header />
      <main className="split">
        <AnimalList />
        <RightPanel />
      </main>
      <Tour />
    </div>
  );
}
