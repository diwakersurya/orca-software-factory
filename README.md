# Orca Software Factory (`orca-software-factory`)

A visual **Software Factory Control Plane** built on top of **Orca** and **GitHub CLI (`gh`)**. Configure a 9-stage Issue → PR assembly line (supporting **GitHub Issues** and **Jira**, independent locally installed agents per stage, 3-tier sandboxing, holdout scenarios, independent review, and post-PR `watch-pr`) and deploy it to any repository registered in Orca.

## Prerequisites

- [Orca](https://orca.dev) installed and running (`orca status`)
- At least one coding agent installed in Orca (`orca agent installed`)
- [GitHub CLI](https://cli.github.com/) authenticated (`gh auth login`)
- [Bun](https://bun.sh/) `>= 1.3`
- *(Optional)* Orca Jira connection (`orca jira connection`) for Jira intake
- *(Optional)* Docker running for Tier 2 container sandboxing via Orca `environmentRecipes`

## Quick Start

```bash
bun install
bun run serve
```

Open **http://127.0.0.1:4820** (add `--tailnet` to expose over Tailscale as an installable PWA on your phone).

### CLI Commands

```bash
bun run cli doctor             # Check Orca, installed agents, gh, Jira, Docker
bun run cli list               # List configured repo factories
bun run cli preview <id>       # Preview compiled Orca automation command
bun run cli apply <id>         # Deploy / update factory in Orca
```

## Architecture

- `packages/core` — Zod schema for all 9 stages, YAML store (`~/.orca-factory/` + optional repo `.orca-factory.yaml`), stage-prompt & `orca` CLI compiler, drift detector, prerequisite doctor (zero React/HTTP dependencies so a future Orca `worker-panel` plugin can reuse it directly).
- `packages/server` — Local HTTP API + Bun static bundler for the web UI (`--port`, `--tailnet`).
- `packages/web` — React + Meta Astryx UI (neutral light & Material `#121212` dark theme, PWA).

## License

MIT
