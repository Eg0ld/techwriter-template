# Autoscribe — tenant docs repo

> **This is your own, self-contained project.** This repository is a complete,
> **blank** [Docusaurus](https://docusaurus.io/) starter that ships with the
> Autoscribe engine wired in. The **"Make it your own"** flow creates a *fresh
> repository from this template* in **your** account — it does **not** fork the
> techwriter.ai showcase or point back at it. From the moment it's created, you own
> everything in it: the docs, the config, the theme, the history. The showcase
> you came from is just one example of what this template grows into.

This repository is a **self-building documentation site**. It is a
[Docusaurus](https://docusaurus.io/) knowledge base whose content is written
and kept in sync by an LLM (Claude Code) that watches a separate **code
repository** and turns its merged pull requests into documentation updates.

## What's in the box

Two halves that work together, side by side in this one repo:

1. **A blank Docusaurus site** (the part you see). A minimal, neutral,
   ready-to-build Docusaurus 3.10 + TypeScript starter:

   ```
   package.json            # Docusaurus deps + build scripts (name: "my-docs")
   docusaurus.config.ts    # neutral branding; EDIT the four deploy values up top
   sidebars.ts             # auto-generated from the docs/ folder tree
   tsconfig.json           # extends @docusaurus/tsconfig
   docs/intro.md           # the only page so far — a friendly "Welcome" placeholder
   src/css/custom.css      # light, neutral tweaks on the default Infima theme
   static/                 # favicon, logo, .nojekyll — edit/replace freely
   .gitignore
   ```

   It builds and runs as-is (`npm install && npm start`), and it's **yours to do
   whatever you want with** — rename it, restyle it, delete the placeholder page,
   write pages by hand. Nothing here is special or off-limits.

2. **The Autoscribe engine** (the part that fills it in). The `.github/workflows`
   and `.autoscribe/` directories below. You tell it which code repo to watch in
   [`.autoscribe/config.json`](#configuring-autoscribeconfigjson), and over time
   it writes pages into the blank `docs/` folder and keeps them in sync — opening
   pull requests you review and merge. **You can always edit the Markdown
   yourself too;** the agent and your own edits coexist in the same `docs/` tree.

The two halves are independent: the site builds and deploys even before
Autoscribe has written anything, and you can hand-author the whole thing and
never run the agent if you prefer.

You — the repo owner — never have to write the docs by hand. You review and
merge pull requests. Everything else is GitHub-native:

- **Content** = Markdown/MDX under `docs/` (git is the source of truth).
- **The agent** = Claude Code, running inside **GitHub Actions**.
- **Compute/API key** = your own `ANTHROPIC_API_KEY`, stored as an encrypted
  **repo secret**. The platform never holds it. Or skip Anthropic entirely and
  point the same engine at a model you host — see
  [Choosing an agent runtime](#choosing-an-agent-runtime).
- **The review surface** = a **GitHub Pull Request**. No custom review UI.
- **Hosting** = **GitHub Pages**, redeployed automatically on merge.
- **State** = a single committed `.autoscribe/state.json` + git history.

There is no database, no server to run, and no third-party account beyond
GitHub and your Anthropic key. If you ever want to leave, the entire
project — content, config, run history — is already in this repo.

---

## How it fits together

```
                  ┌──────────────────────────────────────────────┐
                  │           WATCHED repo  (your code)           │
                  │   e.g. github.com/<you>/<your-code-repo>      │
                  └──────────────────────────────────────────────┘
                                      │
                       a PR is merged into the default branch
                                      │
                                      ▼
                   ┌─────────────────────────────────────┐
                   │  repository_dispatch  (GitHub App)  │   ← cross-repo trigger
                   └─────────────────────────────────────┘
                                      │
                                      ▼
   ┌──────────────────────────────────────────────────────────────────────┐
   │                    THIS repo  (your docs site)                         │
   │                                                                        │
   │  .github/workflows/autoscribe-sync.yml   ──runs Claude Code──┐         │
   │                                                              │         │
   │   1. read the merged PR's diff                               │         │
   │   2. classify the doc gap (NO_GAP fast-path is cheap)        │         │
   │   3. if a gap: edit docs/**.md, update sidebars/_category    │         │
   │   4. editorial pass (house style)                            │         │
   │   5. commit to the rolling branch  autoscribe/updates        │         │
   │   6. open or update the standing Draft PR                    │         │
   │   7. append a run-log entry to .autoscribe/state.json        │         │
   │                                                              ▼         │
   │            ┌───────────────────────────────────────────────────────┐  │
   │            │  Draft PR "Documentation updates" (autoscribe/updates)│  │
   │            │  accumulates across many watched-repo PRs             │  │
   │            └───────────────────────────────────────────────────────┘  │
   │                                      │                                 │
   │                  human reviews · clicks "Ready for review" · Merge     │
   │                                      │                                 │
   │                                      ▼                                 │
   │  .github/workflows/pages-deploy.yml   ──build & deploy──┐              │
   └─────────────────────────────────────────────────────────┼────────────┘
                                                             ▼
                                          ┌──────────────────────────────┐
                                          │  GitHub Pages (live site)     │
                                          │  https://<you>.github.io/...  │
                                          └──────────────────────────────┘
```

One-line version:

> **watched PR merged → dispatch → `autoscribe-sync` Action → Draft PR → human merge → `pages-deploy` → live site.**

---

## The workflows

Three do the work, all in `.github/workflows/`: `autoscribe-init` and
`autoscribe-sync` run the agent, and `pages-deploy` is a plain Docusaurus build.
Three more keep the repo healthy: `ci` (build and typecheck on every PR),
`secrets-scan`, and `dependabot-auto-merge`.

### 1. `autoscribe-init.yml` — first build

**Trigger:** manual (`workflow_dispatch`), normally fired once during onboarding.

**What it does:** Claude Code shallow-clones the watched repo, surveys it
(languages, structure, READMEs, public API surface, entry points), proposes a
documentation information architecture, then fans out — capped in **waves** to
control spend — writing one section of Markdown per part of the codebase. An
**editorial pass** unifies voice, front-matter, and cross-links. Only `.md` pages
and `_category_.json` files are accepted from the agent. The first build commits
them to the default branch and publishes the site; later updates arrive as a
draft PR for you to review.

Defaults to a stronger model for this one-time broad pass.

### 2. `autoscribe-sync.yml` — ongoing per-PR sync

**Trigger:** `repository_dispatch` (event type `autoscribe-sync`) sent by the
platform's GitHub App when a PR merges in the watched repo, or by hand
(`workflow_dispatch`) with a PR number. There is no scheduled poll: without the
App, nothing syncs until you run it.

**What it does, per merged PR:**

1. **Fetch** the PR diff, changed files, and title.
2. **Classify the gap.** Claude decides whether the change actually affects the
   docs and, if so, what kind of gap it is:

   | gap type           | meaning                                                        |
   |--------------------|----------------------------------------------------------------|
   | `NO_GAP`           | tests/CI/internal refactor/already documented → stop, cheap    |
   | `MISSING_CONTENT`  | a public surface changed and no page covers the new behaviour  |
   | `OUTDATED_CONTENT` | an existing page contradicts the new behaviour                 |
   | `NEW_PAGE`         | a whole new topic with no parent page                          |
   | `STRUCTURAL`       | the sidebar / IA needs reorganising                            |
   | `STYLE`            | copy-editing only                                              |

   `NO_GAP` is the **common, cheap path** — most PRs cost roughly one small
   model call and never touch the docs.
3. **Locate** the affected pages by searching `docs/` locally.
4. **Edit or create** the Markdown. A new page also updates the sidebar
   (`sidebars.ts` is autogenerated from the folder tree + `_category_.json`, so
   "updating the sidebar" usually means placing the file in the right folder
   with the right `sidebar_position` front-matter).
5. **Editorial pass** for house style on the changed prose.
6. **Commit** to the rolling `autoscribe/updates` branch and open/append the
   standing Draft PR (see below).
7. **Record** the result (PR processed, gap type, files touched, cost, errors)
   in `.autoscribe/state.json` and advance the cursor.

### 3. `pages-deploy.yml` — publish

**Trigger:** `push` to the default branch (i.e. the moment a docs PR merges).

**What it does:** runs `npm install && npm run build` (with a pinned npm 11, so
the install quarantine in `.npmrc` applies) and deploys the static
Docusaurus output to GitHub Pages. No Claude involved. This is what makes the
site go live a minute or two after you click **Merge**.

---

## The GitHub-native drafting model

Autoscribe keeps in-progress edits and their review in **native GitHub
primitives**, so there is no database and no review app to host:

- **One rolling branch — `autoscribe/updates`.** `autoscribe-sync` never opens a
  fresh PR per watched-repo PR. It pushes onto this single long-lived branch.
- **One standing Draft Pull Request** (`autoscribe/updates` → default branch),
  kept in **Draft** state. Each merged watched-repo PR adds commits to it, so
  the draft **accumulates work across many source PRs**, visible, diffable, and
  commentable in git.
- **The PR _is_ the review UI.** GitHub's native diff, line comments,
  suggestions, and approvals are the review tools. Nothing to host.
- **You decide when to publish.** When the accumulated docs look good, mark the
  Draft PR **"Ready for review"** and **Merge** it. `pages-deploy` redeploys.
  Autoscribe then opens a fresh empty Draft PR for the next batch.

Where each piece of state lives:

| What                           | Where                                               |
|--------------------------------|-----------------------------------------------------|
| in-progress doc edits          | the `autoscribe/updates` branch + standing Draft PR |
| suggested changes              | the PR diff itself                                  |
| review decisions               | PR review + merge                                   |
| PR queue / cursor              | `.autoscribe/state.json`                            |
| run logs                       | `.autoscribe/state.json` + git history              |

> **Tip:** treat the Draft PR like an editor's desk. Leave line comments on
> anything Autoscribe got wrong before merging — your comments are visible to
> the next sync run, which can address them.

---

## Where the API key lives

Your `ANTHROPIC_API_KEY` is stored as an **encrypted GitHub Actions repo
secret** on *this* docs repo. It is:

- **Yours.** It is your Anthropic spend and your rate limits.
- **Never on the platform's servers.** Onboarding writes it straight to the repo
  secret via the GitHub API and forgets it.
- **Read only by the Actions runner** at job time, as
  `${{ secrets.ANTHROPIC_API_KEY }}`. It is masked in logs and not exposed to
  forked-PR workflows.

Set or rotate it under **Settings → Secrets and variables → Actions → New
repository secret**, name `ANTHROPIC_API_KEY`.

Other non-secret settings live as **repo variables** (Settings → Secrets and
variables → Actions → *Variables*) or in `.autoscribe/config.json` (below).

---

## Configuring `.autoscribe/config.json`

This file is the project's contract. It travels with the repo, so the whole
configuration is portable. Example:

The authoritative field list is [`.autoscribe/config.schema.json`](.autoscribe/config.schema.json),
which ships alongside it — point your editor at it for inline validation and
docs on every key.

```json
{
  "$schema": "./config.schema.json",
  "watchedRepo": "kibook/s1kd-tools",
  "docsDir": "docs",
  "style": {
    "voice": "plain technical English",
    "audience": "developer"
  },
  "model": "sonnet",
  "initModel": "opus",
  "maxTurns": 40,
  "waveSize": 8,
  "spendCeilingUSD": 10,
  "agent": {
    "runtime": "claude-code",
    "auth": "api_key"
  }
}
```

| Key                          | What it controls                                                                        |
|------------------------------|-----------------------------------------------------------------------------------------|
| `watchedRepo`                | `owner/name` of the code repo to document. **One watched repo per docs site.** Required. |
| `docsDir`                    | Where generated Markdown lives (default `docs`).                                          |
| `style.voice` / `.audience`  | Voice and reader the editorial pass writes for.                                           |
| `model`                      | Model for per-PR sync work — the common, cost-sensitive path.                              |
| `initModel`                  | Model for the one-time full-repo initial build, where capability is worth the cost.       |
| `maxTurns`                   | Hard cap on agent turns per run, passed as `--max-turns`. **The cost control the workflows actually enforce.** Defaults differ per workflow (sync 40, init 200). |
| `waveSize`                   | Intended cap on parallel sub-agents per wave.                                             |
| `spendCeilingUSD`            | Soft ceiling. Checked *after* a run against the observed cost; a breach is recorded in the run log and raised as a workflow warning. `maxTurns` is what bounds a run in progress. |
| `agent.runtime`              | Which agent runs: `claude-code`, `gateway`, or `custom` — see below.                      |
| `agent.auth`                 | `api_key` → `ANTHROPIC_API_KEY`; `subscription` → `CLAUDE_CODE_OAUTH_TOKEN`; `gateway` → `AUTOSCRIBE_GATEWAY_TOKEN`. |
| `agent.baseUrl`              | Required for `gateway`: the Anthropic-compatible endpoint to call.                        |
| `agent.command`              | Required for `custom`: the shell command that runs your own agent.                        |

Anything secret is **not** in this file — credentials are repo secrets.

---

## Choosing an agent runtime

You do not have to use Anthropic's API. `agent.runtime` picks one of three. All
three work on a throwaway copy of the docs with no GitHub token, and only `.md`
pages and `_category_.json` files are accepted back. The two built-in runtimes
also run in Claude Code's restricted mode, with file tools only. A `custom`
command is your own program and gets none of the model secrets, but it is **not
confined**: it runs as the runner's user, with the runner's sudo, while it reads
the watched repo's diffs. A prompt injected through a PR could make it change
files that later steps run, including the guard. Use `custom` only with a
watched repo where you trust everyone who can merge.

### `claude-code` — the built-in default

Anthropic's `@anthropic-ai/claude-code`, talking to Anthropic's API. Set
`agent.auth` to `api_key` (metered `ANTHROPIC_API_KEY`) or `subscription`
(`CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token`, billed against a Claude
Pro/Max plan instead of the API).

### `gateway` — your own model, the same engine

Runs the **same built-in agent loop**, pointed at an endpoint you host. Nothing
reaches Anthropic. You keep the tool restrictions, the turn cap, the state
machine, and the draft-PR flow — only the tokens come from somewhere else.

```json
"model": "qwen2.5-coder:32b",
"initModel": "qwen2.5-coder:32b",
"agent": {
  "runtime": "gateway",
  "baseUrl": "https://litellm.internal.example.com",
  "auth": "gateway"
}
```

The endpoint must speak **Anthropic's Messages API**. A proxy puts that shape in
front of nearly anything — [LiteLLM](https://github.com/BerriAI/litellm),
[claude-code-router](https://github.com/musistudio/claude-code-router), or
Bifrost in front of Ollama, vLLM, llama.cpp, an OpenAI-compatible server, or a
hosted provider. `model` / `initModel` become whatever names your gateway
exposes. Set the `AUTOSCRIBE_GATEWAY_TOKEN` repo secret if your endpoint needs a
bearer token; leave it unset if it doesn't — a model on your own network usually
doesn't.

> **Reachability — read this before pointing it at `localhost`.** The endpoint
> is dialled from a **GitHub Actions runner**, not from your machine. A
> GitHub-hosted runner cannot reach `localhost`, `127.0.0.1`, or a private LAN
> address; the run will fail with a connection error. For a genuinely local
> model, either run a **self-hosted runner** on the same network as the model, or
> expose the endpoint through a tunnel. "Local model" here means *your* hardware,
> not *this* laptop.

Because the run stays on your hardware, `spendCeilingUSD` has nothing to meter —
the cost is your own compute. `maxTurns` still bounds the run.

### `custom` — bring your own agent

Runs `agent.command` — any CLI at all. It receives the task in
`$AUTOSCRIBE_PROMPT` (and `$AUTOSCRIBE_PROMPT_FILE`), plus
`$AUTOSCRIBE_WATCHED_PATH`, `$AUTOSCRIBE_DOCS_DIR`, and `$AUTOSCRIBE_MODEL`, and
brings its own credential. Use this when you want a different agent loop
entirely; use `gateway` when you just want a different model.

---

## State: `.autoscribe/state.json`

A single committed JSON file is the entire per-tenant database. It holds:

- **`cursor`** — the last processed watched-repo PR (so a re-sent event or a
  restart doesn't double-process).
- **`queue`** — PRs seen but not yet synced, with lifecycle status
  (`queued → in_progress → no_gap | drafted | published`).
- **`runLog`** — an append-only record: PRs analysed, gap types, files touched,
  token/cost estimates, and errors. Git history gives you a free, auditable
  timeline of every change the agent made and why.

Because it's a plain committed file, you can read it on GitHub, diff it over
time, or feed it to the platform dashboard via the API. No DB to provision.

---

## Release notes: `docs/changelog.md`

The sync workflow turns the run log into a reader-facing changelog page, so the
docs site carries its own release notes. After each run that produced changes,
step 7c patches the doc PR number back into that run's `runLog` entry and
regenerates `<docsDir>/changelog.md` from the enriched log — newest first, one
section per dated run:

```markdown
## 2026-08-09

documented the new --ignore-invalid-rules flag

**Source:** [owner/name#42](https://github.com/owner/name/pull/42) · [Doc PR #7](https://github.com/you/your-docs/pull/7)

**Pages updated:**

- `docs/cli/compiling-rules.md`
```

That gives you a complete audit trail in both directions: every doc change
traces back to the source PR that caused it, and every source PR traces forward
to the doc PR that documented it. Runs with no gap are recorded in the run log
but produce no changelog entry, so the page stays signal-only.

The page is committed onto the rolling `autoscribe/updates` branch alongside the
doc edits, so it lands in the same review as the content it describes. It is
generated, so don't hand-edit it — change the `summary` in the run log instead.

---

## Repository layout

```
.
├── docs/                        # generated Markdown — the content (git = truth)
│   ├── introduction/
│   ├── core-concepts/
│   └── reference/
├── src/                         # theme CSS and the safe-HTML plugin
├── static/                      # images, favicon, downloads
├── sidebars.ts                  # autogenerated nav (folders + _category_.json)
├── docusaurus.config.ts         # site config (set url/baseUrl for Pages)
├── package.json                 # Docusaurus build scripts
├── LICENSE                      # MIT — this scaffolding is yours to keep and change
├── .autoscribe/
│   ├── config.json              # project config (above)
│   ├── config.schema.json       # authoritative field list for config.json
│   ├── state.json               # cursor + queue + run log
│   ├── state.schema.json        # shape of state.json
│   └── prompts/                 # system prompts appended to the agent per phase
│       ├── init.md              # one-time full-repo build
│       ├── analyze.md           # per-PR gap classification
│       └── editorial.md         # house-style pass
└── .github/workflows/
    ├── autoscribe-init.yml      # one-time first build, committed to the default branch
    ├── autoscribe-sync.yml      # per-merged-PR sync → rolling Draft PR + changelog
    ├── pages-deploy.yml         # build + deploy to GitHub Pages on merge
    ├── ci.yml                   # build and typecheck on every PR
    ├── secrets-scan.yml         # secret scan
    └── dependabot-auto-merge.yml
```

---

## First-time setup checklist

1. **Set the secret.** Settings → Secrets and variables → Actions →
   `ANTHROPIC_API_KEY`.
2. **Point at your code.** Edit `.autoscribe/config.json` → `watchedRepo`.
3. **Set the deploy URL.** In `docusaurus.config.ts`, set `url`, `baseUrl`,
   `organizationName`, and `projectName` for your GitHub Pages address
   (`https://<org>.github.io/<repo>/` → `baseUrl: '/<repo>/'`).
4. **Enable Pages.** Settings → Pages → Source = **GitHub Actions**.
5. **Run the first build.** Actions → **autoscribe-init** → *Run workflow*.
   It commits the first pages to the default branch, and the site deploys.
   Read them there; later changes arrive as a draft PR.
6. **Wire the trigger.** Install the platform's GitHub App on the watched repo.
   Without it, run **autoscribe-sync** by hand with a PR number.

From here it runs itself: merge a PR in your code repo, watch the Draft PR grow,
merge it when you're happy, and the site redeploys.

---

## Local development

```bash
npm install      # no lockfile is committed; .npmrc's quarantine applies with npm 11.10+
npm start        # local dev server with hot reload
npm run build    # production build (what pages-deploy runs)
npm run serve    # preview the production build locally
```

You rarely need this — Autoscribe writes the content and Actions builds it — but
it's here if you want to hand-edit a page or preview before merging.

---

## FAQ

**Does it open a PR for every single watched-repo PR?**
No. It pushes onto one rolling branch and keeps **one** standing Draft PR that
accumulates across many PRs. You merge it when you choose.

**Will it run up my Anthropic bill?**
The `NO_GAP` fast-path keeps most PRs to one cheap call, wave concurrency is
capped, and `maxTurns` is a hard cap on every run. `spendCeilingUSD` adds a soft
ceiling: a run that goes over it is logged and raised as a workflow warning. The
initial full build is the one large job: run `autoscribe-init` with `dry_run` to
preview it first.

**Where does the platform store my key or content?**
Nowhere. The key is a repo secret; the content, config, and run log are all in
this repo. The platform is a stateless convenience, not a lock-in.

**Can I watch more than one repo?**
One watched repo per docs site. Use a second docs repo for a second
codebase.
