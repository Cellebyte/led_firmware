import type { IncomingMessage, ServerResponse } from 'node:http';
import { sep } from 'node:path';
import type { Plugin } from 'vite';
import {
  API_PREFIX, BACKEND, DEVICE, startFirmware, type Firmware,
} from './firmware.ts';

const RESTART_DELAY_MS = 100;

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

function sendJson(res: ServerResponse, status: number, body: object) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

export default function mockBackend(): Plugin {
  let firmware: Firmware | undefined;
  let restart: NodeJS.Timeout | undefined;

  return {
    name: 'led-firmware-mock-backend',
    apply: 'serve',
    async configureServer(server) {
      const { logger } = server.config;
      const start = (state?: string) => startFirmware({
        state,
        onFrame: pixels => server.ws.send('mock:leds', Buffer.from(pixels).toString('base64')),
        onOutput: line => logger.info(`[firmware] ${line}`),
      });
      firmware = await start();

      server.watcher.add([BACKEND, DEVICE]);
      server.watcher.on('all', (_, file) => {
        if (!file.endsWith('.py') || ![BACKEND, DEVICE].some(directory => file.startsWith(directory + sep))) return;
        clearTimeout(restart);
        restart = setTimeout(async () => {
          try {
            const previous = firmware;
            firmware = await start(await previous?.readState().catch(() => undefined));
            await previous?.stop();
            logger.info('[firmware] restarted with the changed code');
          } catch (error) {
            logger.error(`[firmware] keeps running the previous code: ${error}`);
          }
        }, RESTART_DELAY_MS);
      });

      server.middlewares.use(async (req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        if (path === '/config.json') {
          sendJson(res, 200, { API_URL: API_PREFIX });
          return;
        }
        if (!path.startsWith(`${API_PREFIX}/`)) {
          next();
          return;
        }
        try {
          const response = await firmware!.request(req.method ?? 'GET', path, await readBody(req));
          sendJson(res, response.status, response.body);
        } catch (error) {
          sendJson(res, 503, { error: String(error), code: 503 });
        }
      });
    },
    transformIndexHtml: () => [{
      tag: 'script', attrs: { type: 'module', src: '/mock/preview.ts' }, injectTo: 'body',
    }],
    async closeBundle() {
      clearTimeout(restart);
      await firmware?.stop();
    },
  };
}
