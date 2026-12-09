# Version 1.1.0 verification

Completed 2026-12-09 on Windows with Node.js 24 and a live UEFN Release 44.00 project.

## Automated suite & package verification

- `npm run verify` passed: package allowlist, skill frontmatter, local Markdown links, and **60/60** unit & integration tests (CLI, MCP wire transport, installer/uninstaller receipts, export privacy boundaries, and UEFN 44.00 Scene Graph regressions).
- Live UEFN Release 44.00 corpus (17 authored `.verse` files + 4 generated `.digest.verse` files = 32,504 lines): `9,857` symbols, `17,580` edges, `0` diagnostics under `--strict`, `406` explicitly tracked unresolved/ambiguous sites.
- Controlled 3-way A/B benchmark (12 isolated runs across small/large read-only and live-compiled coding tasks): `-63.6%` total tokens, `-75.7%` raw tool output read, `-51.9%` tool calls, `-14.1%` wall-clock time, and `100%` first-pass live UEFN `verse_compile` success (`0 errors, 0 warnings`).

## Limits of this evidence

- Unresolved/ambiguous sites (`406` on the tested corpus, largely overloaded builtins like `Print`, `Lerp`, `Clamp`, `Min`, `Max`) remain explicitly surfaced; Versify never claims a complete static call graph or replaces Epic's compiler.
- Benchmark runs were `n=1` per arm on one UEFN project and one model; live Verse compilation was verified while interactive in-game playtesting was not part of the benchmark.
- No project Verse files, generated API digests, graph caches, personal paths, credentials or npm dependencies are included in the distributed package.
