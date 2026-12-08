# Changelog

This project follows [Semantic Versioning](https://semver.org).

## [1.0.0] - 2026-12-08

First release.

- Levels `lite`, `full` and `ultra`. `ultra` is active from the first message, also in subagents.
- `tokenclamp lite|full|ultra|on|off|status`. A hook answers these, so they use no model request.
- Long build, test and install output shrinks to the errors, their context and the summary. The full log is saved to a file.
- In bypass permissions mode, simple build, test and install commands run through the clamp, so the output of failed commands is short too.
- `/tokenclamp:commit`, `/tokenclamp:review` and `/tokenclamp:compress`. Only you can start them.
- One-command installer: `npx github:berkebirinci12-a11y/tokenclamp`, with `--uninstall`.
- Skill archive with a signed build record, for upload in the Claude app.
- Reproducible [log benchmark](https://github.com/berkebirinci12-a11y/tokenclamp/blob/main/BENCHMARK.md) and [agent test](https://github.com/berkebirinci12-a11y/tokenclamp/blob/main/bench/live/README.md).
