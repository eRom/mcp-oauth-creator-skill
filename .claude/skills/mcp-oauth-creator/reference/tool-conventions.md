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
