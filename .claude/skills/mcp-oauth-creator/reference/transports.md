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
