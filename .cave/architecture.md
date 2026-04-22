# Architecture — mcp-oauth-creator-skill

_Maj : 2026-04-22_

## Type & objectif

Projet **skill Claude Code** (project-scoped) qui scaffolde des serveurs MCP TypeScript dual-transport :
- **stdio** pour clients locaux (Claude Desktop, Claude Code)
- **HTTP + OAuth 2.1 single-user** pour clients distants (claude.ai, ChatGPT custom MCP, Anthropic Managed Agents)

Le skill est **hybride** :
- **doc-first** pour les conventions (tools, evals, transports)
- **templates** pour le code OAuth/HTTP (boilerplate sécurité-critique = code copié-validé, pas réinventé)

## Stack du skill (meta)

- Skill = markdown (`SKILL.md` + `reference/*.md`) + templates (`*.tmpl` + fichiers TS bruts)
- Pas de runtime propre ; consommé par Claude Code

## Stack des projets scaffoldés (output)

- **Runtime** : Bun ≥ 1.1
- **Framework HTTP** : Express 5 (imposé par l'API Node-style du SDK MCP — Hono pur sur Bun.serve incompatible)
- **MCP SDK** : `@modelcontextprotocol/sdk` ^1.0.4 (résout en pratique vers 1.29.x+)
- **Validation** : Zod 3
- **Tunnel dev** : cloudflared

## Arborescence

```
mcp-oauth-creator-skill/
├── .claude/skills/mcp-oauth-creator/
│   ├── SKILL.md                  # Workflow 4 phases + garde-fous
│   ├── reference/
│   │   ├── transports.md         # stdio vs HTTP (table de décision)
│   │   ├── oauth-pattern.md      # Flow OAuth single-user complet
│   │   ├── streamable-http.md    # Pattern Express + sessions + Bearer
│   │   ├── tool-conventions.md   # Naming, Zod, annotations, pagination
│   │   └── evaluation.md         # Design 10 questions QA + harness
│   └── templates/                # Code copié dans les projets MCP scaffoldés
│       ├── package.json.tmpl     # Bun + Express + SDK + Zod
│       ├── tsconfig.json
│       ├── .env.example
│       ├── .gitignore.tmpl
│       ├── README.md.tmpl
│       ├── src/
│       │   ├── index.ts.tmpl     # Dispatcher stdio|http
│       │   ├── server-factory.ts.tmpl
│       │   ├── tools/index.ts.tmpl
│       │   ├── transport/{stdio,http}.ts
│       │   ├── oauth/provider.ts # SingleUserOAuthProvider (clone agent-brain)
│       │   └── config/user-config.ts.tmpl
│       └── scripts/
│           ├── dev-tunnel.sh     # cloudflared helper
│           └── run-evals.ts      # Harness eval squelette
├── docs/superpowers/
│   ├── specs/2026-04-22-mcp-oauth-creator-design.md
│   └── plans/2026-04-22-mcp-oauth-creator.md       # 15 tasks
├── .cave/                        # Cette cartographie
└── CLAUDE.md                     # Pointeurs Gerber + .cave
```

## Flux de données (dans un projet scaffoldé)

### Mode stdio
```
Claude Desktop ── stdin/stdout JSON-RPC ──> bunx mcp-{name} ── McpServer ── tools/index.ts
```

### Mode HTTP + OAuth
```
claude.ai ──┐
ChatGPT ────┤── HTTPS ──> cloudflared ──> Express(:3000)
             │                              ├── /.well-known/oauth-* (mcpAuthRouter du SDK)
             │                              ├── /authorize, /token (SingleUserOAuthProvider)
             │                              └── /mcp/stream (Bearer middleware ──> StreamableHTTPServerTransport per-session ──> McpServer factory)
             │
             └── ~/.config/{name}/config.json (chmod 600 : streamToken + clientId/Secret + publicUrl)
```

Bearer = `streamToken` statique (TTL 365j), généré au 1er run. OAuth code TTL 2 min, PKCE obligatoire, pas de refresh token, pas de DCR.

## Dépendances externes critiques

- `@modelcontextprotocol/sdk` — SDK officiel, API Express-style imposée
- Node `crypto` (`randomBytes`) — génération tokens/codes
- cloudflared (binaire externe optionnel) — tunnel dev

## Source d'inspiration (port direct)

`/Users/recarnot/dev/agent-brain/packages/mcp/` — implémentation production éprouvée du pattern OAuth single-user. Les fichiers `oauth/provider.ts` et `config/user-config.ts.tmpl` sont des clones quasi-littéraux.
