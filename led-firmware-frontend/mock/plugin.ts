import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { API_PREFIX, createMockBackend } from './backend.ts';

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

const FRAME_MS = 20;

export default function mockBackend(): Plugin {
  let timer: NodeJS.Timeout | undefined;

  return {
    name: 'led-firmware-mock-backend',
    apply: 'serve',
    configureServer(server) {
      const backend = createMockBackend();
      if (backend.examples.length > 0) {
        server.config.logger.warn(`[mock] answered with examples: ${backend.examples.join(', ')}`);
      }

      let sent = '';
      server.ws.on('connection', () => { sent = ''; });
      timer = setInterval(() => {
        backend.advance(performance.now());
        const pixels = Buffer.from(backend.pixels).toString('base64');
        if (pixels !== sent) server.ws.send('mock:leds', pixels);
        sent = pixels;
      }, FRAME_MS);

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
          const method = req.method ?? 'GET';
          const body = await readBody(req);
          const response = backend.handle(method, path, body);
          server.config.logger.info(`[mock] ${method} ${path} ${body} -> ${response.status}`);
          sendJson(res, response.status, response.body);
        } catch (error) {
          next(error);
        }
      });
    },
    transformIndexHtml: () => [{
      tag: 'script', attrs: { type: 'module', src: '/mock/preview.ts' }, injectTo: 'body',
    }],
    closeBundle: () => clearInterval(timer),
  };
}
