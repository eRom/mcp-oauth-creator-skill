import express from 'express';
import { randomUUID } from 'node:crypto';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import {
  mcpAuthRouter,
  getOAuthProtectedResourceMetadataUrl,
} from '@modelcontextprotocol/sdk/server/auth/router.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { SingleUserOAuthProvider } from '../oauth/provider.js';
import {
  getStreamToken,
  getOAuthClient,
  getPublicUrl,
  getAllowedRedirectUris,
} from '../config/user-config.js';
import { createServer } from '../server-factory.js';

const corsMiddleware: express.RequestHandler = (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, mcp-session-id, mcp-protocol-version',
  );
  res.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate, mcp-session-id');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
};

export async function runHttp(_unused: McpServer): Promise<void> {
  // We don't use the passed McpServer directly — Streamable HTTP needs a fresh
  // server per session via factory.
  const app = express();
  app.use(corsMiddleware);
  app.use(express.json());

  const port = Number(process.env.PORT) || 3000;
  const publicUrl = getPublicUrl();
  const streamToken = getStreamToken();

  let resourceMetadataUrl: string | undefined;

  if (publicUrl) {
    const { clientId, clientSecret } = getOAuthClient();
    const provider = new SingleUserOAuthProvider({
      clientId,
      clientSecret,
      accessToken: streamToken,
      redirectUris: getAllowedRedirectUris(),
    });
    const issuerUrl = new URL(publicUrl);
    app.use(
      mcpAuthRouter({
        provider,
        issuerUrl,
        resourceServerUrl: issuerUrl,
        scopesSupported: ['mcp'],
        resourceName: 'mcp',
      }),
    );
    resourceMetadataUrl = getOAuthProtectedResourceMetadataUrl(issuerUrl);
    console.log(`[oauth] mounted (issuer: ${issuerUrl.href}, client_id: ${clientId})`);
  } else {
    console.warn('[oauth] disabled — set MCP_PUBLIC_URL to enable claude.ai connector');
  }

  const transports: Record<string, StreamableHTTPServerTransport> = {};

  const auth: express.RequestHandler = (req, res, next) => {
    const header = req.header('authorization') ?? '';
    if (header !== `Bearer ${streamToken}`) {
      let wwwAuth = 'Bearer realm="mcp", error="invalid_token"';
      if (resourceMetadataUrl) {
        wwwAuth += `, resource_metadata="${resourceMetadataUrl}"`;
      }
      res.setHeader('WWW-Authenticate', wwwAuth);
      res.status(401).json({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32001, message: 'Unauthorized' },
      });
      return;
    }
    next();
  };

  const STREAM_PATH = '/mcp/stream';

  app.post(STREAM_PATH, auth, async (req, res) => {
    try {
      const sessionId = req.header('mcp-session-id');
      let transport: StreamableHTTPServerTransport;

      if (sessionId && transports[sessionId]) {
        transport = transports[sessionId];
      } else if (!sessionId && isInitializeRequest(req.body)) {
        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (id: string) => {
            transports[id] = transport;
            console.log(`[session] open ${id.slice(0, 8)}`);
          },
        });
        transport.onclose = () => {
          const sid = transport.sessionId;
          if (sid && transports[sid]) {
            delete transports[sid];
            console.log(`[session] close ${sid.slice(0, 8)}`);
          }
        };
        const sessionServer = createServer();
        await sessionServer.connect(transport as Transport);
      } else {
        res.status(400).json({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32000, message: 'Bad Request: No valid session id or initialize request' },
        });
        return;
      }

      await transport.handleRequest(req, res, req.body);
    } catch (err: any) {
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32603, message: err?.message ?? 'Internal error' },
        });
      }
    }
  });

  app.get(STREAM_PATH, auth, async (req, res) => {
    const sessionId = req.header('mcp-session-id');
    if (!sessionId || !transports[sessionId]) {
      res.status(400).send('Invalid or missing session id');
      return;
    }
    try {
      await transports[sessionId]!.handleRequest(req, res);
    } catch (err: any) {
      if (!res.headersSent) res.status(500).send(err?.message ?? 'Internal error');
    }
  });

  app.delete(STREAM_PATH, auth, async (req, res) => {
    const sessionId = req.header('mcp-session-id');
    if (!sessionId || !transports[sessionId]) {
      res.status(400).send('Invalid or missing session id');
      return;
    }
    try {
      await transports[sessionId]!.handleRequest(req, res);
    } catch (err: any) {
      if (!res.headersSent) res.status(500).send(err?.message ?? 'Internal error');
    }
  });

  app.get('/health', (_req, res) => {
    res.json({ ok: true, oauth: Boolean(publicUrl), publicUrl: publicUrl ?? null });
  });

  app.listen(port, '127.0.0.1', () => {
    console.log(`[http] listening on http://127.0.0.1:${port}`);
    console.log(`[http] stream endpoint: ${publicUrl ?? `http://127.0.0.1:${port}`}${STREAM_PATH}`);
  });
}
