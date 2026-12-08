// Measures how much output the clamp removes and whether the facts needed to
// fix the problem survive. Run `npm run bench` to regenerate BENCHMARK.md.
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compress } from '../skills/tokenclamp/scripts/clamp.mjs';

let seed = 42;
// mulberry32
const rand = (n) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};
const words = 'auth cart user order price cache token queue mail image search route store index theme locale'.split(' ');
const word = () => words[rand(words.length)];
const rows = (n, f) => Array.from({ length: n }, (_, i) => f(i));

const scenarios = {
  'pytest, 3 of 900 fail': () => {
    const fail = [
      ['tests/test_cart.py', 'test_discount_rounds_half_up', 88, "assert Decimal('10.12') == Decimal('10.13')"],
      ['tests/test_auth.py', 'test_expired_token_rejected', 41, 'assert 200 == 401'],
      ['tests/test_mail.py', 'test_retry_backoff', 17, "KeyError: 'retry_after'"],
    ];
    return {
      text: [
        '============================= test session starts ==============================',
        'collected 900 items', '',
        ...rows(897, (i) => `tests/test_${word()}.py::test_${word()}_${word()}_${i} PASSED   [${String(Math.floor(i / 9)).padStart(3)}%]`),
        '=================================== FAILURES ===================================',
        ...fail.flatMap(([file, name, line, msg]) => [
          `_________________________ ${name} _________________________`, '',
          ...rows(25, () => `    ${word()} = make_${word()}(${word()}=${rand(90)})`),
          `E       ${msg}`, '', `${file}:${line}: ${msg.split(':')[0].startsWith('Key') ? 'KeyError' : 'AssertionError'}`,
        ]),
        '=========================== short test summary info ============================',
        ...fail.map(([file, name, , msg]) => `FAILED ${file}::${name} - ${msg}`),
        '======================== 3 failed, 897 passed in 41.20s ========================',
      ].join('\n'),
      facts: [...fail.flatMap(([f, n, l, m]) => [n, `${f}:${l}`, m]), '3 failed, 897 passed'],
    };
  },
  'jest, failure early, then 400 passing files': () => ({
    text: [
      'FAIL src/price/format.test.ts', '  ● formatPrice › keeps trailing zeros', '',
      '    expect(received).toBe(expected) // Object.is equality', '', '    Expected: "12.50"', '    Received: "12.5"', '',
      '      at Object.<anonymous> (src/price/format.test.ts:23:31)', '',
      ...rows(400, (i) => `PASS src/${word()}/${word()}${i}.test.ts`),
      ...rows(300, () => `  ✓ handles ${word()} failure and ${word()} error (${rand(40)} ms)`),
      '', 'Test Suites: 1 failed, 400 passed, 401 total', 'Tests:       1 failed, 2311 passed, 2312 total',
    ].join('\n'),
    facts: ['src/price/format.test.ts:23:31', 'Expected: "12.50"', 'Received: "12.5"', '1 failed, 2311 passed'],
  }),
  'cargo build, 2 errors among 320 crates': () => ({
    text: [
      ...rows(160, (i) => `   Compiling ${word()}-${word()} v0.${rand(20)}.${i}`),
      'error[E0382]: borrow of moved value: `conn`', '  --> src/db/pool.rs:118:9', '    |', '115 |     let h = spawn(conn);', '    |                   ---- value moved here',
      '118 |     conn.close();', '    |     ^^^^ value borrowed here after move', '',
      ...rows(160, (i) => `   Compiling ${word()}_${word()} v1.${rand(20)}.${i}`),
      'error[E0308]: mismatched types', '  --> src/api/mod.rs:52:24', '   |', '52 |     Ok(Json(total))', '   |             ^^^^^ expected `u64`, found `i64`', '',
      'error: could not compile `shop` (bin "shop") due to 2 previous errors',
    ].join('\n'),
    facts: ['E0382', 'src/db/pool.rs:118:9', 'E0308', 'src/api/mod.rs:52:24', 'expected `u64`, found `i64`', 'due to 2 previous errors'],
  }),
  'docker build, failing step': () => ({
    text: [
      ...rows(700, (i) => `#8 ${(i / 10).toFixed(1)} Get:${i} http://deb.debian.org/debian bookworm/main amd64 lib${word()}-${word()} amd64 1.${rand(9)} [${rand(900)} kB]`),
      ...rows(300, () => `#9 2.1 Unpacking lib${word()}-dev (1.${rand(9)}) ...`),
      "#12 31.4 gyp ERR! stack Error: Can't find Python executable \"python\", you can set the PYTHON env variable.",
      ...rows(200, () => `#13 4.0 transferring ${word()}/${word()}.js ${rand(90)}kB`),
      'ERROR: failed to solve: process "/bin/sh -c npm ci" did not complete successfully: exit code: 1',
    ].join('\n'),
    facts: ["Can't find Python executable", 'process "/bin/sh -c npm ci"'],
  }),
  'npm install, clean run': () => ({
    text: [
      'npm warn deprecated inflight@1.0.6: This module is not supported',
      ...rows(1200, (i) => `npm http fetch GET 200 https://registry.npmjs.org/${word()}-${word()} ${rand(900)}ms (cache ${i % 2 ? 'hit' : 'miss'})`),
      '', 'added 1200 packages, and audited 1201 packages in 38s', '', '3 high severity vulnerabilities',
    ].join('\n'),
    facts: ['inflight@1.0.6', 'added 1200 packages', '3 high severity vulnerabilities'],
  }),
  'node --test, real run, 1 of 400 fails': () => {
    const dir = mkdtempSync(join(tmpdir(), 'clamp-bench-'));
    const file = join(dir, 'sample.test.mjs');
    writeFileSync(file, `import { test } from 'node:test';
import assert from 'node:assert/strict';
const words = ${JSON.stringify(words)};
for (let i = 0; i < 400; i++)
  test(words[i % 16] + ' works with ' + words[(i * 7) % 15], () => assert.equal(i === 137 ? 'left-137' : 'same', 'same'));
`);
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const { stdout, status } = spawnSync(process.execPath, ['--test', '--test-reporter=spec', file], { encoding: 'utf8', env });
    rmSync(dir, { recursive: true, force: true });
    if (status !== 1) throw new Error(`expected a failing run, got exit code ${status}`);
    return { text: stdout, facts: ['left-137', 'sample.test.mjs:5', 'fail 1'] };
  },
};

