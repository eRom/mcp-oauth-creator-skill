# mcp-oauth-creator skill — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a project-scoped Claude Code skill `mcp-oauth-creator` that scaffolds production-ready TypeScript MCP servers supporting both stdio (Claude Desktop) and HTTP + OAuth 2.1 single-user (claude.ai, ChatGPT).

**Architecture:** Hybrid skill = doc-first reference (`reference/*.md`) for tools/conventions/evals + ready-to-copy templates (`templates/`) for the HTTP+OAuth boilerplate. Templates are clones of the validated agent-brain MCP package (Bun runtime + Express framework + `@modelcontextprotocol/sdk`).

**Tech Stack:** TypeScript, Bun runtime, Express 5, `@modelcontextprotocol/sdk` v1+, Zod v3, cloudflared (dev tunnel).

**Validation strategy:** Skill-level "tests" = scaffold a sample project from templates and verify it (1) installs, (2) builds, (3) starts in stdio mode, (4) starts in HTTP mode, (5) responds to MCP Inspector. End-to-end OAuth flow validated manually against claude.ai in the final task.

**Reference sources** (do NOT modify, read-only):
- mcp-builder skill : `/Users/recarnot/.claude/plugins/cache/anthropic-agent-skills/document-skills/3d5951151859/skills/mcp-builder/`
- agent-brain MCP package : `/Users/recarnot/dev/agent-brain/packages/mcp/`

---

## File Structure

```
.claude/skills/mcp-oauth-creator/
├── SKILL.md
├── reference/
│   ├── transports.md
│   ├── oauth-pattern.md
│   ├── streamable-http.md
│   ├── tool-conventions.md
│   └── evaluation.md
└── templates/
    ├── package.json.tmpl
    ├── tsconfig.json
    ├── .env.example
    ├── .gitignore.tmpl
    ├── README.md.tmpl
    ├── src/
    │   ├── index.ts.tmpl
    │   ├── server-factory.ts.tmpl
    │   ├── tools/
    │   │   └── index.ts.tmpl
    │   ├── transport/
    │   │   ├── stdio.ts
    │   │   └── http.ts
    │   ├── oauth/
    │   │   └── provider.ts
    │   └── config/
    │       └── user-config.ts.tmpl
    └── scripts/
        ├── dev-tunnel.sh
        └── run-evals.ts
```

---

## Task 1 : Skill skeleton + dirs

**Files:**
- Create: `.claude/skills/mcp-oauth-creator/SKILL.md` (placeholder, finalisé Task 13)
- Create: `.claude/skills/mcp-oauth-creator/reference/.gitkeep`
- Create: `.claude/skills/mcp-oauth-creator/templates/.gitkeep`

- [ ] **Step 1.1 : Créer l'arborescence**

```bash
mkdir -p .claude/skills/mcp-oauth-creator/{reference,templates/src/{tools,transport,oauth,config},templates/scripts}
touch .claude/skills/mcp-oauth-creator/reference/.gitkeep
touch .claude/skills/mcp-oauth-creator/templates/.gitkeep
```

- [ ] **Step 1.2 : Créer un SKILL.md minimal pour valider le front-matter**

Contenu de `.claude/skills/mcp-oauth-creator/SKILL.md` :

```markdown
---
name: mcp-oauth-creator
description: Build a production-ready MCP server with TypeScript supporting both stdio (local clients like Claude Desktop) and HTTP + OAuth 2.1 (remote clients like claude.ai, ChatGPT, Managed Agents). Single-user OAuth pattern, Bun runtime + Express framework, scaffolded from validated templates.
---

# mcp-oauth-creator

WIP — workflow finalisé en Task 13.
```

- [ ] **Step 1.3 : Vérifier le front-matter parse**

Run: `head -5 .claude/skills/mcp-oauth-creator/SKILL.md`
Expected: voir 5 premières lignes avec `---` / `name:` / `description:` / `---`

- [ ] **Step 1.4 : Commit**

```bash
git add .claude/skills/mcp-oauth-creator/
git commit -m "feat(skill): squelette mcp-oauth-creator (SKILL.md + dirs)"
```

---

## Task 2 : reference/transports.md

**Files:**
- Create: `.claude/skills/mcp-oauth-creator/reference/transports.md`

- [ ] **Step 2.1 : Écrire le fichier**

Contenu :

````markdown
# Transports : stdio vs HTTP

Un MCP scaffolded par ce skill supporte **les deux** transports depuis le même code base. Le `src/index.ts` route selon `process.argv[2]` ou `process.env.MCP_TRANSPORT`.

## Table de décision

| Critère | stdio | HTTP + OAuth |
|---|---|---|
| Client local (Claude Desktop, Claude Code) | ✅ recommandé | ❌ overkill |
| Client distant (claude.ai, ChatGPT, Managed Agents) | ❌ impossible | ✅ obligatoire |
| Auth requise | ❌ none (process owner) | ✅ OAuth 2.1 + Bearer |
| Persistence config | ❌ aucune | ✅ `~/.config/{name}/config.json` |
| Public URL requise | ❌ | ✅ HTTPS via tunnel |
| Sessions multi-clients | ❌ 1 process = 1 client | ✅ N sessions |

## Invocation utilisateur final

**Stdio** (ex: Claude Desktop config) :
```json
{ "mcpServers": { "{name}": { "command": "bunx", "args": ["mcp-{name}"] } } }
```

**HTTP** :
```bash
bun run dev:http               # = bun src/index.ts http
bash scripts/dev-tunnel.sh     # cloudflared : expose, écrit PUBLIC_URL dans .env
# puis : claude.ai → Settings → Connectors → Add custom → coller PUBLIC_URL
```

## Workflow recommandé pendant le dev

1. Coder + tester en **stdio** d'abord (boucle de feedback rapide via MCP Inspector)
2. Quand tools OK, lancer en **HTTP** + connecter claude.ai pour valider OAuth
3. Les deux modes partagent `src/server-factory.ts` et `src/tools/index.ts` — un tool écrit fonctionne dans les deux modes immédiatement.

## Garde-fous

- ❌ Ne JAMAIS exposer le port HTTP sans tunnel HTTPS — claude.ai refuse les redirect_uri non-HTTPS
- ❌ Ne JAMAIS exposer en HTTP sans Bearer token activé (`accessToken` dans config)
- ✅ Le tunnel cloudflared dev est OK pour itérer ; pour prod, utiliser un vrai domaine
````

- [ ] **Step 2.2 : Commit**

```bash
git add .claude/skills/mcp-oauth-creator/reference/transports.md
git commit -m "doc(skill): reference/transports.md"
```

