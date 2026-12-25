import { createPinia } from 'pinia';
import { createApp, type Component } from 'vue';
import { expect, vi } from 'vitest';
import apiFactory from '@/ledFirmwareFrontend';
import storeFactory from '@/store';
import { startFirmware, type FirmwareResponse } from '../../mock/firmware';

type Respond = (method: string, url: string, body: string) => FirmwareResponse | Promise<FirmwareResponse>;

export function mountWithMock(component: Component) {
  const warnings: string[] = [];
  const requests: { method: string, url: string, body: unknown }[] = [];
  const firmware = startFirmware();
  const respond: Respond = async (...request) => (await firmware).request(...request);
  const backend = { respond };

  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const body = (init.body as string) ?? '';
    requests.push({ method: init.method!, url, body: body && JSON.parse(body) });
    const response = await backend.respond(init.method!, url, body);
    return new Response(JSON.stringify(response.body), { status: response.status });
  });

  const root = document.body.appendChild(document.createElement('div'));
  const app = createApp(component);
  app.config.warnHandler = message => warnings.push(message);
  app.component('fai', { render: () => null });
  const pinia = createPinia();
  app.use(pinia);
  storeFactory(pinia, apiFactory({ apiURL: '/api/v1', baseURL: '/' }));

  return {
    root,
    pinia,
    backend,
    warnings,
    changes: () => requests.filter(({ method }) => method !== 'GET'),
    mount: () => app.mount(root),
    async unmount() {
      app.unmount();
      await (await firmware).stop();
      root.remove();
      localStorage.clear();
      vi.unstubAllGlobals();
    },
    find: <T extends HTMLElement>(selector: string) => vi.waitFor(() => {
      const element = root.querySelector<T>(selector);
      expect(element).not.toBeNull();
      return element!;
    }),
    shows: (text: string) => vi.waitFor(() => expect(root.textContent).toContain(text)),
  };
}
