import { Api } from '@/types/api';
import { LedFirmwareFrontendConfiguration } from '@/types/config';

const requestTimeout = 10000;

export default function apiFactory(config: LedFirmwareFrontendConfiguration) {
  const api = new Api({ baseUrl: config.apiURL });

  // Without a timeout browsers wait for more than a minute if the device is switched off.
  const { request } = api;
  api.request = (path, method, params, ...rest) => request(
    path, method, { signal: AbortSignal.timeout(requestTimeout), ...params }, ...rest,
  );
  return api;
}
