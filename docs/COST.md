# UNDERSTUDY — Forge LLM & KVS Cost Guard

- **Forge LLM model**: `claude-haiku-4-5-20251001` via `@forge/llm` (`model: [claude]` in `manifest.yml`).
- **Per-installation caps** (enforced in `Settings` + `rehearsalEngine.ts`):
  - `maxTestsPerRun`: `8` (default)
  - `maxLlmCallsPerScenarioPerHour`: `30`
  - `maxCharsPerSource`: `2,400` chars, `topK`: `8`
- **Caching**: SHA-256 key over `(testId, sortedSourceVersions, PROMPT_VERSION, RULE_VERSION)` stored in `@forge/kvs`; invalid-JSON/error runs are never cached.
- **Kill-switch**: `Settings -> Budget & Kill-Switch` disables `@forge/llm` calls immediately while keeping deterministic Truth, Verdict, Gate, and Readiness Report operational.
- **Measured golden-path cost** (live on `one-atlas-zajw.atlassian.net`, `2026-12-16`): `4` LLM calls / `0.0080` cost units for 1 full 4-audience rehearsal pass.
