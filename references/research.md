# Research and validation

Updated: 2026-12-09. Implementation is original and independent. Epic Games and AI platform vendors do not endorse this package. No Epic digest or private user source is included in the distributable.

## Sources reviewed

- [Epic Verse Glossary](https://dev.epicgames.com/documentation/fortnite/verse-glossary): declaration forms, bracket roles, block formats and language terminology.
- [Epic Writing Simple Code](https://dev.epicgames.com/documentation/fortnite/basics-of-writing-code-4-writing-simple-code-in-verse): line, nested block and indented comments.
- [Epic Coding Device Interactions](https://dev.epicgames.com/documentation/fortnite/coding-device-interactions-in-verse): editable devices, lifecycle methods and event subscriptions.
- Epic UEFN Release 42.00–44.00 ecosystem documentation and live generated digests: Scene Graph `entity`/`component` hierarchies, `(super:)` lifecycle overrides, `castable_subtype` queries (`GetComponent`, `FindDescendantComponents`), parametric `where`-constrained extension methods, inline `@available` base-class attributes, `editable_slider`/`editable_number` attributes, and reflected asset modules.
- Official host/MCP documentation is listed in [installation.md](installation.md).

## Real UEFN corpus

Validated read-only against a live 17-file UEFN project (6,982 authored lines) paired with its 4 generated UEFN Release 44.00 digests (`Verse.digest.verse`, `Fortnite.digest.verse`, `UnrealEngine.digest.verse`, and project asset digests — 25,522 lines, including 373 declarations introduced across UEFN versions 42.00 through 44.00).

All 21 files (9,857 symbols, 17,580 relationship edges) indexed cleanly in `--strict` mode with zero diagnostics. Uncertain or overloaded references remain explicitly visible rather than guessed.

## Repeatable checks

1. Run `npm test` and `npm run verify` from the repository root (isolated temporary fixtures; no UEFN or network needed).
2. Build a live project root with `--vproject` and `--strict` using a temporary output path.
3. Inspect counts, unresolved sites, and source-to-digest links; zero diagnostics does not replace UEFN compilation.
4. Run incremental refresh (`update` / `auto-update`) and confirm unchanged files are reused cleanly.
5. Verify package allowlist via `npm pack --dry-run --ignore-scripts`, skill frontmatter, local links, installer/uninstaller receipts, and MCP stdio JSON-RPC transport.
