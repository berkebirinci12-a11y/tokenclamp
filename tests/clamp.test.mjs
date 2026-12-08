import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clean, compress, MIN_CHARS } from '../skills/tokenclamp/scripts/clamp.mjs';

const script = fileURLToPath(new URL('../skills/tokenclamp/scripts/clamp.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
const dir = mkdtempSync(join(tmpdir(), 'clamp-test-'));
const fixture = (name, body) => {
  const path = join(dir, name);
  writeFileSync(path, body);
  return path;
};
const noise = (n) => Array.from({ length: n }, (_, i) => `module ${String.fromCharCode(97 + (i % 26))}${'xyz'[i % 3]} compiled ${i}`);

test('clean strips ANSI, OSC links and CRLF', () => {
  assert.equal(clean('\x1b[31mred\x1b[0m\r\n\x1b]8;;http://a\x07link\x1b]8;;\x07'), 'red\nlink');
});

test('clean keeps only the final state of a progress line', () => {
  assert.equal(clean('10%\r50%\r100%\ndone'), '100%\ndone');
});

test('identical lines collapse with a count', () => {
  assert.match(compress('same\n'.repeat(50)), /^same {2}\[x50\]$/m);
});

test('lines that differ only in digits collapse, keeping first and last', () => {
  const out = compress(Array.from({ length: 40 }, (_, i) => `chunk ${i} of 40`).join('\n'));
  assert.match(out, /chunk 0 of 40\n\[38 similar lines\]\nchunk 39 of 40/);
});

test('error lines are never merged as similar', () => {
  const lines = Array.from({ length: 10 }, (_, i) => `src/a.ts(${i},1): error TS2322: bad`);
  const out = compress(lines.join('\n'));
  for (const line of lines) assert.ok(out.includes(line), line);
});

test('an error buried in the middle survives with its context', () => {
  const lines = noise(4000);
  lines.splice(2000, 0, 'before-context', 'TypeError: x is not a function', 'at foo (src/foo.js:12:3)');
  const out = compress(lines.join('\n'));
  assert.match(out, /before-context\nTypeError: x is not a function\nat foo \(src\/foo\.js:12:3\)/);
});

test('head and tail survive', () => {
  const out = compress(['FIRST', ...noise(4000), 'LAST'].join('\n'));
  assert.ok(out.startsWith('FIRST'));
  assert.ok(out.endsWith('LAST'));
});

test('output respects the budget, even for one giant line', () => {
  assert.ok(compress(noise(9000).join('\n'), 4000).length <= 4600);
  assert.ok(compress('e'.repeat(500_000), 4000).length <= 4600);
  assert.ok(compress(Array(3000).fill(0).map((_, i) => `error ${'q'.repeat(i % 90)} ${i}`).join('\n'), 4000).length <= 4600);
});

test('gap markers account for every omitted line', () => {
  const source = noise(1000);
  const out = compress(source.join('\n'));
  let total = 0;
  for (const line of out.split('\n')) {
    const gap = line.match(/^\[(\d+) (?:similar lines|lines omitted)\]$/);
    total += gap ? Number(gap[1]) : 1;
  }
  assert.equal(total, source.length);
});

test('a gap that hides errors says so', () => {
  const lines = Array.from({ length: 2000 }, (_, i) => `src/${'abcdefg'[i % 7].repeat(20 + (i % 50))}.ts: error TS${i}: bad`);
  const hidden = compress(lines.join('\n')).split('\n').map((l) => l.match(/^\[(\d+) lines omitted, (\d+) with errors\]$/)).filter(Boolean);
  assert.ok(hidden.length > 0);
  for (const [, omitted, errors] of hidden) assert.equal(errors, omitted);
});

test('extra tail is dropped once errors are found', () => {
  const out = compress(['Error: early', ...noise(2000)].join('\n'));
  assert.ok(out.length < 1500, `${out.length} characters`);
});

test('CLI: short output passes through byte for byte', () => {
  const r = run(process.execPath, fixture('short.mjs', 'console.log("hi  there\\n\\n\\nx")'));
  assert.equal(r.stdout, 'hi  there\n\n\nx\n');
  assert.equal(r.status, 0);
});

test('CLI: exit code survives and the full log is recoverable', () => {
  const r = run(process.execPath, fixture('long.mjs', `
    for (let i = 0; i < 3000; i++) console.log('row ' + 'abc'[i % 3] + 'xy'[i % 2] + ' ' + i);
    console.error('Error: boom');
    process.exitCode = 3;`));
  assert.equal(r.status, 3);
  assert.match(r.stdout, /Error: boom/);
  const log = r.stdout.match(/full output: (.+)\]/)[1];
  assert.ok(existsSync(log));
  assert.match(readFileSync(log, 'utf8'), /row bx 1234\n|row \w+ 1234\n/);
  assert.ok(r.stdout.length < readFileSync(log, 'utf8').length / 4);
});

test('CLI: one string argument runs through the shell', () => {
  const r = run('echo one && echo two');
  assert.deepEqual(r.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean), ['one', 'two']);
});

test('CLI: arguments with spaces arrive intact', () => {
  const r = run(process.execPath, fixture('argv.mjs', 'console.log(JSON.stringify(process.argv.slice(2)))'), 'a b', 'c&d', '--x=1');
  assert.deepEqual(JSON.parse(r.stdout), ['a b', 'c&d', '--x=1']);
});

test('CLI: missing command fails loudly', () => {
  assert.notEqual(run('definitely-not-a-command-xyz', 'arg').status, 0);
  const usage = run();
  assert.equal(usage.status, 2);
  assert.match(usage.stderr, /Usage/);
});

test('threshold is sane', () => assert.ok(MIN_CHARS >= 1000));

test('CLI: percent signs and double quotes reach a real executable unchanged', () => {
  const r = run(process.execPath, fixture('argv2.mjs', 'console.log(JSON.stringify(process.argv.slice(2)))'), '100%', 'say "hi"', '%PATH%');
  assert.deepEqual(JSON.parse(r.stdout), ['100%', 'say "hi"', '%PATH%']);
});

test('CLI: npm runs, although it is a .cmd shim on Windows', () => {
  const r = run('npm', '--version');
  assert.match(r.stdout, /^\d+\.\d+\.\d+/);
  assert.equal(r.status, 0);
});

test('a jest style diff and stack stay attached to their failure', () => {
  const block = ['  ● adds', '', '    expect(received).toBe(expected)', '', '    Expected: 3', '    Received: 4', '', '      at sum.test.ts:9:5'];
  const out = compress([...noise(1500), ...block, ...noise(1500)].join('\n'));
  assert.ok(out.includes(block.join('\n')), out);
});
