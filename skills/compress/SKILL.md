---
name: compress
description: Shorten an instruction file such as CLAUDE.md without losing a rule.
argument-hint: "[file]"
disable-model-invocation: true
license: MIT
---

Shorten the file $ARGUMENTS. If no file is named, use `CLAUDE.md` in the project root. It is sent with every request, so each word you remove is saved many times.

1. Copy it to `<name>.original<extension>` next to it. If that copy exists, stop and ask.
2. Rewrite it: one short line per rule. Remove filler, repetition, and what the agent can see in the project itself.
3. Keep exactly: code blocks, commands, paths, URLs, names, numbers, headings that others link to, and every "never", "not", "only" and "except".
4. Compare both files rule by rule. Put back anything that changed meaning.
5. Reply with the old and new size in characters, and list every rule you dropped as redundant.
