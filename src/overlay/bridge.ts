import type { BridgeApi } from '@core/ipc';
import type { LogLevel } from '@core/log';
import { errorDetail } from '@core/log';

export const bridge = window.deskpaws as BridgeApi<'overlay'>;

export const log = (level: LogLevel, module: string, message: string, detail?: unknown): void =>
  bridge.send('log:write', {
    level,
    module,
    message,
    detail: detail === undefined ? undefined : errorDetail(detail),
  });
