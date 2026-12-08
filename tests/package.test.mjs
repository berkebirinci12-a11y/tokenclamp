import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8').replace(/\r\n/g, '\n');
const json = (p) => JSON.parse(read(p));

test('names and versions agree everywhere', () => {
  const plugin = json('.claude-plugin/plugin.json');
  const market = json('.claude-plugin/marketplace.json');
  assert.equal(market.plugins[0].name, plugin.name);
  assert.equal(json('package.json').version, plugin.version);
  assert.match(read('CHANGELOG.md'), new RegExp(`## \\[${plugin.version.replaceAll('.', '\\.')}\\]`));
});

test('SKILL.md frontmatter follows the Agent Skills spec', () => {
  const [, front] = read('skills/tokenclamp/SKILL.md').match(/^---\n([\s\S]+?)\n---\n/);
  assert.match(front, /^name: tokenclamp$/m);
  const description = front.match(/^description: (.+)$/m)[1];
  assert.ok(description.length <= 1024);
});

test('the skill practices what it preaches: body under 2200 characters', () => {
  const body = read('skills/tokenclamp/SKILL.md').replace(/^---\n[\s\S]+?\n---\n/, '');
  assert.ok(body.length < 2200, `body is ${body.length} characters`);
});

test('hook scripts exist', () => {
  for (const groups of Object.values(json('hooks/hooks.json').hooks))
    for (const { hooks } of groups)
      for (const h of hooks) assert.ok(existsSync(new URL(h.args[0].replace('${CLAUDE_PLUGIN_ROOT}/', ''), root)), h.args[0]);
});

test('relative links in the docs resolve', () => {
  for (const file of ['README.md', 'README.tr.md', 'CONTRIBUTING.md', 'BENCHMARK.md', 'bench/live/README.md']) {
    for (const [, link] of read(file).matchAll(/(?:\]\(|src="|href="|srcset=")([^)"#\s]+)/g)) {
      if (/^[a-z]+:/.test(link) || link.startsWith('../../')) continue;
      assert.ok(existsSync(new URL(link, new URL(file, root))), `${file}: ${link}`);
    }
  }
});
