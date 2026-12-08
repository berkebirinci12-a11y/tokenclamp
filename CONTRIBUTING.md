# Contributing

Thanks for helping. You need Node.js 20 or later. There is nothing to install.

```bash
npm test        # unit and hook tests
npm run bench   # rewrites BENCHMARK.md, fails if a needed fact is lost
```

To try your copy in Claude Code, start it with `claude --plugin-dir .` from the repository root.

## Reporting a log that clamps badly

This is the most useful contribution. Open a "Bad clamp" issue with the command, a sample of the output and the line that should have been kept. **Remove secrets, tokens and private paths first.**

## Pull requests

- One change per pull request, with a test that fails without it.
- For a new tool, add its command to `NOISY` in [`hooks/post-tool-use.mjs`](hooks/post-tool-use.mjs) and to the list in [`tests/hooks.test.mjs`](tests/hooks.test.mjs). Only add commands whose output is progress noise, never commands whose output is content.
- A new rule in [`SKILL.md`](skills/tokenclamp/SKILL.md) has to earn its tokens. Our [agent test](bench/live/README.md) showed that good advice can cost more than it saves. Say what behaviour it changes, and keep the body under the limit the tests enforce.
- No runtime dependencies.

## Releasing

Update the version in `package.json` and `.claude-plugin/plugin.json`, add a changelog entry, then tag `vX.Y.Z`. Installed copies only update when the version changes.
