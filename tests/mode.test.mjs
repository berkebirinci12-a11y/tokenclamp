import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../hooks/mode.mjs', import.meta.url));
function setup(env = {}) {
  const data = mkdtempSync(join(tmpdir(), 'clamp-mode-'));
  return (event, input = {}) => {
    const r = spawnSync(process.execPath, [script], {
      encoding: 'utf8',
      input: JSON.stringify({ session_id: 's1', hook_event_name: event, ...input }),
      env: { ...process.env, TOKENCLAMP: '', CLAUDE_PLUGIN_DATA: data, ...env },
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout ? JSON.parse(r.stdout) : null;
  };
}
const context = (out) => out?.hookSpecificOutput?.additionalContext ?? '';

test('ultra is active from the first message', () => {
  const text = context(setup()('SessionStart', { source: 'startup' }));
  assert.match(text, /tokenclamp ultra/);
  assert.match(text, /node "[^"]*skills\/tokenclamp\/scripts\/clamp\.mjs"/);
  assert.ok(!/^---/.test(text));
  assert.ok(!/\*\*(lite|full)\*\*/.test(text), 'only the active level is sent');
});

test('the injected rules stay small', () => {
  const text = context(setup()('SessionStart')).replace(/"[^"]*clamp\.mjs"/, '"clamp.mjs"');
  assert.ok(text.length < 1700, `${text.length} characters`);
});

test('an ordinary message adds nothing', () => {
  const hook = setup();
  hook('SessionStart');
  assert.equal(hook('UserPromptSubmit', { prompt: 'fix the login bug' }), null);
  assert.equal(hook('UserPromptSubmit', { prompt: 'what does tokenclamp ultra do?' }), null);
});

test('switching costs no request, and the next message carries the new level once', () => {
  const hook = setup();
  hook('SessionStart');
  for (const prompt of ['tokenclamp lite', '/tokenclamp lite', '/tokenclamp:tokenclamp lite', ' Tokenclamp LITE ']) {
    const out = hook('UserPromptSubmit', { prompt });
    assert.equal(out.decision, 'block', prompt);
    assert.match(out.reason, /lite/);
  }
  assert.match(context(hook('UserPromptSubmit', { prompt: 'go on' })), /tokenclamp lite/);
  assert.equal(hook('UserPromptSubmit', { prompt: 'go on' }), null);
});

test('the level is kept for new sessions', () => {
  const hook = setup();
  hook('UserPromptSubmit', { prompt: 'tokenclamp full' });
  assert.match(context(hook('SessionStart', { session_id: 's2' })), /tokenclamp full/);
});

test('off silences new sessions and subagents, on restores the last level', () => {
  const hook = setup();
  hook('SessionStart');
  hook('UserPromptSubmit', { prompt: 'tokenclamp full' });
  for (const prompt of ['stop tokenclamp', 'tokenclamp off']) assert.equal(hook('UserPromptSubmit', { prompt }).decision, 'block');
  assert.match(context(hook('UserPromptSubmit', { prompt: 'hi' })), /off/);
  assert.equal(hook('UserPromptSubmit', { prompt: 'hi' }), null);
  assert.equal(hook('SessionStart', { session_id: 's2' }), null);
  assert.equal(hook('SubagentStart'), null);
  assert.match(hook('UserPromptSubmit', { prompt: 'tokenclamp on' }).reason, /full/);
});

test('subagents get the same rules without changing the session record', () => {
  const hook = setup();
  const out = hook('SubagentStart', { agent_type: 'Explore' });
  assert.equal(out.hookSpecificOutput.hookEventName, 'SubagentStart');
  assert.match(context(out), /tokenclamp ultra/);
});

test('status reports real usage from the transcript, each request once', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'clamp-log-')), 't.jsonl');
  const line = (id, read, out) => JSON.stringify({ type: 'assistant', message: { id, usage: { input_tokens: 10, cache_read_input_tokens: read, cache_creation_input_tokens: 90, output_tokens: out } } });
  writeFileSync(file, [line('a', 900, 1), line('a', 900, 50), 'broken', line('b', 1900, 70)].join('\n'));
  const out = setup()('UserPromptSubmit', { prompt: 'tokenclamp status', transcript_path: file });
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /ultra/);
  assert.match(out.reason, /2 requests/);
  assert.match(out.reason, /120 output/);
  assert.match(out.reason, /2,000/);
});

test('status works without a transcript', () => {
  assert.match(setup()('UserPromptSubmit', { prompt: 'tokenclamp status', transcript_path: 'missing' }).reason, /ultra/);
});

test('TOKENCLAMP sets the level and wins over the saved one', () => {
  assert.equal(setup({ TOKENCLAMP: 'off' })('SessionStart'), null);
  assert.match(context(setup({ TOKENCLAMP: 'lite' })('SessionStart')), /tokenclamp lite/);
  assert.match(setup({ TOKENCLAMP: 'lite' })('UserPromptSubmit', { prompt: 'tokenclamp ultra' }).reason, /TOKENCLAMP/);
});

test('broken input and an odd session id are harmless', () => {
  const hook = setup();
  hook('SessionStart', { session_id: '../../evil' });
  hook('UserPromptSubmit', {});
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8', input: 'nope' });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
});