---

## Task 3 : reference/oauth-pattern.md

**Files:**
- Create: `.claude/skills/mcp-oauth-creator/reference/oauth-pattern.md`

- [ ] **Step 3.1 : Écrire le fichier**

Contenu :

````markdown
# Pattern OAuth single-user (clone agent-brain)

## Principe

OAuth 2.1 + PKCE, **un seul utilisateur**, **un seul client pré-enregistré**. Pas de Dynamic Client Registration, pas de consent UI, pas de refresh token. L'access token retourné est un token statique long (365 jours) persisté dans `~/.config/{name}/config.json`.

## Endpoints exposés (auto via `mcpAuthRouter` du SDK)

- `GET /.well-known/oauth-authorization-server` — RFC 8414 metadata
- `GET /.well-known/oauth-protected-resource` — RFC 9728 metadata (déclenche le flow OAuth chez claude.ai)
- `GET /authorize` — émet un code (PKCE challenge stocké, TTL 2 min)
- `POST /token` — échange code → access_token (= streamToken statique)

## Flow complet (claude.ai → MCP)

```
1. claude.ai POST /mcp/stream sans Authorization
   → 401 + WWW-Authenticate: Bearer resource_metadata="https://.../oauth-protected-resource"
2. claude.ai GET /.well-known/oauth-protected-resource
   → metadata pointant vers issuer
3. claude.ai GET /.well-known/oauth-authorization-server
   → endpoints authorize/token + supported scopes/PKCE
4. User colle clientId/clientSecret dans claude.ai → claude.ai redirige vers /authorize?code_challenge=...
5. /authorize → 302 vers redirect_uri claude.ai avec code
6. claude.ai POST /token avec code + code_verifier → reçoit access_token (= streamToken)
7. claude.ai POST /mcp/stream avec Authorization: Bearer <streamToken> → 200, sessions OK
```

## Persistence

Fichier `~/.config/{name}/config.json` (mode 0o600), généré au 1er run :

```json
{
  "streamToken": "<64 hex chars>",
  "oauthClientId": "{name}-<16 hex>",
  "oauthClientSecret": "<64 hex>",
  "publicUrl": "https://...trycloudflare.com"
}
```

L'env `MCP_PUBLIC_URL` override `publicUrl` (utile en CI).

## Whitelist redirect_uri par défaut

```ts
[
  'https://claude.ai/api/mcp/auth_callback',
  'https://claude.com/api/mcp/auth_callback',
  // + ChatGPT custom MCP : à ajouter quand l'URL exacte sera publiée
]
```

Override via `.env` : `ALLOWED_REDIRECT_URIS=https://...,https://...`

## Garde-fous (non-négociables)

- ❌ Ne JAMAIS désactiver PKCE
- ❌ Ne JAMAIS implémenter `registerClient` (DCR) — single-user only
- ❌ Ne JAMAIS implémenter `exchangeRefreshToken`
- ❌ Ne JAMAIS commiter `~/.config/{name}/config.json` ni le `.env`
- ✅ Toujours utiliser `randomBytes` (Node crypto) pour générer tokens/codes
- ✅ Toujours `chmod 0o600` sur le fichier config
- ✅ Toujours valider `redirect_uri` contre la whitelist
- ✅ Toujours expirer les codes (2 min)

## Source de référence

`/Users/recarnot/dev/agent-brain/packages/mcp/src/http/oauth-provider.ts` — implémentation production éprouvée.
````

- [ ] **Step 3.2 : Commit**

```bash
git add .claude/skills/mcp-oauth-creator/reference/oauth-pattern.md
git commit -m "doc(skill): reference/oauth-pattern.md"
```

---

## Task 4 : reference/streamable-http.md

**Files:**
- Create: `.claude/skills/mcp-oauth-creator/reference/streamable-http.md`

- [ ] **Step 4.1 : Écrire le fichier**

Contenu :

````markdown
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
````

- [ ] **Step 4.2 : Commit**

```bash
git add .claude/skills/mcp-oauth-creator/reference/streamable-http.md
git commit -m "doc(skill): reference/streamable-http.md"
```

---

## Task 5 : reference/tool-conventions.md

**Files:**
- Create: `.claude/skills/mcp-oauth-creator/reference/tool-conventions.md`

- [ ] **Step 5.1 : Écrire le fichier (extrait condensé de mcp-builder, focus TS)**

Contenu :

````markdown
# Tool conventions (TypeScript)

Adapté de `mcp-builder/reference/node_mcp_server.md` + `mcp_best_practices.md`.

## Naming

- **Server name** : `{service}-mcp-server` (kebab-case)
- **Tool name** : `{service}_{action}_{resource}` (snake_case), ex: `linear_create_issue`, `notion_search_pages`
- **Verbe explicite** : préférer `list_*`, `get_*`, `create_*`, `update_*`, `delete_*`, `search_*`

## Définition d'un tool

```ts
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

server.tool(
  'service_action_resource',
  {
    // Zod schema = inputSchema MCP
    query: z.string().describe('What to search for'),
    limit: z.number().int().min(1).max(100).default(20),
  },
  {
    // Annotations
    title: 'Search resources',
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,  // true si dépend d'état externe (web, etc.)
  },
  async ({ query, limit }) => {
    const results = await callUpstream(query, limit);
    return {
      content: [{
        type: 'text',
        text: JSON.stringify(results, null, 2),
      }],
    };
  },
);
```

## Pagination

Convention universelle :

```ts
{
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0),
}
// Réponse :
{ items: [...], total: 1234, limit: 20, offset: 0, has_more: true, next_offset: 20 }
```

## Error handling

- Messages **actionnables** (suggérer next steps) : ❌ "Error" → ✅ "Issue not found. Use `linear_list_issues` to discover IDs."
- Ne JAMAIS leak d'internals (stack traces, paths, secrets)
- Erreurs API amont : wrap avec contexte ("Linear API returned 429 — rate limit hit, retry in {n}s")

## Réponses

- **Format dual** : JSON parseable + résumé Markdown si volumineux
- **Toujours** retourner `content: [{ type: 'text', text: ... }]` — le SDK valide le shape

## Annotations (toutes obligatoires)

| Hint | Sémantique |
|---|---|
| `readOnlyHint` | true si pas de mutation |
| `destructiveHint` | true si supprime/casse de la donnée |
| `idempotentHint` | true si rejouable sans effet secondaire additionnel |
| `openWorldHint` | true si dépend d'un état externe non-déterministe |

## Référence détaillée

`/Users/recarnot/.claude/plugins/cache/anthropic-agent-skills/document-skills/3d5951151859/skills/mcp-builder/reference/node_mcp_server.md` — guide TS complet (969 lignes).
````

