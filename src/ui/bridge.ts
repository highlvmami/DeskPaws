import type { BridgeApi } from '@core/ipc';
import { errorDetail, type LogLevel } from '@core/log';

export const bridge = window.deskpaws as BridgeApi<'control'>;

export const uiLog = (level: LogLevel, message: string, detail?: unknown): void =>
  bridge.send('log:write', {
    level,
    module: 'ui',
    message,
    detail: detail === undefined ? undefined : errorDetail(detail),
  });
