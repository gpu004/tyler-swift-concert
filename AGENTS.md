# AGENTS.md

- Gameplay changes go in `DESIGN.md` first, then into `typescript/` and `cpp/` together. Tests compare only the maps.
- Before pushing, run `bun run verify` in `typescript/` and `scripts/check.sh` in `cpp/`.
- Don't turn lint rules off in config. If a bad pattern recurs, add a rule.
- Conventional commit messages.
