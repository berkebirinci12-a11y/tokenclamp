<p align="center">
  <img src="assets/banner.svg" alt="tokenclamp: clamp the tokens, not the thinking" width="100%">
</p>

<p align="center">
  <a href="https://github.com/berkebirinci12-a11y/tokenclamp/actions/workflows/ci.yml"><img src="https://github.com/berkebirinci12-a11y/tokenclamp/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="https://github.com/berkebirinci12-a11y/tokenclamp/releases"><img src="https://img.shields.io/github/v/release/berkebirinci12-a11y/tokenclamp" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/dependencies-0-brightgreen" alt="Zero dependencies">
</p>

<p align="center"><b>English</b> · <a href="README.tr.md">Türkçe</a></p>

**tokenclamp keeps Claude Code frugal, from the first message to the last.** Install it once and forget it.

- **Fewer requests.** Every request sends the whole conversation again. The agent plans ahead, gets what it needs in one go, and edits and tests in one step.
- **Very short answers.** Three levels. `ultra` is on by default.
- **Short logs.** Build, test and install output shrinks to the errors and the summary. The full log is saved to a file.
- **Full quality.** A fixed list says what is never cut: reading the code, finding the root cause, testing the result, exact errors, security warnings.

| Measured | Result |
| --- | ---: |
| Build, test and install logs | **88 to 98% smaller**, every needed fact kept |
| Final answers | **34% shorter** |
| Total cost of small tasks | **3% lower** |
| Tasks solved | **9 of 9** |

<sub>Answers, cost and tasks: 9 agent runs against 9 without the rules, on a setup that already had another brevity tool in both groups. The sample is small. Logs: 6 sample logs. [Agent test](bench/live/README.md) · [Log benchmark](BENCHMARK.md)</sub>

## Install

