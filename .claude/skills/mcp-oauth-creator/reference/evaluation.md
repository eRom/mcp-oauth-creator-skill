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
