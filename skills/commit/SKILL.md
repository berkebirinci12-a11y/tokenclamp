---
name: commit
description: Write a short commit message for the staged changes.
disable-model-invocation: true
license: MIT
---

Read `git diff --cached` and `git log --oneline -5` in one call. Print one commit message in a code block and nothing else. Do not commit.

- Subject: imperative, at most 50 characters, in the style of the log (Conventional Commits when the log uses them).
- Body: only when the reason is not clear from the diff. Say why, not what. Always name breaking changes, migrations and security fixes.
- Nothing staged: say so in one line.
