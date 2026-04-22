# Patterns — mcp-oauth-creator-skill

_Maj : 2026-04-22_

## Conventions skill

### Structure de dossier
- `SKILL.md` racine du skill (jamais ailleurs)
- `reference/*.md` pour la doc chargée à la demande (instructions à Claude)
- `templates/` pour les fichiers à copier dans les projets scaffoldés

### Templates : `.tmpl` vs `.ts`
- **`.tmpl`** = contient des placeholders `{{name}}` et/ou `{{description}}` à substituer au scaffold (`sed s/{{name}}/foo/g`). Extension `.tmpl` retirée à la copie.
- **`.ts` brut** (sans `.tmpl`) = fichier paramétré au runtime (constructeur, options) — copié tel quel.

Exemple : `oauth/provider.ts` est brut (paramétré via constructor), `user-config.ts.tmpl` contient `{{name}}` (path `~/.config/{{name}}/...`).

### Substitution placeholders au scaffold
```bash
find . -type f \( -name "*.tmpl" -o -name "*.ts" -o -name "*.json" -o -name "*.md" -o -name ".env.example" \) \
  -exec sed -i '' 's/{{name}}/<value>/g; s/{{description}}/<value>/g' {} \;
find . -name "*.tmpl" | while read f; do mv "$f" "${f%.tmpl}"; done
[ -f .gitignore.tmpl ] && mv .gitignore.tmpl .gitignore
```

## Conventions code (templates produits)

### Naming
- **MCP server name** : `{name}` (slug, kebab-case)
- **Tool name** : `{service}_{action}_{resource}` (snake_case), ex `linear_create_issue`
- **Bin** : `mcp-{name}` (stdio default), `mcp-{name}-http` (alias HTTP)
- **Config dir** : `~/.config/{name}/` (chmod implicite via writeFileSync)

### Imports ESM
- Tous les imports internes utilisent `.js` (résolution post-build) : `import { x } from './foo.js'`
- TS résout via `moduleResolution: "bundler"`

### Sécurité OAuth (non-négociable)
- `randomBytes(N)` du `node:crypto` (jamais Math.random)
- `chmod 0o600` sur `config.json` (writeFileSync `mode` + chmodSync explicite)
- PKCE obligatoire (code_challenge stocké, vérifié via `challengeForAuthorizationCode`)
- `redirect_uri` whitelisté (claude.ai + claude.com par défaut, surchargeable via env `ALLOWED_REDIRECT_URIS`)
- `exchangeRefreshToken` throw "not supported"
- `registerClient` absent (pas de DCR)
- Code TTL 2 min, prune lazy à chaque `authorize()`
- Token TTL 365 jours (effectivement statique)

### HTTP / Sessions
- Mode **stateful obligatoire** (SDK ne supporte pas stateless Streamable HTTP)
- Header `mcp-session-id` identifie la session
- Chaque `initialize` → nouveau `StreamableHTTPServerTransport` + nouveau `McpServer` via **factory** (le SDK n'autorise qu'un transport par McpServer)
- Cleanup auto via `transport.onclose`
- CORS permissif (`Allow-Origin: *`) — claude.ai/ChatGPT depuis browser, headers exposés : `WWW-Authenticate`, `mcp-session-id`

### Réponses MCP
- Toujours `return { content: [{ type: 'text', text: ... }] }` (le SDK valide le shape)
- JSON volumineux : `JSON.stringify(result, null, 2)` dans `text`

### Annotations tool (4 obligatoires)
- `readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint` — toutes à remplir, jamais omises

## Workflow utilisateur (skill consumer)

1. Phase 1 — Discovery : lire les refs, demander nom/scope au user
2. Phase 2 — Scaffold : copier templates, substitute, `bun install`, smoke test stdio via Inspector
3. Phase 3 — Tools : ajouter dans `src/tools/index.ts`, tester via Inspector
4. Phase 4 — HTTP + OAuth : `bun run dev:http` + `scripts/dev-tunnel.sh` + connect claude.ai

**Toujours stdio AVANT http** (debug 10× plus rapide).

## Conventions commit

Style observé (15 commits du skill) :
- `feat(skill): <description>` pour ajout fichier/feature
- `doc(skill): reference/<file>.md` pour docs reference
- `fix(skill): <description>` pour correction
- `spec: <description>` pour modifs spec
- `plan: <description>` pour plan
- Footer obligatoire : `Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>`

## Méthodologie session

Pattern superpowers utilisé :
- `brainstorming` (questions one-at-a-time, 7 décisions structurantes)
- `writing-plans` (15 tasks bite-sized, code inline complet, zero placeholder)
- `subagent-driven-development` (batché pragmatiquement : T1-T6 + T7-T12 + T13 par subagent, T14 self, T15 manuel)
