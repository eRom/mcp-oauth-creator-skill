# Design — `mcp-oauth-creator` skill

**Date** : 2026-04-22
**Auteur** : Romain + Claude
**Statut** : Spec validée, prêt pour implémentation

## 1. Contexte & objectif

Romain veut un skill projet (`.claude/skills/mcp-oauth-creator/SKILL.md`) qui guide Claude pour scaffolder un serveur MCP **production-ready** supportant :

- **stdio** (clients locaux : Claude Desktop, Claude Code)
- **HTTP + OAuth 2.1 single-user** (clients distants : claude.ai, ChatGPT custom MCP, Managed Agents)

Le skill s'inspire de :
- `mcp-builder` (skill Anthropic officiel) — pour la structure 4-phases, les conventions outils, les evals
- `agent-brain/packages/mcp/` — pour le pattern OAuth single-user éprouvé (PKCE, token statique, config locale, redirect whitelisté)

**Différentiel** : `mcp-builder` est doc-first et assume stdio. `mcp-oauth-creator` est hybride (doc + templates), TypeScript-only, et ajoute la couche HTTP+OAuth via templates copiés-validés.

## 2. Décisions clés

| # | Décision | Rationale |
|---|----------|-----------|
| 1 | OAuth single-user (clone agent-brain) | Couvre 95% des use cases ; multi-tenant = autre skill |
| 2 | TypeScript only | Cohérent avec stack Romain ; faire UNE chose bien |
| 3 | Hybride doc + templates | OAuth/HTTP = code copié (sécurité), tools = doc (créativité) |
| 4 | Bun (runtime) + Express (framework HTTP) | Runtime préféré Romain ; Express imposé par l'API Node-style du SDK MCP (`mcpAuthRouter`, `StreamableHTTPServerTransport.handleRequest`) — Hono pur sur Bun.serve() incompatible directement |
| 5 | Config dans `~/.config/{name}/config.json` (chmod 0o600) | Token survit aux clones, hors-repo |
| 6 | Helper `scripts/dev-tunnel.sh` (cloudflared) | URL publique = friction principale, à éliminer |
| 7 | Pas de DB par défaut | La majorité des MCPs wrappent une API externe |
| 8 | Evals inclus (port TS du harness mcp-builder) | Garde la qualité Anthropic |
| 9 | Whitelist redirect : claude.ai + ChatGPT + loopback, override `.env` | Out-of-the-box pour les 2 gros clients |
| 10 | Dual transport (stdio + HTTP) dans le même scaffold | Un MCP, deux modes d'invocation |

## 3. Structure du skill

Emplacement : `.claude/skills/mcp-oauth-creator/`

```
mcp-oauth-creator/
├── SKILL.md                          # Front-matter + workflow 4 phases + garde-fous
├── reference/
│   ├── oauth-pattern.md              # Single-user OAuth 2.1 + PKCE expliqué
│   ├── streamable-http.md            # Transport MCP HTTP + sessions + Bearer (pattern Express)
│   ├── transports.md                 # Décision stdio vs HTTP + table comparative
│   ├── tool-conventions.md           # Repris de mcp-builder (naming, schemas, annotations)
│   └── evaluation.md                 # 10 questions QA + adaptation Bearer auth HTTP
└── templates/
    ├── package.json.tmpl             # Bun + Express + @modelcontextprotocol/sdk + zod
    ├── tsconfig.json
    ├── .env.example                  # PORT, PUBLIC_URL, ALLOWED_REDIRECT_URIS
    ├── .gitignore.tmpl
    ├── README.md.tmpl                # Quickstart : install, dev-tunnel, claude.ai connect
    ├── src/
    │   ├── index.ts.tmpl             # Dispatcher : argv/env → stdio | http
    │   ├── server-factory.ts         # createServer() → McpServer + registerAllTools
    │   ├── tools/
    │   │   └── index.ts.tmpl         # registerAllTools(server) — vide, à remplir
    │   ├── transport/
    │   │   ├── stdio.ts              # runStdio(server) — StdioServerTransport
    │   │   └── http.ts               # runHttp(server) — Express + OAuth + Streamable
    │   ├── oauth/
    │   │   ├── provider.ts           # SingleUserOAuthProvider (clone direct agent-brain)
    │   │   └── routes.ts             # /.well-known/oauth*, /authorize, /token
    │   └── config/
    │       └── user-config.ts        # ~/.config/{name}/config.json (chmod 0o600)
    └── scripts/
        ├── dev-tunnel.sh             # cloudflared tunnel + écrit PUBLIC_URL dans .env
        └── run-evals.ts              # Harness eval HTTP+Bearer (port TS de evaluation.py)
```

### Front-matter `SKILL.md`

```yaml
name: mcp-oauth-creator
description: Build a production-ready MCP server with TypeScript supporting both stdio (local clients like Claude Desktop) and HTTP + OAuth 2.1 (remote clients like claude.ai, ChatGPT, Managed Agents). Single-user OAuth pattern, Bun + Hono runtime, scaffolded from validated templates. Use when the user wants to expose an MCP server to OAuth-capable MCP clients.
```

## 4. Structure du projet scaffolded (output)