Pick one. You need [Node.js](https://nodejs.org) 20 or later.

### Claude Code (recommended)

Type these two lines in Claude Code, then start a new session. It is active in every session from then on.

```text
/plugin marketplace add berkebirinci12-a11y/tokenclamp
/plugin install tokenclamp@tokenclamp
```

### Any agent, one command

Installs the skill, without the hooks, for Claude Code and for agents that read `~/.agents/skills`. Needs [Git](https://git-scm.com). Run it again to update.

```bash
npx github:berkebirinci12-a11y/tokenclamp
```

Then type `/tokenclamp` or ask your agent to save tokens. Without the hooks, you do this once in each session. Use this or the plugin, not both.

### Claude app, no terminal

Download [`tokenclamp-skill.zip`](https://github.com/berkebirinci12-a11y/tokenclamp/releases/latest/download/tokenclamp-skill.zip) and upload it on the Skills page in Claude's settings.

<sub>Tested in Claude Code 2.1.335. Reports from other agents are welcome. Do not run tokenclamp next to another brevity plugin: you would pay for two sets of rules.</sub>

## Use

Type these as a normal message. A hook answers, so **they cost no tokens**.

| Type | Effect |
| --- | --- |
| `tokenclamp ultra` | The result only, in fragments. The default |
| `tokenclamp full` | Short sentences, answer first |
| `tokenclamp lite` | Full sentences without filler |
| `tokenclamp off` / `tokenclamp on` | Stop everything, or go back to your last level |
| `tokenclamp status` | The level, and the requests, output tokens and context size of this session |

Your level is kept for new sessions. To fix it for a project or machine, set the environment variable `TOKENCLAMP` to `lite`, `full`, `ultra` or `off`.

Three extra commands:

| Command | Effect |
| --- | --- |
| `/tokenclamp:commit` | Writes a short commit message for the staged changes |
| `/tokenclamp:review` | Reviews a diff, one line per finding |
| `/tokenclamp:compress CLAUDE.md` | Shortens an instruction file and keeps a copy of the original |

## What it does to a log

An 11,156-character `cargo build` log with two errors becomes 1,307 characters. This is how the result ends:

```text
   Compiling store_cache v1.16.158
   Compiling cart_price v1.12.159
error[E0308]: mismatched types
  --> src/api/mod.rs:52:24
   |
52 |     Ok(Json(total))
   |             ^^^^^ expected `u64`, found `i64`

error: could not compile `shop` (bin "shop") due to 2 previous errors
[tokenclamp: 11156 -> 1307 chars, full output: /tmp/tokenclamp-x1Y2z3/output.log]
```

If a detail is missing, the agent searches the saved file instead of running the build again.

## Log results

| Scenario | Output removed | Key facts kept | Kept by `tail -50` |
| --- | ---: | ---: | ---: |
| pytest, 3 of 900 fail | 95% | 10/10 | 9/10 |
| jest, failure early, then 400 passing files | 96% | 4/4 | 1/4 |
| cargo build, 2 errors among 320 crates | 88% | 6/6 | 4/6 |
| docker build, failing step | 98% | 2/2 | 1/2 |
| npm install, clean run | 96% | 3/3 | 2/3 |
| node --test, 1 of 400 fails | 92% | 3/3 | 3/3 |

**This is command output only, not your whole bill.** Most of these logs are generated in the format of each tool. Method and limits are in [BENCHMARK.md](BENCHMARK.md). Run it yourself with `npm run bench`.

## How it works

| Part | When it runs | What it does |
| --- | --- | --- |
| [`mode.mjs`](hooks/mode.mjs) | When a session or subagent starts, and after you change the level | Sends the rules of the active level from [`SKILL.md`](skills/tokenclamp/SKILL.md), under 1,700 characters. Ordinary messages add nothing |
| [`pre-tool-use.mjs`](hooks/pre-tool-use.mjs) | Before a shell command, in bypass permissions mode | Runs simple build, test and install commands through the clamp |
| [`post-tool-use.mjs`](hooks/post-tool-use.mjs) | After a shell command | Clamps long output of known build, test and install commands |
| [`clamp.mjs`](skills/tokenclamp/scripts/clamp.mjs) | When the agent or you call it | Runs a command, keeps its exit code, prints the clamped output |

You can use the clamp on its own:

```bash
node skills/tokenclamp/scripts/clamp.mjs npm test
node skills/tokenclamp/scripts/clamp.mjs "cd api && cargo test"
```

The hooks are careful about what they touch:

- Output under 2,000 characters passes through unchanged, and so does JSON.
- `cat`, `git diff`, `grep`, pipes and every command they do not recognise are left alone, because there the output is the content the agent asked for.
- If anything unexpected happens, the agent sees the original output.

**One limit to know:** Claude Code does not let a hook shorten the output of a command that already *failed*. In bypass permissions mode tokenclamp solves this by starting the command through the clamp. In other modes it does not change your commands, because your permission rules would stop matching. There the agent is told to filter or use `clamp.mjs`.

## Uninstall

| Installed with | Remove with |
| --- | --- |
| `/plugin` | `/plugin uninstall tokenclamp@tokenclamp` |
| `npx` | `npx github:berkebirinci12-a11y/tokenclamp --uninstall` |

## Security

- **No network code, no telemetry, no dependencies.** There is little to trust and little to read.
- The installer only replaces its own folder. It refuses links and folders it did not create.
- Logs go to a private, randomly named folder and expire after 24 hours.
- Every change runs [CodeQL](.github/workflows/codeql.yml) and the tests on Linux, macOS and Windows. GitHub Actions are pinned to exact commits.
- The release zip has a signed build record. Check it with `gh attestation verify tokenclamp-skill.zip --repo berkebirinci12-a11y/tokenclamp`.

Details and private reporting: [SECURITY.md](SECURITY.md).

## Habits that save more than any plugin

- **Trim your setup first.** System prompt, skill lists and tool lists are sent with every request. Remove plugins and MCP servers you do not use. `/context` shows what they cost.
- Use `/clear` when you switch to an unrelated task. Old context is sent again with every request.
- Name the file or paste the error. "Fix the login bug" starts a search, "fix the null check in `auth.ts:42`" does not.
- Use a smaller model or a lower `/effort` for mechanical work.
- Keep `CLAUDE.md` short.

## FAQ

<details>
<summary><b>Does it send my code or logs anywhere?</b></summary>

No. There is no network code and no telemetry. Full logs go to a private folder in your system's temp directory. Folders older than 24 hours are deleted the next time a log is written. Logs can contain whatever your commands print, so see [SECURITY.md](SECURITY.md) if that matters to you.

</details>

<details>
<summary><b>Does the plugin itself cost tokens?</b></summary>

Yes, a little: the rules once per session and per subagent (under 1,700 characters), and one line per skill in the skill list. Many tools repeat a reminder with every message. tokenclamp does not.

</details>

<details>
<summary><b>The clamp hid something I needed. What now?</b></summary>

The full log is at the path in the last line. Please also [open an issue](https://github.com/berkebirinci12-a11y/tokenclamp/issues/new/choose) with a sample, so it can become a test.

</details>

## Contributing

Samples of logs that clamp badly are the most useful contribution. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
