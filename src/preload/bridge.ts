import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { SURFACES, type Surface } from '@core/ipcSurfaces';

/**
 * Builds a minimal, allow-listed bridge. No raw ipcRenderer is ever exposed; unknown
 * channels throw. Payload validation happens in the main process (zod).
 */
export function exposeBridge(surface: Surface): void {
  const spec = SURFACES[surface];
  const invokeOk = new Set<string>(spec.invoke);
  const sendOk = new Set<string>(spec.send);
  const eventOk = new Set<string>(spec.events);

  const api = {
    invoke(channel: string, payload?: unknown): Promise<unknown> {
      if (!invokeOk.has(channel)) return Promise.reject(new Error(`IPC not allowed: ${channel}`));
      return ipcRenderer.invoke(channel, payload);
    },
    send(channel: string, payload: unknown): void {
      if (!sendOk.has(channel)) throw new Error(`IPC not allowed: ${channel}`);
      ipcRenderer.send(channel, payload);
    },
    on(channel: string, listener: (payload: unknown) => void): () => void {
      if (!eventOk.has(channel)) throw new Error(`IPC not allowed: ${channel}`);
      const wrapped = (_e: IpcRendererEvent, payload: unknown): void => listener(payload);
      ipcRenderer.on(channel, wrapped);
      return () => ipcRenderer.removeListener(channel, wrapped);
    },
  };
  contextBridge.exposeInMainWorld('deskpaws', Object.freeze(api));
}
