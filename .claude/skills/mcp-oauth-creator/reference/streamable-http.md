# Streamable HTTP transport (pattern Express)

## Pourquoi Express et pas Hono/Bun.serve()

Le SDK `@modelcontextprotocol/sdk` expose deux APIs Node-style **incompatibles avec Web Fetch (Bun.serve / Hono pur)** :

1. `mcpAuthRouter()` retourne un `express.RequestHandler`
2. `StreamableHTTPServerTransport.handleRequest(req: IncomingMessage, res: ServerResponse, body)` attend les types Node HTTP

→ Express est imposé par le SDK. Bun reste le runtime (Bun supporte Express nativement).

## Architecture

```
src/transport/http.ts
  └─ runHttp(server: McpServer)
      ├─ express()
      ├─ corsMiddleware (Allow-Origin: *)
      ├─ express.json()
      ├─ Si publicUrl + streamToken : mount mcpAuthRouter (OAuth)
      └─ mountStreamable(app, factory) → POST/GET/DELETE /mcp/stream
```

## Sessions

Mode **stateful obligatoire** (le SDK ne supporte pas le stateless Streamable HTTP).

- Header `mcp-session-id` identifie la session
- Chaque `initialize` crée un nouveau `StreamableHTTPServerTransport` + un nouveau `McpServer` (via factory) — le SDK n'autorise qu'un transport par McpServer instance
- Map `transports: Record<sessionId, StreamableHTTPServerTransport>`
- Cleanup auto via `transport.onclose`

## Bearer middleware

```ts
const auth: express.RequestHandler = (req, res, next) => {
  if (!opts.token) return next();  // pas de token configuré = mode dev sans auth
  const header = req.header('authorization') ?? '';
  if (header !== `Bearer ${opts.token}`) {
    let wwwAuth = 'Bearer realm="mcp", error="invalid_token"';
    if (opts.resourceMetadataUrl) {
      wwwAuth += `, resource_metadata="${opts.resourceMetadataUrl}"`;
    }
    res.setHeader('WWW-Authenticate', wwwAuth);
    res.status(401).json({
      jsonrpc: '2.0', id: null,
      error: { code: -32001, message: 'Unauthorized' },
    });
    return;
  }
  next();
};
```

Le header `WWW-Authenticate` avec `resource_metadata=` est **le déclencheur** du flow OAuth chez claude.ai.

## CORS

Permissif par défaut (`Allow-Origin: *`) — claude.ai et ChatGPT appellent depuis des navigateurs avec origines variables. Headers exposés : `WWW-Authenticate`, `mcp-session-id`. Headers acceptés : `Authorization`, `Content-Type`, `mcp-session-id`, `mcp-protocol-version`.

## Source de référence

`/Users/recarnot/dev/agent-brain/packages/mcp/src/http/streamable.ts` — implémentation éprouvée.