const found = (text, facts) => facts.filter((f) => text.includes(f)).length;
const table = [];
let ok = true;
let before = 0;
let after = 0;
for (const [name, make] of Object.entries(scenarios)) {
  const { text, facts } = make();
  const missing = facts.filter((f) => !text.includes(f));
  if (missing.length) throw new Error(`${name}: fact not in the source: ${missing}`);
  const small = compress(text);
  const tail = text.trimEnd().split('\n').slice(-50).join('\n');
  before += text.length;
  after += small.length;
  const kept = found(small, facts);
  if (kept !== facts.length) {
    ok = false;
    console.error(`${name}: lost ${facts.filter((f) => !small.includes(f))}`);
  }
  table.push(`| ${name} | ${text.length.toLocaleString('en')} | ${small.length.toLocaleString('en')} | ${(100 - (100 * small.length) / text.length).toFixed(0)}% | ${kept}/${facts.length} | ${found(tail, facts)}/${facts.length} |`);
}

const report = `# Benchmark

Generated by \`npm run bench\`. Needs only Node, no model and no network.

Each scenario lists the facts needed to fix the problem or judge the result (file and line, message, summary).
The run fails if any fact is missing after clamping. \`tail -50\` is shown for comparison, because that is the usual shortcut.

| Scenario | Before (chars) | After (chars) | Removed | Facts kept | Facts kept by \`tail -50\` |
| --- | ---: | ---: | ---: | ---: | ---: |
${table.join('\n')}
| **Total** | **${before.toLocaleString('en')}** | **${after.toLocaleString('en')}** | **${(100 - (100 * after) / before).toFixed(0)}%** | | |

## How to read this

- This measures **command output only**, not a whole session. A session also pays for the system prompt, file reads, thinking and replies, so your total saving will be smaller than this table and depends on how much of your work is builds, tests and installs.
- The last scenario is a real \`node --test\` run, so its size varies slightly. The others are generated in the format of the named tool with a fixed seed. They are not recordings.
- Characters are reported because they are exact. Token counts depend on the model's tokenizer.
- Claude Code already shortens very large output by itself, so the "before" column can overstate what the model would have seen for the largest logs.
- Whole agent runs were tested separately. See [the results](bench/live/README.md).
`;
if (!process.argv.includes('--check')) writeFileSync(new URL('../BENCHMARK.md', import.meta.url), report);
console.log(table.join('\n'));
process.exitCode = ok ? 0 : 1;
