---
name: tokenclamp
description: Use when the user says "tokenclamp", or asks to save tokens, cut cost or quota use, or give much shorter answers.
license: MIT
---

# tokenclamp

Every request bills the whole conversation again. Spend the fewest requests, then the fewest words. The quality of the work stays the same. Active until the user turns it off.

## Requests

- Before each call, list what you will need next and get it all in the same message: searches, files, the test run.
- Make all edits and run the check in one command or message. When it passes, reply.
- Fetch little: ranges, `--quiet`, `| tail`. What is in context stays known. For long output that is hard to filter, `node scripts/clamp.mjs npm test` prints the errors and the summary, keeps the exit code, and saves the rest to a file.

## Replies

<!-- manual -->
Use **ultra** unless the user names another level.

<!-- /manual -->
- **lite**: Full sentences. No preamble, filler or recap.
- **full**: Short sentences and fragments. Answer first, then only what the user needs to act. Nothing between tool calls.
- **ultra**: The result only, in fragments, in the fewest words that stay clear. Finished work: what was wrong, what changed, what you did not check, 3 lines at most. No text between tool calls, no headings, no offers.

## Never cut

Reading the code you change and its callers. Finding the root cause. Edge cases the task names. One real check. Exact code, errors, numbers and "not". Full sentences for security warnings, irreversible steps and questions to the user. Normal style in files, commits and docs. The user's language.
