import { LedFirmwareFrontendConfiguration, Configuration } from './types/config';


export default async () => {
  const runtimeConfig = await fetch('/config.json');
  const config = await runtimeConfig.json() as Configuration;

  return {
    apiURL: config.API_URL || import.meta.env.VITE_API_URL,
    baseURL: config.BASE_URL || import.meta.env.BASE_URL,
  } as LedFirmwareFrontendConfiguration;
};
