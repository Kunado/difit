<h1 align="center">
  <img src="public/logo.png" alt="difit" width="260">
</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/difit"><img src="https://img.shields.io/npm/v/difit.svg" alt="npm version"></a>
  <a href="https://github.com/yoshiko-pg/difit/actions/workflows/pr.yml"><img src="https://github.com/yoshiko-pg/difit/actions/workflows/pr.yml/badge.svg" alt="CI"></a>
</p>

<p align="center">
  English | <a href="./README.ja.md">日本語</a> | <a href="./README.zh.md">简体中文</a> | <a href="./README.ko.md">한국어</a>
</p>

![difit screenshot](docs/images/screenshot.png)

**difit** is a CLI tool that lets you view and review local git diffs with a GitHub-style viewer. In addition to clean visuals, comments can be copied as prompts for AI. The local code review tool for the AI era!

## ⚡ Quick Start

Try it first

```bash
npx difit  # View the latest commit diff in WebUI
```

Install and use

```bash
npm install -g difit
difit  # View the latest commit diff in WebUI
```

Enable use from AI agents

```bash
npx skills add yoshiko-pg/difit # Add the Skills to your agent
```

Installed skills include:

- `difit`: ask the user for a review in the difit viewer when the user explicitly opts in to difit
- `difit-review`: review a specific diff or PR and show the findings inside the difit viewer, when the user explicitly asks for difit

## 🚀 Usage

### Basic Usage

```bash
difit <target>                    # View single commit diff
difit <target> [compare-with]     # Compare two commits/branches
```

### Single commit review

```bash
difit          # HEAD (latest) commit
difit 6f4a9b7  # Specific commit
difit feature  # Latest commit on feature branch
```

### Compare two commits

```bash
difit @ main         # Compare with main branch (@ is alias for HEAD)
difit feature main   # Compare branches
difit . origin/main  # Compare working directory with remote main
```

### Special Arguments

difit supports special keywords for common diff scenarios:

```bash
difit .        # All uncommitted changes (staging area + unstaged)
difit staged   # Staging area changes
difit working  # Unstaged changes only
```

### GitHub PR

```bash
difit --pr https://github.com/owner/repo/pull/123
difit --pr https://github.com/owner/repo/pull/456  # added to the same server
```

