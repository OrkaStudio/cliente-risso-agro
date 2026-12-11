# CLAUDE.md — Troppero (Risso Agro)

Las reglas de este repo están en **[AGENTS.md](./AGENTS.md)**, un solo archivo para Claude, Codex y cualquier otra IA. Leelo entero antes de trabajar.

@AGENTS.md

Lo propio de Claude Code:

- Flujo con el cerebro: `/intake` (desde `orka-brain`) → trabajar → `pnpm build` → `/post` → commit del repo → commit de `orka-brain`. No commitear sin `/post`.
- Para regenerar tipos tras una migración también vale el MCP de Supabase (`generate_typescript_types`), pero sólo contra la base local o con el OK de Lau o Fran: nunca toques prod.
