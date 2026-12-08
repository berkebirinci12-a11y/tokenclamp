// Usage: node measure.mjs <dir with map.json and runs/> <dir with agent transcripts>
// Cost is in input-token equivalents: new context 1.25, cached context 0.1, output 5.
// The shared prefix of the first request counts as cached in every run, so that launch order does not matter.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { grade } from './grade.mjs';

const [root, transcripts] = process.argv.slice(2);
const map = JSON.parse(readFileSync(join(root, 'map.json'), 'utf8'));
const rows = [];
for (const file of readdirSync(transcripts)) {
  let text;
  try { text = readFileSync(join(transcripts, file), 'utf8'); } catch { continue; }
  const at = text.indexOf(`${root}/runs/`);
  const id = at < 0 ? '' : text.slice(at + root.length + 6).slice(0, 3);
  if (!id || !map[id]) continue;
  const requests = new Map();
  const tools = new Map();
  let reply = '';
  for (const line of text.split('\n')) {
    let m;
    try { m = JSON.parse(line); } catch { continue; }
    if (m.type !== 'assistant') continue;
    const u = m.message.usage;
    const old = requests.get(m.message.id);
    requests.set(m.message.id, { context: u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), output: Math.max(u.output_tokens, old?.output ?? 0) });
    for (const c of m.message.content) {
      if (c.type === 'tool_use') tools.set(c.id, `${c.name}: ${c.input.command ?? c.input.file_path ?? c.input.pattern ?? ''}`);
      if (c.type === 'text') reply = c.text;
    }
  }
  const list = [...requests.values()];
  let cost = 0;
  list.forEach((r, i) => {
    const before = i ? Math.min(list[i - 1].context, r.context) : r.context;
    cost += before * 0.1 + (r.context - before) * 1.25 + r.output * 5;
  });
  const checks = await grade(join(root, 'runs', id), map[id].task);
  rows.push({ id, ...map[id], requests: list.length, added: list.at(-1).context - list[0].context, output: list.reduce((s, r) => s + r.output, 0), cost: Math.round(cost), prefix: list[0].context, failed: Object.keys(checks).filter((k) => !checks[k]), tools: [...tools.values()], clamp: [...tools.values()].some((t) => t.includes('clamp.mjs')), reply });
}
rows.sort((a, b) => a.task.localeCompare(b.task) || a.arm.localeCompare(b.arm) || a.id.localeCompare(b.id));
writeFileSync(join(root, 'results.json'), JSON.stringify(rows, null, 2));
for (const r of rows) console.log([r.id, r.task, r.arm, `req ${r.requests}`, `added ${r.added}`, `out ${r.output}`, `cost ${r.cost}`, `clamp ${r.clamp}`, r.failed.length ? `FAILED ${r.failed}` : 'ok'].join('  '));
const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
console.log('prefix', Math.min(...rows.map((r) => r.prefix)), Math.max(...rows.map((r) => r.prefix)));
if (new Set(rows.map((r) => r.arm)).size === 2) for (const task of [...new Set(rows.map((r) => r.task)), 'all']) {
  const pick = (arm) => rows.filter((r) => (task === 'all' || r.task === task) && r.arm === arm);
  for (const key of ['requests', 'added', 'output', 'cost']) {
    const [b, t] = [mean(pick('baseline').map((r) => r[key])), mean(pick('tokenclamp').map((r) => r[key]))];
    console.log(task, key, b.toFixed(0), t.toFixed(0), `${((t / b - 1) * 100).toFixed(0)}%`);
  }
}
