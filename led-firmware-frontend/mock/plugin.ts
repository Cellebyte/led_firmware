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

export default function mockBackend(): Plugin {
  return {
    name: 'led-firmware-mock-backend',
    apply: 'serve',
    configureServer(server) {
      const backend = createMockBackend();
      if (backend.examples.length > 0) {
        server.config.logger.warn(`[mock] answered with examples: ${backend.examples.join(', ')}`);
      }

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
  };
}
