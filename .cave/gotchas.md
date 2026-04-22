# Gotchas — mcp-oauth-creator-skill

_Maj : 2026-04-22_

## SDK MCP : API Node-style force Express

Le SDK `@modelcontextprotocol/sdk` expose deux APIs **incompatibles avec Web Fetch** (Bun.serve / Hono pur) :
1. `mcpAuthRouter()` retourne un `express.RequestHandler`
2. `StreamableHTTPServerTransport.handleRequest(req, res, body)` attend `IncomingMessage`/`ServerResponse` Node

**Conséquence** : impossible d'utiliser Hono natif sur Bun.serve(). Décision prise : **runtime Bun + framework Express** (Bun supporte Express nativement). Hono pur écarté ; Hono via `@hono/node-server` aurait marché aussi mais ajoute une couche d'indirection sans vraie valeur.

Spec mise à jour le 2026-04-22 (commit `2ad0d22`).

## Version SDK : caret obligatoire

Initial pin `1.0.4` exact dans le plan → le reviewer a flaggé : trop restrictif, l'API a évolué. Bump vers `^1.0.4` (caret) → résout vers 1.29.0 au smoke test (avril 2026), tout marche. **Aligné sur agent-brain qui utilise aussi `^1.0.4`**.

Si un futur bump SDK (>2.0) casse les imports/signatures, re-tester avec MCP Inspector et adapter `templates/src/transport/http.ts` + `oauth/provider.ts`. Note dans SKILL.md : "Toujours pinner @modelcontextprotocol/sdk".

## Sessions Streamable HTTP : factory obligatoire

Le SDK n'autorise **qu'un seul transport par instance `McpServer`**. En mode HTTP multi-sessions, il faut donc créer un **nouveau `McpServer` par session** via une factory (pas réutiliser l'instance globale).

Pattern dans `templates/src/transport/http.ts` :
```ts
const sessionServer = createServer();  // factory → fresh McpServer
await sessionServer.connect(transport);
```

Si tu réutilises l'instance globale → premier `initialize` marche, deuxième client crash silencieusement.

## `runHttp(server)` ignore son arg

Le dispatcher `index.ts` appelle `runHttp(server)` avec une instance créée par la factory. Mais `runHttp` recrée des McpServer per-session via factory → l'arg est inutilisé. Signature gardée pour symétrie avec `runStdio(server)`.

C'est intentionnel mais peut surprendre. Renommé `_unused` dans le param pour signaler.

## OAuth : restart serveur après tunnel

Le serveur HTTP lit `MCP_PUBLIC_URL` **au démarrage** (pas par requête). Workflow :
1. `bun run dev:http &` → serveur démarre sans `MCP_PUBLIC_URL` → OAuth disabled
2. `bash scripts/dev-tunnel.sh` → écrit `MCP_PUBLIC_URL=...` dans `.env`
3. **Tuer + redémarrer** le serveur HTTP pour qu'il pickup l'URL → OAuth mounted

Documenté dans SKILL.md Phase 4 step 3 (en MAJUSCULES : "REDÉMARRER").

Alternative future : reload .env à chaque request (overhead) ou watcher fs (complexité). Acceptée tel quel pour le MVP.

## Smoke test : `.gitkeep` parasite

Pendant T1, deux `.gitkeep` ont été créés (`reference/.gitkeep` et `templates/.gitkeep`). Au scaffold (`cp -R templates/. <project>/`), le `.gitkeep` à la racine de `templates/` finit dans le projet scaffoldé. Inoffensif (fichier vide) mais inutile. Pas corrigé pour MVP — ajouter au workflow scaffold un `find <project> -name .gitkeep -delete` si gênant.

## Bun + Express : OK natif

Pas de gotcha — `bun install` résout `express ^5.0.0` (5.2.1), import standard, fonctionne sans wrapper. Bun.serve() pas utilisé (Express gère son propre listen via `http.createServer`).

## Test HTTP avec Bearer : Accept header obligatoire

Le SDK Streamable HTTP exige `Accept: application/json, text/event-stream` sur le POST `/mcp/stream`. Sans : 406 Not Acceptable.

```bash
curl -X POST .../mcp/stream \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \  # ← important
  -d '...'
```

À documenter dans `reference/streamable-http.md` si on retravaille le smoke test côté user.

## claude.ai connector : redirect_uri exact

claude.ai utilise **`https://claude.ai/api/mcp/auth_callback`** (et `https://claude.com/...` pour le domain alias). Whitelist par défaut dans `provider.ts` couvre les deux. Si un jour claude.ai bouge cette URL → OAuth casse silencieusement (401 perpétuel). Vérifier `MCP_PUBLIC_URL/.well-known/oauth-protected-resource` répond 200 et inspecter les redirect_uris acceptés.

## Aucun gotcha sur le flow OAuth lui-même (encore)

T15 (validation manuelle claude.ai) skip pour MVP. Si Romain l'utilise et trouve un bug → ajouter ici.