```
<project-name>/
├── package.json                      # bin: mcp-{name}, mcp-{name}-http
├── tsconfig.json
├── .env                              # PORT=3000, PUBLIC_URL=, ALLOWED_REDIRECT_URIS=https://claude.ai/api/mcp/auth_callback,https://chatgpt.com/...,http://localhost:*
├── .gitignore                        # .env, dist/, node_modules/
├── README.md
├── src/
│   ├── index.ts                      # Dispatcher
│   ├── server-factory.ts
│   ├── tools/index.ts                # ← Claude écrit les tools ici
│   ├── transport/{stdio,http}.ts
│   ├── oauth/{provider,routes}.ts
│   └── config/user-config.ts
└── scripts/{dev-tunnel.sh,run-evals.ts}
```

### Modes d'invocation

**Stdio (Claude Desktop / Claude Code)** :
```json
{ "mcpServers": { "foo": { "command": "bunx", "args": ["mcp-foo"] } } }
```

**HTTP + OAuth (claude.ai / ChatGPT)** :
```bash
bun run dev:http              # bun src/index.ts http
bash scripts/dev-tunnel.sh    # expose via cloudflared, écrit PUBLIC_URL
# puis : connecter dans claude.ai → Settings → MCP → Add custom connector
```

### Dispatcher `src/index.ts`

```ts
const mode = process.argv[2] ?? process.env.MCP_TRANSPORT ?? 'stdio';
const server = createServer();
if (mode === 'http') await runHttp(server);
else await runStdio(server);
```

## 5. Workflow Claude (déclenché à l'invocation du skill)

### Phase 1 — Discovery & Planning (no code)
1. Lire `reference/oauth-pattern.md` + `reference/transports.md`
2. Demander à l'utilisateur : nom du MCP, API/service wrappé, tools à exposer, clients cibles (stdio / http / both)
3. Charger doc externe via Context7/WebFetch si API tierce
4. Produire un plan : liste outils + signatures + auth scheme de l'API amont (distinct de l'OAuth du MCP)

### Phase 2 — Scaffold
1. `mkdir <project>/ && cd <project>/`
2. Copier `templates/` → projet, substituer `{name}` et `{description}`
3. `bun install`
4. Créer `.env` depuis `.env.example`, remplir defaults
5. **Checkpoint** : `bun run dev` (stdio) + test avec `npx @modelcontextprotocol/inspector`

### Phase 3 — Implémentation des tools
1. Lire `reference/tool-conventions.md`
2. Pour chaque tool : `server.tool(name, zodSchema, handler)` dans `src/tools/index.ts`
3. Handler : appelle service amont, formate la réponse MCP
4. **Checkpoint** : MCP Inspector stdio → chaque tool testé manuellement

### Phase 4 — HTTP + OAuth + Evals
1. `bun run dev:http` + `bash scripts/dev-tunnel.sh` → récupérer `PUBLIC_URL`
2. Vérifier `GET {PUBLIC_URL}/.well-known/oauth-authorization-server` → 200
3. Connecter claude.ai MCP custom connector → valider flow OAuth complet (authorize → callback → token → premier tool call)
4. Écrire 10 questions QA dans `evals/questions.xml`
5. `bun scripts/run-evals.ts --transport=http` → score

## 6. Garde-fous (règles explicites du SKILL.md)

- ❌ Ne JAMAIS committer `.env` ni `~/.config/{name}/config.json`
- ❌ Ne JAMAIS implémenter multi-tenant (single-user only ; rediriger l'utilisateur vers un autre pattern si demandé)
- ❌ Ne JAMAIS désactiver PKCE
- ✅ Toujours tester stdio AVANT http (debug plus rapide)
- ✅ Toujours pinner la version `@modelcontextprotocol/sdk` dans `package.json.tmpl`

## 7. Hors scope (explicite)

- Multi-tenant OAuth (DCR, refresh tokens, consent UI) → futur skill `mcp-oauth-creator-multi`
- Python (FastMCP) → futur skill séparé
- Déploiement prod (Docker, k8s, Cloudflare Workers) → arrêt au tunnel dev
- DB intégrée → l'utilisateur ajoute s'il en a besoin
- Logo/branding du connector dans claude.ai

## 8. Risques & mitigations

| Risque | Mitigation |
|---|---|
| SDK MCP évolue, templates cassent | Version pinnée + note "tester avec MCP Inspector après bump" |
| Cloudflared down/lent | `dev-tunnel.sh` documente alternatives (ngrok, Tailscale Funnel) |
| Token leak via `.env` commité | `.gitignore.tmpl` inclut `.env` + rappel doc |
| SDK Express pattern + Bun runtime → comportements subtils | `reference/streamable-http.md` montre le pattern Express exact ; smoke test Bun-on-Express en CI |

## 9. Décisions ouvertes (au scaffold, pas au skill)

- Nom du package npm (skill demande à l'utilisateur)
- Auth amont (l'API que le MCP wrappe a son propre scheme — API key, OAuth, etc. — distinct de l'OAuth exposé par le MCP)

## 10. Critères de succès

Le skill est validé quand :
1. Une invocation `/skill mcp-oauth-creator` produit un projet TS qui compile (`bun run build`) sans erreur
2. Le projet scaffolded démarre en stdio et répond à `tools/list` via MCP Inspector
3. Le projet scaffolded démarre en HTTP, expose les `.well-known/oauth-*`, et claude.ai peut s'y connecter via custom connector OAuth
4. Au moins 1 tool exemple répond correctement via les deux transports
5. Le harness `run-evals.ts` exécute les 10 questions et produit un score
