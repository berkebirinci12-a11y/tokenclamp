import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isNoisy } from '../hooks/post-tool-use.mjs';

const path = (name) => fileURLToPath(new URL(`../hooks/${name}`, import.meta.url));
const hook = (name, input, env = {}) =>
  spawnSync(process.execPath, [path(name)], {
    encoding: 'utf8',
    input: typeof input === 'string' ? input : JSON.stringify(input),
    env: { ...process.env, TOKENCLAMP: '', ...env },
  });

const big = Array.from({ length: 2000 }, (_, i) => `ok ${'abcdef'[i % 6]}${'xyz'[i % 3]} ${i}`).join('\n') + '\nError: needle';
const event = (command, response = {}) => ({
  hook_event_name: 'PostToolUse',
  tool_name: 'Bash',
  tool_input: { command },
  tool_response: { stdout: big, stderr: '', interrupted: false, isImage: false, noOutputExpected: false, ...response },
});

test('noisy commands are recognised', () => {
  for (const c of [
    'npm test', 'npm run build', 'pnpm install', 'yarn', 'npx vitest run', 'cd app && cargo build --release',
    'CI=1 pytest -q', 'python -m pytest tests', 'go test ./...', './gradlew build', 'docker build .', 'npm test 2>&1',
    'cmake --build build', 'dotnet test', 'node --test', 'pip install -r requirements.txt', 'tsc --noEmit',
  ]) assert.ok(isNoisy(c), c);
});

test('commands whose output is the content are left alone', () => {
  for (const c of [
    'cat src/index.ts', 'git diff', 'git show HEAD', 'grep -rn foo .', 'npm test | grep fail', 'npm test 2>&1 | tail -50',
    'npm view react', 'npm ls --json', 'sed -n 1,200p make.py', 'cat package.json && npm test', 'echo npm test',
    'node clamp.mjs npm test', 'go doc fmt', 'docker logs api', 'cargo metadata', 'ls node_modules/jest',
  ]) assert.ok(!isNoisy(c), c);
});

test('replaces noisy output and keeps the tool output shape', () => {
  const r = hook('post-tool-use.mjs', event('npm test'));
  assert.equal(r.status, 0);
  const out = JSON.parse(r.stdout).hookSpecificOutput;
  assert.equal(out.hookEventName, 'PostToolUse');
  const { stdout, ...rest } = out.updatedToolOutput;
  assert.deepEqual(rest, { stderr: '', interrupted: false, isImage: false, noOutputExpected: false });
  assert.match(stdout, /Error: needle/);
  const log = stdout.match(/full output: (.+)\]/)[1];
  assert.equal(readFileSync(log, 'utf8'), big);
});

test('stderr is clamped together with stdout, nothing is lost', () => {
  const r = hook('post-tool-use.mjs', event('cargo build', { stderr: 'warning: unused variable' }));
  const out = JSON.parse(r.stdout).hookSpecificOutput.updatedToolOutput;
  assert.match(out.stdout, /warning: unused variable/);
  assert.equal(out.stderr, '');
});

test('stays silent when it must not touch the result', () => {
  const cases = [
    event('cat big.txt'),
    event('npm test', { stdout: 'short' }),
    event('npm test', { isImage: true }),
    event('npm test', { interrupted: true }),
    event('npm test', { backgroundTaskId: 'b1' }),
    event('npm test', { persistedOutputPath: '/tmp/x' }),
    event('npm run data', { stdout: JSON.stringify(Array(2000).fill({ a: 1 })) }),
    { ...event('npm test'), tool_response: 'Exit code 1' },
    {},
    'not json',
    '',
  ];
  for (const c of cases) {
    const r = hook('post-tool-use.mjs', c);
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '', JSON.stringify(c).slice(0, 120));
  }
});

test('TOKENCLAMP=off disables the hook', () => {
  assert.equal(hook('post-tool-use.mjs', event('npm test'), { TOKENCLAMP: 'off' }).stdout, '');
});

const pre = (command, extra = {}, env) => {
  const r = hook('pre-tool-use.mjs', { hook_event_name: 'PreToolUse', tool_name: 'Bash', permission_mode: 'bypassPermissions', tool_input: { command, description: 'x', timeout: 5 }, ...extra }, env);
  assert.equal(r.status, 0);
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null;
};

test('simple noisy commands run through the clamp, so failures are short too', () => {
  const out = pre('npm test');
  assert.match(out.updatedInput.command, /^node "[^"]+clamp\.mjs" npm test$/);
  assert.equal(out.updatedInput.description, 'x');
  assert.equal(out.updatedInput.timeout, 5);
  assert.equal(out.permissionDecision, undefined, 'it must never approve anything');
  assert.match(pre('cd app && npx vitest run 2>&1').updatedInput.command, /^cd app && node "[^"]+clamp\.mjs" npx vitest run$/);
});

test('anything else is not rewritten', () => {
  for (const c of ['npm test | tail -5', 'CI=1 npm test', 'npm run "a b"', 'npm test; rm x', 'npm test &', 'npm test > out.txt', 'cat a && npm test', 'npm test $X', 'npm test -- *.js', 'yarn', 'git status', 'npm test\nls'])
    assert.equal(pre(c), null, c);
});

test('permission rules keep matching: no rewrite outside bypass mode', () => {
  for (const permission_mode of ['default', 'acceptEdits', 'auto', 'plan', undefined]) assert.equal(pre('npm test', { permission_mode }), null);
  assert.equal(pre('npm test', { tool_input: { command: 'npm test', run_in_background: true } }), null);
  assert.equal(pre('npm test', {}, { TOKENCLAMP: 'off' }), null);
});
