import { Api } from '@/types/api';
import { LedFirmwareFrontendConfiguration } from '@/types/config';

const requestTimeout = 10000;

export default function apiFactory(config: LedFirmwareFrontendConfiguration) {
  return new Api({
    baseUrl: config.apiURL,
    // Without a timeout browsers wait for more than a minute if the device is switched off.
    customFetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(requestTimeout) }),
  });
}
