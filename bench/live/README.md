# Do the rules save tokens in a complete agent run?

**A little.** `ultra` cost 3.1% less than no rules, with answers 34% shorter. Two earlier drafts of the rules cost more than they saved. Quality was the same every time.

## Results

Mean per run, nine runs per column, three per task. Lower is better. The percentage compares with "No rules".

| | No rules | Draft A | Draft B | ultra |
| --- | ---: | ---: | ---: | ---: |
| Cost: fix a bug in a shared helper | 47,094 | 48,751 (+3.5%) | 49,629 (+5.4%) | 49,723 (+5.6%) |
| Cost: add a parser and use it | 57,780 | 61,644 (+6.7%) | 59,172 (+2.4%) | 53,571 (−7.3%) |
| Cost: find a cause, change nothing | 39,325 | 40,690 (+3.5%) | 39,809 (+1.2%) | 36,379 (−7.5%) |
| **Cost: all tasks** | 48,066 | 50,362 (+4.8%) | 49,537 (+3.1%) | 46,558 (−3.1%) |
| Output tokens | 1,633 | 1,828 (+11.9%) | 1,757 (+7.6%) | 1,538 (−5.8%) |
| Length of the final answer, characters | 1,070 | 1,041 (−2.7%) | 1,025 (−4.3%) | 704 (−34.2%) |

Cost is in input-token equivalents. All 36 runs solved their task. The 24 runs that changed code passed every hidden check, and the 12 diagnoses all named the real cause and a working fix.

## What we learned

- **General advice does not pay.** Drafts A and B told the model to search before reading and to filter output. It already did that. The extra text only cost tokens.
- **Requests matter most.** About 46,000 tokens of system prompt, tool lists and skill lists were in context before the first step, and every request reads them again. One request less saves more than a much shorter answer. `ultra` asks for that first, and two of three feature runs needed one request less.
- **The bug fix task did not improve.** It cost 5.6% more. The differences between single runs of this task are larger than that.
- **Your setup is the biggest lever.** No rule can shrink what is loaded before the work starts.

## Method

- Each run was a fresh Claude Code subagent on `claude-sonnet-5-5`, with its own copy of a generated project of 33 source files and about 400 tests.
- Every agent got the same prompt: read `BRIEF.md` and do what it says. The brief held the task, and for the tested rules also the rules. Run numbers were shuffled.
- Code was graded by hidden checks in [`grade.mjs`](grade.mjs), including callers that share the same root cause. Diagnoses were read by hand.
- Cost counts new context as 1.25, cached context as 0.1 and output as 5. The first request counts as cached in every run, so that the launch order does not matter.

## Limits

- Three runs per task is little. Differences of a few percent can be chance, above all in the bug fix task. The data shows no saving. It does not show the exact size of the extra cost.
- Draft B and `ultra` ran after the first two groups and are compared with the same baseline. `ultra` was written after we saw the earlier results on the same tasks, so a test on new tasks could turn out less well.
- Another plugin that asks for brief answers was active on the test machine in every run, including the baseline. The saving is on top of that plugin. A plain setup may differ.
- The tasks were small. Long sessions, weaker models and very noisy projects were not tested.
- The hooks that shorten output were not active. Only the rules and `clamp.mjs` were tested. The rules were part of the brief, not sent by the hook.

## Run it yourself

```bash
node bench/live/setup.mjs /tmp/clamp/runs . 3
# Give each run folder to a fresh agent: "Read /tmp/clamp/runs/r01/BRIEF.md and do what it says."
node bench/live/measure.mjs /tmp/clamp <folder with the agent transcripts>
```

Results from other models and larger projects are very welcome, whatever they show.
