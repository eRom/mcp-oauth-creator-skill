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
