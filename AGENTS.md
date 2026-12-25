# AGENTS.md

- Gameplay changes go in `DESIGN.md` first, then into `typescript/`, `cpp/` and `blood/` together. Tests compare the maps; `bun run parity <driver>` in `typescript/` compares play.
- Before pushing, run `bun run verify` in `typescript/` and `scripts/check.sh` in `cpp/` and `blood/`.
- Don't turn lint rules off in config. If a bad pattern recurs, add a rule.
- Conventional commit messages.