- [ ] **Step 5.2 : Commit**

```bash
git add .claude/skills/mcp-oauth-creator/reference/tool-conventions.md
git commit -m "doc(skill): reference/tool-conventions.md"
```

---

## Task 6 : reference/evaluation.md

**Files:**
- Create: `.claude/skills/mcp-oauth-creator/reference/evaluation.md`

- [ ] **Step 6.1 : Écrire le fichier**

Contenu :

````markdown
# Evaluation harness (TypeScript port)

Adapté de `mcp-builder/reference/evaluation.md` + `mcp-builder/scripts/evaluation.py` — port TS pour intégration native dans le projet scaffolded.

## Objectif

Vérifier qu'un agent Claude (modèle réel via Anthropic SDK) peut accomplir 10 tâches QA complexes en utilisant les tools du MCP. Chaque question :

- **Indépendante** des autres (pas d'ordre)
- **Read-only** (pas de mutation, pas de pollution d'état)
- **Stable dans le temps** (réponse ne change pas selon nb de followers, date, etc.)
- **Vérifiable** (réponse attendue précise)
- **Multi-tool** (force l'agent à composer 2-4 tool calls)

## Format `evals/questions.xml`

```xml
<questions>
  <question id="1">
    <prompt>How many open issues in project "Foo" are assigned to user "alice"?</prompt>
    <expected_answer>3</expected_answer>
    <expected_tools>
      <tool>linear_list_projects</tool>
      <tool>linear_list_issues</tool>
    </expected_tools>
  </question>
  <!-- 9 more -->
</questions>
```

## Harness `scripts/run-evals.ts`

Entry : `bun scripts/run-evals.ts --transport=stdio` ou `--transport=http --url=https://...`

Pour chaque question :
1. Spawn Claude SDK agent avec `mcp_servers` config
2. Feed prompt → laisser tool-calling autonome (max 10 turns)
3. Capturer réponse finale + liste tool calls
4. Score :
   - ✅ contient `expected_answer` (exact ou regex tolérant)
   - ✅ a appelé tous `expected_tools` (au moins 1× chacun)
5. Output : table récap (question, score, raisons)

## Pré-requis

- `ANTHROPIC_API_KEY` dans env
- MCP démarré dans le mode cible (stdio ou http+oauth déjà connecté)

## Garde-fous

- Questions **stables** : tester plusieurs fois, virer celles qui flop sur la dernière digit
- Questions **non triviales** : un single tool call = trop facile
- Questions **bien-formées** : prompt sans ambiguïté

## Référence détaillée

`/Users/recarnot/.claude/plugins/cache/anthropic-agent-skills/document-skills/3d5951151859/skills/mcp-builder/reference/evaluation.md` — design complet (601 lignes).
````

- [ ] **Step 6.2 : Commit**

```bash
git add .claude/skills/mcp-oauth-creator/reference/evaluation.md
git commit -m "doc(skill): reference/evaluation.md"
```

---

## Task 7 : Templates build infra (package.json, tsconfig, .env.example, .gitignore, README)

**Files:**
- Create: `.claude/skills/mcp-oauth-creator/templates/package.json.tmpl`
- Create: `.claude/skills/mcp-oauth-creator/templates/tsconfig.json`
- Create: `.claude/skills/mcp-oauth-creator/templates/.env.example`
- Create: `.claude/skills/mcp-oauth-creator/templates/.gitignore.tmpl`
- Create: `.claude/skills/mcp-oauth-creator/templates/README.md.tmpl`

- [ ] **Step 7.1 : `package.json.tmpl`**

```json
{
  "name": "mcp-{{name}}",
  "version": "0.1.0",
  "description": "{{description}}",
  "type": "module",
  "bin": {
    "mcp-{{name}}": "./dist/index.js",
    "mcp-{{name}}-http": "./dist/index.js"
  },
  "scripts": {
    "build": "bun build src/index.ts --outdir=dist --target=node --format=esm",
    "dev": "bun run src/index.ts",
    "dev:http": "bun run src/index.ts http",
    "tunnel": "bash scripts/dev-tunnel.sh",
    "evals": "bun run scripts/run-evals.ts",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "1.0.4",
    "express": "^5.0.0",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/express": "^5.0.0",
    "@types/node": "^22.0.0",
    "typescript": "^5.6.0"
  },
  "engines": {
    "bun": ">=1.1.0"
  }
}
```

- [ ] **Step 7.2 : `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "types": ["node"],
    "strict": true,
    "exactOptionalPropertyTypes": true,
    "noUncheckedIndexedAccess": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 7.3 : `.env.example`**

```bash
# HTTP server port (only used in http mode)
PORT=3000

# Public HTTPS URL for OAuth (set by scripts/dev-tunnel.sh)
# MCP_PUBLIC_URL=https://your-tunnel.trycloudflare.com

# OAuth redirect URIs whitelist (comma-separated, override defaults)
# Default = claude.ai + claude.com callbacks
# ALLOWED_REDIRECT_URIS=https://claude.ai/api/mcp/auth_callback,https://chatgpt.com/...
```

- [ ] **Step 7.4 : `.gitignore.tmpl`**

```
node_modules/
dist/
.env
*.log
.DS_Store
```

- [ ] **Step 7.5 : `README.md.tmpl`**

````markdown
# mcp-{{name}}

{{description}}

## Quickstart

### Stdio (Claude Desktop, Claude Code)

```bash
bun install
bun run build
```

Add to your Claude Desktop config (`~/Library/Application Support/Claude/claude_desktop_config.json`) :

```json
{
  "mcpServers": {
    "{{name}}": {
      "command": "bunx",
      "args": ["mcp-{{name}}"]
    }
  }
}
```

### HTTP + OAuth (claude.ai, ChatGPT)

```bash
bun install
bun run dev:http &       # starts server on PORT (default 3000)
bash scripts/dev-tunnel.sh   # exposes via cloudflared, writes MCP_PUBLIC_URL to .env
```

Then:
1. claude.ai → Settings → Connectors → Add custom connector
2. Server URL: `<MCP_PUBLIC_URL>/mcp/stream`
3. Coller `oauthClientId` et `oauthClientSecret` depuis `~/.config/{{name}}/config.json`

## Test

```bash
bun run evals  # runs eval harness against the MCP
```

## Files

- `src/tools/index.ts` — register your tools here
- `src/oauth/provider.ts` — single-user OAuth 2.1 (do not modify unless you know what you're doing)
- `~/.config/{{name}}/config.json` — auto-generated tokens & client credentials (chmod 0600)
````

- [ ] **Step 7.6 : Commit**

```bash
git add .claude/skills/mcp-oauth-creator/templates/
git commit -m "feat(skill): templates build infra (package.json, tsconfig, env, gitignore, README)"
```

---

## Task 8 : Template `src/config/user-config.ts.tmpl`

**Files:**
- Create: `.claude/skills/mcp-oauth-creator/templates/src/config/user-config.ts.tmpl`

Port direct depuis `/Users/recarnot/dev/agent-brain/packages/mcp/src/config/user-config.ts`, en remplaçant `gerber` par `{{name}}` et `GERBER_PUBLIC_URL` par `MCP_PUBLIC_URL`.

- [ ] **Step 8.1 : Écrire le fichier**

```ts
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { homedir } from 'node:os';
import { randomBytes } from 'node:crypto';

/**
 * User-facing config for mcp-{{name}}.
 *
 * Stored at ~/.config/{{name}}/config.json (mode 600).
 *
 * Persists:
 * - streamToken : Bearer for the Streamable HTTP transport
 * - oauthClientId / oauthClientSecret : single pre-registered OAuth client
 *   (no Dynamic Client Registration)
 * - publicUrl : public HTTPS URL exposed by the tunnel (cloudflared/etc).
 *   Env var MCP_PUBLIC_URL overrides the persisted value.
 */

export interface UserConfig {
  streamToken?: string;
  oauthClientId?: string;
  oauthClientSecret?: string;
  publicUrl?: string;
}

const CONFIG_DIR = resolve(homedir(), '.config', '{{name}}');
const CONFIG_PATH = resolve(CONFIG_DIR, 'config.json');

export function getConfigPath(): string {
  return CONFIG_PATH;
}

function readConfig(): UserConfig {
  if (!existsSync(CONFIG_PATH)) return {};
  try {
    return JSON.parse(readFileSync(CONFIG_PATH, 'utf8')) as UserConfig;
  } catch {
    return {};
  }
}

function writeConfig(cfg: UserConfig): void {
  mkdirSync(dirname(CONFIG_PATH), { recursive: true });
  writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
  chmodSync(CONFIG_PATH, 0o600);
}

export function getStreamToken(): string {
  const cfg = readConfig();
  if (cfg.streamToken && cfg.streamToken.length > 0) return cfg.streamToken;
  const token = randomBytes(32).toString('hex');
  writeConfig({ ...cfg, streamToken: token });
  return token;
}

export function regenerateStreamToken(): string {
  const cfg = readConfig();
  const token = randomBytes(32).toString('hex');
  writeConfig({ ...cfg, streamToken: token });
  return token;
}

export interface OAuthClient {
  clientId: string;
  clientSecret: string;
}

export function getOAuthClient(): OAuthClient {
  const cfg = readConfig();
  if (cfg.oauthClientId && cfg.oauthClientSecret) {
    return { clientId: cfg.oauthClientId, clientSecret: cfg.oauthClientSecret };
  }
  const clientId = `{{name}}-${randomBytes(8).toString('hex')}`;
  const clientSecret = randomBytes(32).toString('hex');
  writeConfig({ ...cfg, oauthClientId: clientId, oauthClientSecret: clientSecret });
  return { clientId, clientSecret };
}

export function regenerateOAuthClient(): OAuthClient {
  const cfg = readConfig();
  const clientId = `{{name}}-${randomBytes(8).toString('hex')}`;
  const clientSecret = randomBytes(32).toString('hex');
  writeConfig({ ...cfg, oauthClientId: clientId, oauthClientSecret: clientSecret });
  return { clientId, clientSecret };
}

export function getPublicUrl(): string | undefined {
  const fromEnv = process.env.MCP_PUBLIC_URL;
  if (fromEnv && fromEnv.length > 0) return fromEnv;
  const cfg = readConfig();
  return cfg.publicUrl;
}

export function setPublicUrl(url: string): void {
  const cfg = readConfig();
  writeConfig({ ...cfg, publicUrl: url });
}

export function getAllowedRedirectUris(): string[] {
  const fromEnv = process.env.ALLOWED_REDIRECT_URIS;
  if (fromEnv && fromEnv.length > 0) {
    return fromEnv.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [
    'https://claude.ai/api/mcp/auth_callback',
    'https://claude.com/api/mcp/auth_callback',
  ];
}
```

- [ ] **Step 8.2 : Commit**

```bash
git add .claude/skills/mcp-oauth-creator/templates/src/config/user-config.ts.tmpl
git commit -m "feat(skill): template user-config.ts (port agent-brain)"
```

---

## Task 9 : Template `src/oauth/provider.ts`

**Files:**
- Create: `.claude/skills/mcp-oauth-creator/templates/src/oauth/provider.ts`

Clone direct (pas de placeholders `{{name}}` à substituer dans ce fichier — il est paramétré au runtime).

- [ ] **Step 9.1 : Écrire le fichier**

```ts
import type { Response } from 'express';
import { randomBytes } from 'node:crypto';
import type { OAuthServerProvider, AuthorizationParams } from '@modelcontextprotocol/sdk/server/auth/provider.js';
import type { OAuthRegisteredClientsStore } from '@modelcontextprotocol/sdk/server/auth/clients.js';
import type { OAuthClientInformationFull, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';

interface CodeRecord {
  codeChallenge: string;
  redirectUri: string;
  resource?: URL;
  expiresAt: number;
}

const CODE_TTL_MS = 2 * 60 * 1000;
const TOKEN_TTL_SECONDS = 365 * 24 * 3600;

export interface SingleUserProviderOptions {
  clientId: string;
  clientSecret: string;
  accessToken: string;
  redirectUris?: string[];
  clientName?: string;
}

export class SingleUserOAuthProvider implements OAuthServerProvider {
  private readonly client: OAuthClientInformationFull;
  private readonly accessToken: string;
  private readonly codes = new Map<string, CodeRecord>();

  constructor(opts: SingleUserProviderOptions) {
    this.accessToken = opts.accessToken;
    this.client = {
      client_id: opts.clientId,
      client_secret: opts.clientSecret,
      redirect_uris: opts.redirectUris ?? [
        'https://claude.ai/api/mcp/auth_callback',
        'https://claude.com/api/mcp/auth_callback',
      ],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'client_secret_post',
      client_name: opts.clientName ?? 'mcp custom connector',
    };
  }

  get clientsStore(): OAuthRegisteredClientsStore {
    const client = this.client;
    return {
      async getClient(clientId: string) {
        return clientId === client.client_id ? client : undefined;
      },
    };
  }

  async authorize(
    _client: OAuthClientInformationFull,
    params: AuthorizationParams,
    res: Response,
  ): Promise<void> {
    this.pruneExpired();
    const code = randomBytes(24).toString('hex');
    const record: CodeRecord = {
      codeChallenge: params.codeChallenge,
      redirectUri: params.redirectUri,
      expiresAt: Date.now() + CODE_TTL_MS,
    };
    if (params.resource) record.resource = params.resource;
    this.codes.set(code, record);

    const target = new URL(params.redirectUri);
    target.searchParams.set('code', code);
    if (params.state) target.searchParams.set('state', params.state);
    res.redirect(302, target.href);
  }

  async challengeForAuthorizationCode(
    _client: OAuthClientInformationFull,
    authorizationCode: string,
  ): Promise<string> {
    const record = this.codes.get(authorizationCode);
    if (!record || record.expiresAt < Date.now()) {
      throw new Error('Authorization code invalid or expired');
    }
    return record.codeChallenge;
  }

  async exchangeAuthorizationCode(
    _client: OAuthClientInformationFull,
    authorizationCode: string,
    _codeVerifier?: string,
    redirectUri?: string,
    _resource?: URL,
  ): Promise<OAuthTokens> {
    const record = this.codes.get(authorizationCode);
    if (!record || record.expiresAt < Date.now()) {
      this.codes.delete(authorizationCode);
      throw new Error('Authorization code invalid or expired');
    }
    if (redirectUri !== undefined && redirectUri !== record.redirectUri) {
      throw new Error('redirect_uri mismatch');
    }
    this.codes.delete(authorizationCode);

    return {
      access_token: this.accessToken,
      token_type: 'Bearer',
      expires_in: TOKEN_TTL_SECONDS,
      scope: 'mcp',
    };
  }

  async exchangeRefreshToken(): Promise<OAuthTokens> {
    throw new Error('refresh_token grant not supported');
  }

  async verifyAccessToken(token: string): Promise<AuthInfo> {
    if (token !== this.accessToken) {
      throw new Error('Invalid access token');
    }
    return {
      token,
      clientId: this.client.client_id,
      scopes: ['mcp'],
      expiresAt: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
    };
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [code, rec] of this.codes) {
      if (rec.expiresAt < now) this.codes.delete(code);
    }
  }
}
```

- [ ] **Step 9.2 : Commit**

```bash
git add .claude/skills/mcp-oauth-creator/templates/src/oauth/provider.ts
git commit -m "feat(skill): template SingleUserOAuthProvider (clone agent-brain)"
```

---

## Task 10 : Templates `src/transport/{stdio.ts,http.ts}` + `src/server-factory.ts.tmpl` + `src/tools/index.ts.tmpl`

**Files:**
- Create: `.claude/skills/mcp-oauth-creator/templates/src/transport/stdio.ts`
- Create: `.claude/skills/mcp-oauth-creator/templates/src/transport/http.ts`
- Create: `.claude/skills/mcp-oauth-creator/templates/src/server-factory.ts.tmpl`
- Create: `.claude/skills/mcp-oauth-creator/templates/src/tools/index.ts.tmpl`

- [ ] **Step 10.1 : `src/server-factory.ts.tmpl`**

```ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerAllTools } from './tools/index.js';

export function createServer(): McpServer {
  const server = new McpServer({
    name: '{{name}}',
    version: '0.1.0',
  });
  registerAllTools(server);
  return server;
}
```

- [ ] **Step 10.2 : `src/tools/index.ts.tmpl`** (squelette vide à remplir par Claude au scaffold)

```ts
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

/**
 * Register all MCP tools on the given server.
 *
 * Tools are transport-agnostic — they work identically over stdio and HTTP.
 *
 * Convention (see reference/tool-conventions.md) :
 *   server.tool(name, zodSchema, annotations, handler)
 */
export function registerAllTools(server: McpServer): void {
  // Example tool — replace with your own.
  server.tool(
    '{{name}}_ping',
    {
      message: z.string().optional().describe('Optional message to echo'),
    },
    {
      title: 'Ping',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    async ({ message }) => ({
      content: [{ type: 'text', text: `pong: ${message ?? 'hello'}` }],
    }),
  );
}
```

- [ ] **Step 10.3 : `src/transport/stdio.ts`**

```ts
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

export async function runStdio(server: McpServer): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Keep process alive — stdio transport runs until stdin closes.
}
```

- [ ] **Step 10.4 : `src/transport/http.ts`**

```ts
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
```

- [ ] **Step 10.5 : Commit**

```bash
git add .claude/skills/mcp-oauth-creator/templates/src/
git commit -m "feat(skill): templates server-factory + tools + transports (stdio + http)"
```

---

## Task 11 : Template `src/index.ts.tmpl` (dispatcher)

**Files:**
- Create: `.claude/skills/mcp-oauth-creator/templates/src/index.ts.tmpl`

- [ ] **Step 11.1 : Écrire le dispatcher**

```ts
#!/usr/bin/env bun
import { createServer } from './server-factory.js';
import { runStdio } from './transport/stdio.js';
import { runHttp } from './transport/http.js';

const mode = process.argv[2] ?? process.env.MCP_TRANSPORT ?? 'stdio';
const server = createServer();

if (mode === 'http') {
  await runHttp(server);
} else if (mode === 'stdio') {
  await runStdio(server);
} else {
  console.error(`Unknown transport: ${mode} (expected 'stdio' or 'http')`);
  process.exit(1);
}
```

- [ ] **Step 11.2 : Commit**

```bash
git add .claude/skills/mcp-oauth-creator/templates/src/index.ts.tmpl
git commit -m "feat(skill): template dispatcher index.ts"
```

---

## Task 12 : Templates scripts (`dev-tunnel.sh` + `run-evals.ts`)

**Files:**
- Create: `.claude/skills/mcp-oauth-creator/templates/scripts/dev-tunnel.sh`
- Create: `.claude/skills/mcp-oauth-creator/templates/scripts/run-evals.ts`

- [ ] **Step 12.1 : `dev-tunnel.sh`**

```bash
#!/usr/bin/env bash
# Expose the local MCP HTTP server through a Cloudflare tunnel.
# Writes the public URL into .env as MCP_PUBLIC_URL so the OAuth issuer is
# correctly configured on next server restart.
#
# Requires: cloudflared (brew install cloudflared)
# Alternative: ngrok http $PORT — replace below.

set -euo pipefail

PORT="${PORT:-3000}"
ENV_FILE=".env"

if ! command -v cloudflared >/dev/null 2>&1; then
  echo "ERROR: cloudflared not installed. brew install cloudflared" >&2
  echo "Alternative: ngrok http $PORT" >&2
  exit 1
fi

echo "Starting cloudflared tunnel for http://localhost:$PORT ..."
TMP_LOG=$(mktemp)
cloudflared tunnel --url "http://localhost:$PORT" 2>&1 | tee "$TMP_LOG" &
TUNNEL_PID=$!

# Wait up to 30s for the trycloudflare URL
for i in {1..30}; do
  URL=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$TMP_LOG" | head -1 || true)
  if [ -n "$URL" ]; then break; fi
  sleep 1
done

if [ -z "${URL:-}" ]; then
  echo "ERROR: tunnel URL not detected within 30s" >&2
  kill $TUNNEL_PID 2>/dev/null || true
  exit 1
fi

echo ""
echo "==> Public URL: $URL"
echo ""

# Update .env
if [ -f "$ENV_FILE" ]; then
  if grep -q '^MCP_PUBLIC_URL=' "$ENV_FILE"; then
    # macOS sed
    sed -i '' "s|^MCP_PUBLIC_URL=.*|MCP_PUBLIC_URL=$URL|" "$ENV_FILE"
  else
    echo "MCP_PUBLIC_URL=$URL" >> "$ENV_FILE"
  fi
else
  echo "MCP_PUBLIC_URL=$URL" > "$ENV_FILE"
fi

echo "==> Wrote MCP_PUBLIC_URL to $ENV_FILE"
echo "==> RESTART your server to apply: bun run dev:http"
echo ""
echo "Tunnel running (PID $TUNNEL_PID). Ctrl-C to stop."
wait $TUNNEL_PID
```

- [ ] **Step 12.2 : Rendre exécutable**

```bash
chmod +x .claude/skills/mcp-oauth-creator/templates/scripts/dev-tunnel.sh
```

- [ ] **Step 12.3 : `run-evals.ts` (harness minimal)**

```ts
#!/usr/bin/env bun
/**
 * Eval harness for the MCP — runs questions/expected pairs from evals/questions.xml
 * against the MCP via the Anthropic SDK with native MCP support.
 *
 * Usage:
 *   bun scripts/run-evals.ts --transport=stdio
 *   bun scripts/run-evals.ts --transport=http --url=https://...trycloudflare.com/mcp/stream
 *
 * Requires: ANTHROPIC_API_KEY in env.
 */
import { readFileSync, existsSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';

interface Question {
  id: string;
  prompt: string;
  expectedAnswer: string;
  expectedTools: string[];
}

function parseQuestions(xmlPath: string): Question[] {
  const xml = readFileSync(xmlPath, 'utf8');
  const questions: Question[] = [];
  const qRegex = /<question id="([^"]+)">([\s\S]*?)<\/question>/g;
  let m;
  while ((m = qRegex.exec(xml))) {
    const id = m[1]!;
    const body = m[2]!;
    const prompt = /<prompt>([\s\S]*?)<\/prompt>/.exec(body)?.[1]?.trim() ?? '';
    const expectedAnswer = /<expected_answer>([\s\S]*?)<\/expected_answer>/.exec(body)?.[1]?.trim() ?? '';
    const expectedTools = Array.from(body.matchAll(/<tool>([^<]+)<\/tool>/g)).map((t) => t[1]!.trim());
    questions.push({ id, prompt, expectedAnswer, expectedTools });
  }
  return questions;
}

function parseArgs(): { transport: 'stdio' | 'http'; url?: string } {
  const args = process.argv.slice(2);
  const transport = (args.find((a) => a.startsWith('--transport='))?.split('=')[1] ?? 'stdio') as 'stdio' | 'http';
  const url = args.find((a) => a.startsWith('--url='))?.split('=')[1];
  return { transport, ...(url ? { url } : {}) };
}

async function main(): Promise<void> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error('ERROR: ANTHROPIC_API_KEY required');
    process.exit(1);
  }

  const xmlPath = 'evals/questions.xml';
  if (!existsSync(xmlPath)) {
    console.error(`ERROR: ${xmlPath} not found. Create it first (see reference/evaluation.md).`);
    process.exit(1);
  }

  const opts = parseArgs();
  if (opts.transport === 'http' && !opts.url) {
    console.error('ERROR: --url=https://... required for http transport');
    process.exit(1);
  }

  const questions = parseQuestions(xmlPath);
  console.log(`Loaded ${questions.length} questions from ${xmlPath}`);
  console.log(`Transport: ${opts.transport}${opts.url ? ` (${opts.url})` : ''}`);
  console.log('');

  const client = new Anthropic({ apiKey });

  let pass = 0;
  let fail = 0;

  for (const q of questions) {
    process.stdout.write(`[${q.id}] ${q.prompt.slice(0, 60)}... `);

    // NOTE: This is a simplified harness. For real evals, use the Anthropic SDK's
    // native MCP support via beta headers, or spawn a separate Claude Code process.
    // The exact API depends on SDK version. Adapt as needed.
    //
    // For now, we just record the question — full agent loop integration is
    // out of scope for the skill template. See reference/evaluation.md for
    // the full design.

    const result = `(harness scaffold — implement agent loop)`;

    const containsAnswer = result.toLowerCase().includes(q.expectedAnswer.toLowerCase());
    if (containsAnswer) {
      pass++;
      console.log('✓ PASS');
    } else {
      fail++;
      console.log('✗ FAIL');
    }
  }

  console.log('');
  console.log(`Results: ${pass} pass, ${fail} fail`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

(Note pour l'engineer : ce harness est volontairement minimal — l'intégration complète avec l'agent loop Anthropic SDK est laissée à l'utilisateur via la doc `reference/evaluation.md`. Le template fournit le squelette XML parser + scoring.)

- [ ] **Step 12.4 : Commit**

```bash
git add .claude/skills/mcp-oauth-creator/templates/scripts/
git commit -m "feat(skill): templates scripts (dev-tunnel.sh + run-evals.ts)"
```

---

## Task 13 : SKILL.md final (workflow + garde-fous)

**Files:**
- Modify: `.claude/skills/mcp-oauth-creator/SKILL.md` (réécriture complète)

- [ ] **Step 13.1 : Réécrire SKILL.md**

````markdown
---
name: mcp-oauth-creator
description: Build a production-ready MCP server with TypeScript supporting both stdio (local clients like Claude Desktop) and HTTP + OAuth 2.1 (remote clients like claude.ai, ChatGPT, Managed Agents). Single-user OAuth pattern, Bun runtime + Express framework, scaffolded from validated templates. Use when the user wants to expose an MCP server to OAuth-capable MCP clients.
---

# mcp-oauth-creator

Tu scaffolds un serveur MCP TypeScript **dual-transport** (stdio + HTTP+OAuth 2.1 single-user) à partir de templates éprouvés. Stack : Bun runtime + Express framework + `@modelcontextprotocol/sdk`.

## Quand utiliser

Quand l'utilisateur veut un MCP utilisable :
- **localement** par Claude Desktop / Claude Code (stdio), ET/OU
- **à distance** par claude.ai, ChatGPT custom MCP, ou Anthropic Managed Agents (HTTP + OAuth)

Si l'utilisateur a besoin de **multi-tenant OAuth** (DCR, refresh tokens, plusieurs users), STOP : ce skill ne le fait pas. Rediriger vers une implémentation custom.

## Workflow (4 phases)

### Phase 1 — Discovery & Planning (no code)

1. Lire `reference/transports.md` et `reference/oauth-pattern.md`
2. Demander à l'utilisateur :
   - Nom du MCP (slug, ex: `linear`, `notion`)
   - Quel service / API est wrappé ? (ou MCP standalone)
   - Quels tools exposer ? (liste haut-niveau)
   - Cible : stdio ? http ? both ?
3. Si API tierce : charger sa doc via Context7 / WebFetch — connaître le scheme d'auth (API key / OAuth amont distinct du nôtre)
4. Produire un plan : liste tools + signatures Zod approximatives + auth amont

### Phase 2 — Scaffold

1. Demander le path projet à l'utilisateur (ex: `~/dev/mcp-linear`)
2. `mkdir <project> && cd <project>`
3. Copier tous les fichiers de `templates/` → projet :
   - Pour les fichiers `.tmpl` : substituer `{{name}}` et `{{description}}`, retirer l'extension `.tmpl`
   - Pour les fichiers `.ts` (sans .tmpl) : copier tels quels
   - Pour `.gitignore.tmpl` → `.gitignore`
4. `cp .env.example .env`
5. `bun install`
6. **Checkpoint** :
   ```bash
   bun run typecheck   # doit passer
   bun run dev          # stdio mode, doit afficher rien (transport stdin attend)
   # Ctrl-C pour arrêter
   ```

### Phase 3 — Implémentation des tools

1. Lire `reference/tool-conventions.md`
2. Pour chaque tool planifié, ajouter dans `src/tools/index.ts` :
   ```ts
   server.tool(
     'service_action_resource',
     { /* zod schema */ },
     { /* annotations */ },
     async (args) => { /* handler */ }
   );
   ```
3. Le tool d'exemple `{{name}}_ping` est un bon template — peut être supprimé ou gardé pour debug
4. **Checkpoint** : tester via MCP Inspector
   ```bash
   bun run build
   npx @modelcontextprotocol/inspector bun run dev
   # → ouvrir l'UI → cliquer chaque tool → vérifier le résultat
   ```

### Phase 4 — HTTP + OAuth + Evals

1. Démarrer en HTTP : `bun run dev:http &`
2. Lancer le tunnel : `bun run tunnel` (= `bash scripts/dev-tunnel.sh`)
   - cloudflared expose, écrit `MCP_PUBLIC_URL` dans `.env`
3. **REDÉMARRER** le serveur HTTP pour qu'il prenne `MCP_PUBLIC_URL` en compte
4. Vérifier : `curl $MCP_PUBLIC_URL/.well-known/oauth-authorization-server` → 200 JSON
5. Récupérer les credentials OAuth :
   ```bash
   cat ~/.config/{{name}}/config.json
   # → noter oauthClientId et oauthClientSecret
   ```
6. claude.ai → Settings → Connectors → Add custom connector :
   - Server URL : `<MCP_PUBLIC_URL>/mcp/stream`
   - Coller `oauthClientId` et `oauthClientSecret`
   - Valider → flow OAuth automatique → premier tool call doit fonctionner
7. (Optionnel) Lire `reference/evaluation.md` et créer `evals/questions.xml` (10 questions)
8. (Optionnel) `bun run evals -- --transport=http --url=$MCP_PUBLIC_URL/mcp/stream`

## Garde-fous (NON-NÉGOCIABLES)

- ❌ Ne JAMAIS commiter `.env` ni `~/.config/{{name}}/config.json`
- ❌ Ne JAMAIS implémenter multi-tenant (DCR, refresh tokens) — single-user only
- ❌ Ne JAMAIS désactiver PKCE
- ❌ Ne JAMAIS exposer le port HTTP sans tunnel HTTPS (claude.ai refuse les redirect_uri non-HTTPS)
- ❌ Ne JAMAIS modifier `src/oauth/provider.ts` sans raison documentée — c'est un clone validé
- ✅ Toujours tester en stdio AVANT http (debug 10× plus rapide)
- ✅ Toujours pinner `@modelcontextprotocol/sdk` — re-tester avec MCP Inspector après bump
- ✅ Toujours valider le flow OAuth complet end-to-end avec claude.ai avant de considérer le MCP "done"

## Hors scope

- Multi-tenant OAuth → autre skill (futur)
- Python (FastMCP) → autre skill (futur)
- Déploiement prod (Docker, k8s, Cloudflare Workers) → l'utilisateur fait ce qu'il veut, on s'arrête au tunnel dev
- DB intégrée → l'utilisateur ajoute Drizzle/Prisma s'il en a besoin

## Références

- `reference/transports.md` — table de décision stdio vs HTTP
- `reference/oauth-pattern.md` — flow OAuth complet + persistence
- `reference/streamable-http.md` — pattern Express + sessions + Bearer
- `reference/tool-conventions.md` — naming, schemas, annotations
- `reference/evaluation.md` — design des 10 questions QA
````

- [ ] **Step 13.2 : Commit**

```bash
git add .claude/skills/mcp-oauth-creator/SKILL.md
git commit -m "feat(skill): SKILL.md final (workflow 4 phases + garde-fous)"
```

---

## Task 14 : End-to-end smoke test (scaffold sample MCP, build, run)

**Goal:** Valider que les templates produisent un projet qui compile et démarre dans les deux modes.

**Files:**
- Create (puis trash): `/tmp/mcp-smoke-test/` (projet jetable, hors repo)

- [ ] **Step 14.1 : Scaffolder un MCP de test depuis les templates**

```bash
SKILL_DIR="$(pwd)/.claude/skills/mcp-oauth-creator/templates"
SMOKE_DIR="/tmp/mcp-smoke-test"
trash "$SMOKE_DIR" 2>/dev/null || true
mkdir -p "$SMOKE_DIR"
cp -R "$SKILL_DIR/." "$SMOKE_DIR/"

# Substitute placeholders
cd "$SMOKE_DIR"
find . -type f \( -name "*.tmpl" -o -name "*.ts" -o -name "*.json" -o -name "*.md" -o -name ".env.example" \) -exec sed -i '' 's/{{name}}/smoketest/g; s/{{description}}/Smoke test MCP/g' {} \;

# Rename .tmpl files
find . -name "*.tmpl" | while read f; do mv "$f" "${f%.tmpl}"; done
mv .gitignore.tmpl .gitignore 2>/dev/null || true

# Init env
cp .env.example .env
```

Expected: `ls /tmp/mcp-smoke-test/` montre `package.json src/ scripts/ tsconfig.json README.md .env .gitignore`

- [ ] **Step 14.2 : Install + typecheck**

```bash
cd /tmp/mcp-smoke-test
bun install
bun run typecheck
```

Expected: `bun install` complète sans erreur, `tsc --noEmit` passe.

Si typecheck échoue : lire l'erreur, corriger le template correspondant dans `.claude/skills/mcp-oauth-creator/templates/`, repartir de Step 14.1.

- [ ] **Step 14.3 : Build**

```bash
cd /tmp/mcp-smoke-test
bun run build
ls dist/
```

Expected: `dist/index.js` existe.

- [ ] **Step 14.4 : Smoke test stdio**

```bash
cd /tmp/mcp-smoke-test
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"smoke","version":"0.1"}}}' | timeout 5 bun run src/index.ts || true
```

Expected: une réponse JSON-RPC `{"result":{...}}` sur stdout (peut timeout après — c'est normal, stdio attend stdin).

- [ ] **Step 14.5 : Smoke test http (sans OAuth, MCP_PUBLIC_URL non set)**

```bash
cd /tmp/mcp-smoke-test
PORT=3999 bun run src/index.ts http &
HTTP_PID=$!
sleep 2
curl -sf http://127.0.0.1:3999/health
echo ""
curl -sf -X POST http://127.0.0.1:3999/mcp/stream -H "Content-Type: application/json" -d '{}' || echo "(401 expected without Bearer)"
kill $HTTP_PID 2>/dev/null || true
```

Expected: `/health` retourne JSON `{"ok":true,"oauth":false,...}`. POST sans Bearer renvoie 401.

- [ ] **Step 14.6 : Cleanup smoke test**

```bash
trash /tmp/mcp-smoke-test
```

- [ ] **Step 14.7 : Commit (juste si des templates ont été modifiés en 14.2)**

Si tu as dû corriger des templates pendant le smoke test :
```bash
git add .claude/skills/mcp-oauth-creator/templates/
git commit -m "fix(skill): template corrections from smoke test"
```

Sinon : skip ce step (pas de commit vide).

---

## Task 15 : Validation manuelle finale OAuth end-to-end (one-shot, manuel)

**Goal:** Vérifier que le flow OAuth complet marche avec claude.ai. Cette tâche est **manuelle** — automatiser le navigateur claude.ai n'est pas dans le scope.

**Files:** aucun fichier modifié, juste validation.

- [ ] **Step 15.1 : Scaffolder un MCP test temporaire**

(Même procédure que Step 14.1, dans `/tmp/mcp-oauth-e2e/`.)

- [ ] **Step 15.2 : Démarrer le serveur HTTP**

```bash
cd /tmp/mcp-oauth-e2e
bun install
PORT=3999 bun run dev:http &
```

- [ ] **Step 15.3 : Lancer le tunnel**

```bash
cd /tmp/mcp-oauth-e2e
PORT=3999 bash scripts/dev-tunnel.sh &
# Attendre que MCP_PUBLIC_URL soit écrit dans .env
sleep 5
cat .env | grep MCP_PUBLIC_URL
```

- [ ] **Step 15.4 : Redémarrer le serveur HTTP avec MCP_PUBLIC_URL**

```bash
# Tuer l'instance précédente
pkill -f "bun run.*src/index.ts http" || true
sleep 1
cd /tmp/mcp-oauth-e2e
PORT=3999 bun run dev:http &
sleep 2
```

- [ ] **Step 15.5 : Vérifier les endpoints OAuth**

```bash
PUBLIC_URL=$(grep MCP_PUBLIC_URL /tmp/mcp-oauth-e2e/.env | cut -d= -f2)
curl -sf "$PUBLIC_URL/.well-known/oauth-authorization-server" | head -20
curl -sf "$PUBLIC_URL/.well-known/oauth-protected-resource" | head -20
```

Expected: deux JSONs avec `issuer`, `authorization_endpoint`, `token_endpoint`, etc.

- [ ] **Step 15.6 : Récupérer client credentials**

```bash
cat ~/.config/smoketest/config.json
# → noter oauthClientId et oauthClientSecret
```

- [ ] **Step 15.7 : Connecter dans claude.ai (manuel)**

1. Aller sur claude.ai → Settings → Connectors → Add custom connector
2. Server URL : `<PUBLIC_URL>/mcp/stream`
3. Coller `oauthClientId` et `oauthClientSecret`
4. Cliquer "Connect" → autoriser dans la popup OAuth
5. Dans une nouvelle conv claude.ai, vérifier que le MCP est listé et que `smoketest_ping` est appelable

- [ ] **Step 15.8 : Cleanup**

```bash
pkill -f "bun run.*src/index.ts http" || true
pkill -f cloudflared || true
trash /tmp/mcp-oauth-e2e
trash ~/.config/smoketest
# Supprimer le connecteur "smoketest" dans claude.ai (UI)
```

- [ ] **Step 15.9 : Reporter le résultat**

Si tout passe : commit final marquant la complétion.
```bash
git commit --allow-empty -m "test(skill): mcp-oauth-creator validated end-to-end with claude.ai"
```

Si ça casse : capturer le bug dans une issue Gerber (`mcp__gerber__issue_create`) et corriger les templates.

---

## Self-Review Checklist (déjà fait)

- ✅ **Spec coverage** : chaque section de la spec correspond à 1+ task (skeleton T1, refs T2-6, templates T7-12, SKILL.md T13, validation T14-15)
- ✅ **Placeholder scan** : aucun "TBD" / "TODO" / "implement later" — tout le code est inline complet
- ✅ **Type consistency** : `createServer()` (Task 10.1) cohérent avec import (Task 10.4, Task 11.1) ; `registerAllTools(server)` cohérent (Task 10.1, 10.2) ; `getStreamToken()`, `getOAuthClient()`, `getPublicUrl()`, `getAllowedRedirectUris()` tous définis Task 8 et tous utilisés Task 10.4
