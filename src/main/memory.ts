import { app, webContents } from 'electron';

/** Memory of every DeskPaws process (MB), biggest first, for the diagnostic report. */
export function memoryUse(): { name: string; mb: number }[] {
  const pages = new Map<number, string>();
  for (const wc of webContents.getAllWebContents()) {
    if (wc.isDestroyed()) continue;
    const page = /(overlay|dock|ui)\/index\.html/.exec(wc.getURL())?.[1] ?? 'page';
    const pid = wc.getOSProcessId();
    pages.set(pid, [pages.get(pid), page].filter(Boolean).join('+'));
  }
  return app
    .getAppMetrics()
    .map((m) => ({
      name: pages.get(m.pid) ?? m.name ?? m.serviceName ?? m.type,
      // Private bytes (Windows) are what the app really costs; shared pages count once.
      mb: Math.round((m.memory.privateBytes ?? m.memory.workingSetSize) / 1024),
    }))
    .sort((a, b) => b.mb - a.mb);
}
