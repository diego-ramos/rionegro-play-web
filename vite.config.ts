import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { IncomingMessage, ServerResponse } from 'http';

function rionegroRealtimeRelayPlugin(): Plugin {
  let latestPublicPayload: Record<string, unknown> | null = null;
  const clients = new Set<ServerResponse>();

  return {
    name: 'rionegro-realtime-relay',
    configureServer(server) {
      server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        if (!req.url) return next();

        // SSE stream for all windows (Normal, Incognito, Mobile LAN, Projector)
        if (req.url.startsWith('/api/realtime-stream') && req.method === 'GET') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'Access-Control-Allow-Origin': '*',
          });

          clients.add(res);

          // Send current state immediately on connect if available
          if (latestPublicPayload) {
            res.write(`data: ${JSON.stringify(latestPublicPayload)}\n\n`);
          } else {
            res.write(`data: ${JSON.stringify({ type: 'CONNECTED' })}\n\n`);
          }

          req.on('close', () => {
            clients.delete(res);
          });
          return;
        }

        // Publish endpoint (ONLY called when Referee is ONLINE or flushes Offline Queue)
        if (req.url.startsWith('/api/realtime-publish') && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk) => {
            body += chunk.toString();
          });
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body);
              if (parsed.type === 'PUBLIC_MATCH_UPDATE') {
                latestPublicPayload = parsed;
              } else if (parsed.type === 'RESET_DEMO') {
                latestPublicPayload = null;
              }
              const msg = `data: ${JSON.stringify(parsed)}\n\n`;
              for (const client of clients) {
                client.write(msg);
              }
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: true, clients: clients.size }));
            } catch {
              res.writeHead(400);
              res.end();
            }
          });
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), rionegroRealtimeRelayPlugin()],
  server: {
    port: 5173,
    host: true,
  },
});
