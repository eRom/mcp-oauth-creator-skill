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
