import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../install.mjs', import.meta.url));
const newHome = () => mkdtempSync(join(tmpdir(), 'clamp-home-'));
const run = (home, ...args) =>
  spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: '' } });
const claude = (home) => join(home, '.claude/skills/tokenclamp');
const agents = (home) => join(home, '.agents/skills/tokenclamp');

test('installs a working copy for Claude Code and other agents', () => {
  const home = newHome();
  const r = run(home);
  assert.equal(r.status, 0, r.stderr);
  for (const dir of [claude(home), agents(home)]) {
    assert.ok(existsSync(join(dir, 'SKILL.md')));
    const out = spawnSync(process.execPath, [join(dir, 'scripts/clamp.mjs'), process.execPath, '--version'], { encoding: 'utf8' });
    assert.equal(out.stdout.trim(), process.version);
  }
});

test('installing again updates the files', () => {
  const home = newHome();
  run(home);
  writeFileSync(join(claude(home), 'scripts/clamp.mjs'), 'old');
  writeFileSync(join(claude(home), 'stale.txt'), 'old');
  assert.equal(run(home).status, 0);
  assert.notEqual(readFileSync(join(claude(home), 'scripts/clamp.mjs'), 'utf8'), 'old');
  assert.ok(!existsSync(join(claude(home), 'stale.txt')));
});

test('uninstall removes only tokenclamp', () => {
  const home = newHome();
  run(home);
  const other = join(home, '.claude/skills/other');
  mkdirSync(other);
  assert.equal(run(home, '--uninstall').status, 0);
  assert.ok(!existsSync(claude(home)) && !existsSync(agents(home)));
  assert.ok(existsSync(other));
});

test('never replaces or deletes a folder it did not create', () => {
  const home = newHome();
  mkdirSync(claude(home), { recursive: true });
  writeFileSync(join(claude(home), 'mine.txt'), 'keep');
  for (const args of [[], ['--uninstall']]) {
    assert.equal(run(home, ...args).status, 1);
    assert.equal(readFileSync(join(claude(home), 'mine.txt'), 'utf8'), 'keep');
  }
});

test('never writes through a symlink', () => {
  const home = newHome();
  const target = newHome();
  writeFileSync(join(target, 'SKILL.md'), '---\nname: tokenclamp\n---\n');
  mkdirSync(join(home, '.claude/skills'), { recursive: true });
  symlinkSync(target, claude(home), 'junction');
  assert.equal(run(home).status, 1);
  assert.ok(!existsSync(join(target, 'scripts')));
});

test('unknown options fail without changing anything', () => {
  const home = newHome();
  assert.equal(run(home, '--unistall').status, 2);
  assert.ok(!existsSync(claude(home)));
});
