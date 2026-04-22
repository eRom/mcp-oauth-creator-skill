# Key files — mcp-oauth-creator-skill

_Maj : 2026-04-22_

## Skill — entry point

- `.claude/skills/mcp-oauth-creator/SKILL.md` — Workflow 4 phases (Discovery → Scaffold → Tools → HTTP+Evals) + garde-fous non-négociables. Front-matter avec `name` + `description`. C'est CE fichier que Claude Code lit en premier quand le skill est invoqué.

## Reference docs (chargées à la demande par Claude au runtime)

- `.claude/skills/mcp-oauth-creator/reference/transports.md` — Table de décision stdio vs HTTP, instructions d'invocation utilisateur
- `.claude/skills/mcp-oauth-creator/reference/oauth-pattern.md` — Flow OAuth complet (claude.ai → MCP), persistence config, whitelist redirect_uri
- `.claude/skills/mcp-oauth-creator/reference/streamable-http.md` — Pourquoi Express (pas Hono), sessions stateful, Bearer middleware, CORS
- `.claude/skills/mcp-oauth-creator/reference/tool-conventions.md` — Naming `{service}_{action}_{resource}`, Zod schemas, 4 annotations, pagination
- `.claude/skills/mcp-oauth-creator/reference/evaluation.md` — Format `evals/questions.xml`, harness TS

## Templates — build infra

- `.claude/skills/mcp-oauth-creator/templates/package.json.tmpl` — Deps (`@modelcontextprotocol/sdk: ^1.0.4`, `express: ^5.0.0`, `zod: ^3.23.8`), bin (`mcp-{{name}}`, `mcp-{{name}}-http`), scripts (`build`, `dev`, `dev:http`, `tunnel`, `evals`, `typecheck`)
- `.claude/skills/mcp-oauth-creator/templates/tsconfig.json` — strict + exactOptionalPropertyTypes + noUncheckedIndexedAccess, ESNext modules
- `.claude/skills/mcp-oauth-creator/templates/.env.example` — `PORT`, `MCP_PUBLIC_URL` (commenté), `ALLOWED_REDIRECT_URIS` (commenté)
- `.claude/skills/mcp-oauth-creator/templates/.gitignore.tmpl` — `.env`, `node_modules`, `dist`
- `.claude/skills/mcp-oauth-creator/templates/README.md.tmpl` — Quickstart utilisateur final

## Templates — code TypeScript

- `.claude/skills/mcp-oauth-creator/templates/src/index.ts.tmpl` — Dispatcher : `process.argv[2] ?? process.env.MCP_TRANSPORT ?? 'stdio'` → `runStdio` ou `runHttp`
- `.claude/skills/mcp-oauth-creator/templates/src/server-factory.ts.tmpl` — `createServer()` → `new McpServer({name: '{{name}}', version: '0.1.0'})` + `registerAllTools(server)`
- `.claude/skills/mcp-oauth-creator/templates/src/tools/index.ts.tmpl` — `registerAllTools(server)` avec un tool `{{name}}_ping` d'exemple. C'est ICI que Claude écrit les vrais tools du MCP en Phase 3
- `.claude/skills/mcp-oauth-creator/templates/src/transport/stdio.ts` — `runStdio(server)` minimal (5 lignes)
- `.claude/skills/mcp-oauth-creator/templates/src/transport/http.ts` — `runHttp()`, mount mcpAuthRouter + Bearer middleware + sessions Streamable HTTP per-session via factory + endpoints `/health`, `/mcp/stream` POST/GET/DELETE
- `.claude/skills/mcp-oauth-creator/templates/src/oauth/provider.ts` — `SingleUserOAuthProvider` : implémente `OAuthServerProvider` du SDK. PKCE, codes TTL 2min, pas de DCR, pas de refresh
- `.claude/skills/mcp-oauth-creator/templates/src/config/user-config.ts.tmpl` — Persistence `~/.config/{{name}}/config.json` chmod 0o600. Fonctions : `getStreamToken`, `regenerateStreamToken`, `getOAuthClient`, `regenerateOAuthClient`, `getPublicUrl`, `setPublicUrl`, `getAllowedRedirectUris`

## Templates — scripts

- `.claude/skills/mcp-oauth-creator/templates/scripts/dev-tunnel.sh` — Lance `cloudflared tunnel --url localhost:$PORT`, parse l'URL trycloudflare, écrit `MCP_PUBLIC_URL=...` dans `.env`. Exécutable (`chmod +x`)
- `.claude/skills/mcp-oauth-creator/templates/scripts/run-evals.ts` — Squelette : parser XML `evals/questions.xml` + scoring contains/expected_tools. L'agent loop Anthropic SDK est laissé à compléter par le user

## Spec & plan

- `docs/superpowers/specs/2026-04-22-mcp-oauth-creator-design.md` — Spec validée (10 décisions clés, structure, workflow, hors-scope)
- `docs/superpowers/plans/2026-04-22-mcp-oauth-creator.md` — Plan d'implémentation 15 tasks bite-sized

## Git & config

- `CLAUDE.md` — Section `## Gerber` (slug `mcp-oauth-creator-skill`) + section `## Contexte projet (.cave)`
- `.cave/.gerber-slug` — Contient `mcp-oauth-creator-skill\n` (lu par hooks gerber)