`--pr` adds the PR to the running difit server (see [Multi-PR Server](#multi-pr-server)) and opens its page. When no server is running, difit starts one in the background first, so each further `--pr` lands in the same server and port. `--comment` and `--clean` apply to the PR being added. To review a PR in a server of its own, as before, add `--standalone`.

`--pr` mode fetches patches by running `gh pr diff --patch` under the hood.
It also imports unresolved inline review threads from the PR so they appear as startup comments in difit.

Authentication is handled by GitHub CLI:

1. **Login once** (recommended): `gh auth login`
2. **Token-based auth** (CI/non-interactive): set `GH_TOKEN` or `GITHUB_TOKEN`

#### GitHub Enterprise Server

For Enterprise Server PRs, authenticate GitHub CLI against your Enterprise host:

1. `gh auth login --hostname YOUR-ENTERPRISE-SERVER`
2. Or set `GH_HOST=YOUR-ENTERPRISE-SERVER` with `GH_TOKEN`/`GITHUB_TOKEN`

The running difit server reviews github.com PRs only, so add `--standalone` for an Enterprise Server PR: `difit --pr <url> --standalone`.

### Multi-PR Server

`difit serve` starts a resident server that holds one review per GitHub PR, each at its own `/s/<id>/` page, with the list of open PRs at `/`. Closing a browser tab does not stop it.

```bash
difit serve                # start it in the foreground (Ctrl+C stops it)
difit serve --background   # start it detached; prints {"port","url","pid"} once it is ready
difit stop                 # stop it
```

`serve` accepts `--port` (default 4966, +1 while occupied), `--host` (`localhost` or `127.0.0.1` only, because it runs `gh` with your credentials), `--prs <path>`, and `--no-open`. It records where it runs in `~/.difit/server.json` (or `$DIFIT_CONFIG_DIR/server.json`); only one server runs at a time. `difit stop` signals the server only after it confirms, through `/api/server-info`, that the recorded process is that difit server, and it removes a stale file without signalling anything. Comments live in the server's memory, so stopping it drops them (the browser keeps its own copy).

The server saves the PRs it has open to `~/.difit/prs.json` (or `$DIFIT_CONFIG_DIR/prs.json`, or the file given with `--prs`) and reopens them when it starts again, fetching each one with `gh`, oldest first, so the diffs are current. A PR merged or closed in the meantime is dropped from the list. A PR that `gh` cannot fetch stays in the list as failed until `difit --pr <url>` retries it or you close it. difit never overwrites a list file it cannot read: the server starts with no PRs, stops saving, and reports why under `prList.warning` in `/api/server-info`.

Tools can add a PR without the CLI by sending `POST /api/sessions` with `{"prUrl": "...", "commentImports": [...], "clean": false}`; the response holds the page's `url`. `GET /api/sessions` lists the saved PRs with a `status` of `open` (with the page's `url`), `restoring`, or `failed` (with an `error`).

### PR List and Review Page

The list at `/` shows each open PR with its title, a `GitHub` link to the PR on GitHub (it opens in a new tab), a review button, and a `Close` button. A PR that is still being reopened (Restoring…) has no page yet, and one that could not be reopened (Failed) shows the error; neither has a review button. The list is polled, so a PR added, closed, or marked elsewhere shows up within a few seconds.

Each review page at `/s/<id>/` has a bar above the diff with `← PRs` (back to the list), `GitHub` (the PR on GitHub), and the same review button. A single-review server (`difit .`, stdin, `--standalone`) has no such bar, and neither does the list at `/`.

### Review Marks and Bots

The review button marks a PR as reviewed:

- `Mark reviewed`: no mark yet. A click marks the PR as reviewed.
- `Reviewed`: marked as reviewed. A click clears the mark.
- `Picked up by Bot`: a bot took the mark (see below). A click sets it back to `none` (`Mark reviewed`), and you can mark the PR again if needed.

The mark is kept in `prs.json` (as the `review` field of the PR), so it survives a restart, and it goes away with the PR when the PR is closed. The server has the same marks in `GET /api/sessions` and sets them with `PUT /api/sessions/:id/review` (`{"state": "done"}` or `{"state": "none"}`).

A bot can poll the running server for marked PRs with `difit review`. It only asks the running server: it never starts one and never runs `gh`.

```sh
difit review list --done --json
difit review ack --pr https://github.com/owner/repo/pull/123
```

- `difit review list [--done] [--json]` lists the PRs of the running server, nothing (`[]` with `--json`, exit code 0) when no server is running. `--done` keeps the open PRs marked as reviewed that no bot took yet. `--json` prints `[{ "url", "id", "label", "doneAt", "commentCount", "state" }]`: `url` is the GitHub PR URL, `commentCount` the number of comments the server holds for the PR, and `doneAt` the time of the mark, which a bot can use to tell one marking from the next (marking a PR again sets a new `doneAt`).
- `difit review ack --pr <url>` takes the mark of that PR (`Picked up by Bot`, and the PR leaves `list --done`). It exits with code 1 when the PR is not marked as reviewed, which includes a second `ack`.

### Desktop App (macOS)

`electron/` is a thin Electron launcher for the multi-PR server. It is an independent package (its own `package.json` and `pnpm-lock.yaml`), and the `.app` does not bundle difit or its `node_modules`. It runs `dist/cli/index.js` of a local clone of this repository.

Build the clone first, then the app (macOS arm64, unsigned):

```bash
pnpm run build
cd electron
pnpm install --frozen-lockfile
pnpm run package   # electron/dist/difit-darwin-arm64/difit.app
```

- `difit-repo.json` (written by `pnpm run package`) holds the clone the app runs. It defaults to `/Users/naoki.saruta/dev/src/github.com/kunado/difit`. Set `DIFIT_REPO_DIR` when you build to write another path.
- `DIFIT_REPO_DIR` at run time takes priority over `difit-repo.json`. `DIFIT_CONFIG_DIR` is passed to the server as it is.
- Only one app instance runs; a second launch shows the existing window.
- The app reads `server.json` in the config directory (`~/.difit` by default) and `GET /api/server-info`. It joins a running multi-PR server and opens `/`. If there is none, it starts `difit serve --background --no-open` from the clone, with `PATH` extended by your login shell, `/opt/homebrew/bin`, `/usr/local/bin`, and the directory of `GH_BIN`.
- Closing the window (red button, Cmd+W) only hides it. Clicking the Dock icon shows it again, and restarts the server if it has stopped.
- Cmd+Q quits the app but leaves the server running. Stop it with `difit stop`.
- Links to other sites open in your default browser. Only the server's own `127.0.0.1` / `localhost` address stays in the window.
- A stopped server is started again by itself. When it cannot be reached or started (no clone, no `dist/cli/index.js`, a server that does not answer), the window shows the cause, what to do, and a retry button. The View menu has PR List (Cmd+Shift+L), Reload, and Reconnect or Restart the Server. After a restart the window returns to the PR page it showed, or to the list when that PR did not come back.
- The app is not signed. On the first launch you may need to right-click it and choose Open.
- To uninstall, delete `difit.app` and `electron/dist`. The app data is in `~/Library/Application Support/difit`. `~/.difit` belongs to the difit server and is not touched.
- Tests: `cd electron && pnpm test` (Node's built-in `node --test`). Development: `DIFIT_REPO_DIR=<clone> pnpm start`.

### Comments on a Running Server

`difit comment` adds, reads, and resolves comments on a running server. `--port` targets a single-review server; `--session <id>` or `--pr <url>` targets one PR on the multi-PR server, found through its state file (or on `--port` when given).

```bash
difit comment add --pr https://github.com/owner/repo/pull/123 '{"type":"thread","filePath":"src/example.ts","position":{"side":"new","line":10},"body":"Why?"}'
difit comment get --session 0123456789abcdef --format json
difit comment resolve <thread-id> --pr https://github.com/owner/repo/pull/123
difit comment get --port 4966   # a single-review server
```

### Initial Comments

You can inject initial review comments when launching difit:

```bash
difit --comment '{"type":"thread","filePath":"src/example.ts","position":{"side":"new","line":10},"body":"The background for this change is..."}'
```

`--comment` is repeatable and accepts either a single JSON object or a JSON array. Supported types:

- `thread`: create a new thread at the specified diff position
- `reply`: add a reply to the latest existing thread at the same diff position

If the same comment already exists, difit skips importing it.

### Stdin

By using a pipe to pass unified diffs via stdin, you can view diffs from any tool with difit.

```bash
# View diffs from other tools
diff -u file1.txt file2.txt | difit

# Review saved patches
cat changes.patch | difit

# Compare against merge base
git diff --merge-base main feature | difit

# Review an entire existing file as newly added
git diff -- /dev/null path/to/file | difit

# Explicit stdin mode
git diff --cached | difit -
```

Stdin mode is selected with intent-first rules:

- `-` explicitly enables stdin mode
- If positional arguments (`<target>` / `[compare-with]`) or `--pr` are provided, difit treats the command as Git/PR mode and does not auto-read stdin
- Auto stdin detection applies only when no explicit mode is selected and stdin is a pipe/file/socket

## ⚙️ CLI Options

| Flag                  | Default         | Description                                                                                                  |
| --------------------- | --------------- | ------------------------------------------------------------------------------------------------------------ |
| `<target>`            | HEAD            | Commit hash, tag, HEAD~n, branch, or special arguments                                                       |
| `[compare-with]`      | -               | Optional second commit to compare with (shows diff between the two)                                          |
| `--merge-base`        | false           | Resolve the base revision with `git merge-base` before diffing (Git revision mode only)                      |
| `--pr <url>`          | -               | GitHub PR URL to add to the running server, started if needed (e.g., https://github.com/owner/repo/pull/123) |
| `--standalone`        | false           | With `--pr`, review in a server of its own instead of the running one                                        |
| `--comment <json>`    | -               | Inject initial comments (repeatable; accepts a JSON object or array)                                         |
| `--port`              | 4966            | Preferred port; falls back to +1 if occupied                                                                 |
| `--host`              | 127.0.0.1       | Host address to bind server to (use 0.0.0.0 for external access)                                             |
| `--no-open`           | false           | Don't automatically open browser                                                                             |
| `--clean`             | false           | Clear all existing comments and viewed files on startup                                                      |
| `--include-untracked` | false           | Automatically include untracked files in diff (only with `.` or `working`)                                   |
| `--keep-alive`        | false           | Keep server running after browser disconnects (stop manually with Ctrl+C)                                    |
| `--background`        | false           | Keep the server running in the background and output JSON connection info                                    |
| `serve --prs <path>`  | -               | JSON file that keeps the open PRs across restarts (`serve` only; default `~/.difit/prs.json`)                |
| `--context <lines>`   | git default (3) | Limit surrounding context lines per change (`0` shows changes only; not available with `--pr` or stdin)      |

## 💬 Comment System

difit includes a review comment system that makes it easy to provide feedback to AI coding agents:

1. **Add Comments**: Click the comment button on any diff line or drag to select a range
2. **Edit Comments**: Edit existing comments with the edit button
3. **Generate Prompts**: Comments include a "Copy Prompt" button that formats the context for AI coding agents
4. **Copy All**: Use "Copy All Prompt" to copy all comments in a structured format
5. **Persistent Storage**: Comments are saved in browser localStorage per commit

### Comment Prompt Format

```sh
src/components/Button.tsx:L42   # This line is automatically added
Make this variable name more descriptive
```

For range selections:

```sh
src/components/Button.tsx:L42-L48   # This line is automatically added
This section is unnecessary
```

## 🤖 Calling from Agents

You can install the following Skills to work with difit from AI agents.

```sh
npx skills add yoshiko-pg/difit
```

Installed skills include:

- `difit`: ask the user for a review in the difit viewer when the user explicitly opts in to difit
- `difit-review`: review a specific diff or PR and show the findings inside the difit viewer, when the user explicitly asks for difit

After code edits or automated review, the agent can start the difit server with the appropriate skill.

## 🎨 Syntax Highlighting Languages

- **JavaScript/TypeScript**: `.js`, `.jsx`, `.ts`, `.tsx`, `.svelte`
- **Web Technologies**: HTML, CSS, JSON, XML, Markdown
- **Shell Scripts**: `.sh`, `.bash`, `.zsh`, `.fish`
- **Backend Languages**: PHP, SQL, Ruby, Java, Groovy, Scala, Perl, Elixir, Haskell, Clojure
- **Systems Languages**: C, C++, C#, Rust, Go
- **Mobile Languages**: Swift, Kotlin, Dart
- **Infrastructure as Code**: Terraform (HCL), Nix
- **Others**: Python, Protobuf, YAML, Solidity, Vim script, GDScript

## 🔍 Auto-collapsed Files

difit automatically identifies and collapses certain files to keep your view clean:

- **Deleted files**: Removed files are auto-collapsed since they don't require close review
- **Generated files**: Auto-generated code is collapsed by default. This includes:
  - Lock files (`package-lock.json`, `go.sum`, `Cargo.lock`, `Gemfile.lock`, etc.)
  - Minified files (`*.min.js`, `*.min.css`)
  - Source maps (`*.map`)
  - Generated code:
    - Orval (`*.msw.ts`, `*.zod.ts`, `*.api.ts`)
    - Dart (`*.g.dart`, `*.freezed.dart`)
    - C# (`*.g.cs`, `*.designer.cs`)
    - Protobuf (`*.pb.go`, `*.pb.cc`, `*.pb.h`)
  - Frameworks:
    - Ruby on Rails (`db/schema.rb`)
    - Laravel (`_ide_helper.php`)
    - Gradle (`gradle.lockfile`)
    - Python (`uv.lock`, `pdm.lock`)
  - Generic generated files (`*.generated.cs`, `*.generated.ts`, `*.generated.js`)
  - Content-based detection:
    - Files containing `@generated` marker
    - Files containing `DO NOT EDIT` header
    - Language-specific generated headers (Go, Python, etc.)

## 🛠️ Development

```bash
# Install dependencies
pnpm install

# Start development server (with hot reload)
# This runs both Vite dev server and CLI with NODE_ENV=development
pnpm run dev

# Build and start production server
pnpm run start <target>

# Build for production
pnpm run build

# Run tests
pnpm test

# Run typecheck, lint, and format
pnpm run check
pnpm run format
```

### Development Workflow

- **`pnpm run dev`**: Starts both Vite dev server (with hot reload) and CLI server simultaneously
- **`pnpm run dev serve`**: The same with the multi-PR server; add PRs with `node dist/cli/index.js --pr <url>` and open `http://localhost:5173/s/<id>/`
- **`pnpm run start <target>`**: Builds everything and starts production server (for testing final build)
- **Development mode**: Uses Vite's dev server for hot reload and fast development
- **Production mode**: Serves built static files (used by npx and production builds)

## 🏗️ Architecture

- **CLI**: Commander.js for argument parsing with comprehensive validation
- **Backend**: Express server with simple-git for diff processing
- **GitHub Integration**: GitHub CLI (`gh pr diff --patch`) for PR patch retrieval
- **Frontend**: React 18 + TypeScript + Vite
- **Styling**: Tailwind CSS v4 with GitHub-like dark theme
- **Syntax Highlighting**: Prism.js with dynamic language loading
- **Testing**: Vitest for unit tests with co-located test files
- **Quality**: oxlint, oxfmt, lefthook pre-commit hooks

## 📋 Requirements

- Node.js ≥ 21.0.0
- Git repository with commits to review
- GitHub CLI (`gh`) for `--pr` mode

## 📄 License

MIT
