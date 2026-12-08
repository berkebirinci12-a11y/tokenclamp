---
name: review
description: Review a diff and print one line per finding.
argument-hint: "[branch, commit or path]"
disable-model-invocation: true
license: MIT
---

Review $ARGUMENTS. If nothing is named, review the uncommitted changes, or the last commit when there are none.

Read the diff, then the code around each risky change and its callers. Look for wrong behaviour, missed cases, security problems and data loss. Skip style. Keep a finding only when you can name the input or state that breaks it.

Print one line per finding, most serious first:

`path:line: high|medium|low: what breaks and when. Fix.`

No findings: print `No problems found.` and name what you could not check. Change no files.
