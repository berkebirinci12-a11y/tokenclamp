// Creates one project folder per run. Usage: node setup.mjs <out dir> <repository root> [reps]
// Set ARMS=tokenclamp to leave out the baseline, and TOKENCLAMP to test another level.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { join, resolve } from 'node:path';

const [out, repo, reps = '3'] = process.argv.slice(2);
const areas = 'address banner catalog coupon currency customer delivery email feature inventory label locale loyalty notice parcel payment product rating region review search shelf supplier tax warehouse'.split(' ');

function project(dir, { bug }) {
  const write = (p, s) => {
    mkdirSync(join(dir, p, '..'), { recursive: true });
    writeFileSync(join(dir, p), s);
  };
  write('package.json', JSON.stringify({ name: 'shop', private: true, type: 'module', scripts: { test: 'node --test --test-reporter=spec' } }, null, 2) + '\n');
  write('src/money.mjs', `// Rounds an amount to cents, halves away from zero, for any positive amount up to 1,000,000.
export function roundCents(amount) {
  return ${bug ? 'Math.round(amount * 100) / 100' : 'Number(Math.round(Number(`${amount}e2`)) + \'e-2\')'};
}

export const formatPrice = (amount) => roundCents(amount).toFixed(2);
`);
  write('src/cart.mjs', `import { roundCents } from './money.mjs';

export function cartTotal(items, discount = 0) {
  const sum = items.reduce((total, item) => total + item.price * item.quantity, 0);
  return roundCents(sum * (1 - discount));
}
`);
  write('src/invoice.mjs', `import { formatPrice, roundCents } from './money.mjs';

export function invoiceLine(item, taxRate) {
  const tax = roundCents(item.price * item.quantity * taxRate);
  return { name: item.name, tax, text: \`\${item.name}: \${formatPrice(item.price * item.quantity)}\` };
}
`);
  write('src/refund.mjs', `import { roundCents } from './money.mjs';

export const refundAmount = (paid, share) => roundCents(paid * share);
`);
  write('src/config.mjs', `const DEFAULTS = { sessionTtl: 3600, pageSize: 50, retries: 3 };

// sessionTtl is in seconds.
export function loadConfig(input = {}) {
  const config = { ...DEFAULTS, ...input };
  if (typeof config.sessionTtl !== 'number' || !Number.isFinite(config.sessionTtl) || config.sessionTtl <= 0) {
    throw new RangeError('sessionTtl must be a positive number');
  }
  if (!Number.isInteger(config.pageSize) || config.pageSize < 1) throw new RangeError('pageSize must be a positive integer');
  return config;
}
`);
  write('src/order-store.mjs', `export class OrderStore {
  constructor(orders = []) {
    this.orders = orders.map((order) => ({ exportedAt: null, ...order }));
  }

  findPending({ offset, limit }) {
    return this.orders
      .filter((order) => order.exportedAt === null && order.status === 'paid')
      .sort((a, b) => a.id - b.id)
      .slice(offset, offset + limit);
  }

  markExported(ids, when) {
    for (const order of this.orders) if (ids.includes(order.id)) order.exportedAt = when;
  }
}
`);
  write('src/export-job.mjs', `import { withRetry } from './retry.mjs';

// Runs every night. Sends all paid orders that were not exported yet.
export async function exportOrders(store, send, { pageSize = 50, now = () => new Date() } = {}) {
  let offset = 0;
  let sent = 0;
  for (;;) {
    const page = store.findPending({ offset, limit: pageSize });
    if (page.length === 0) return sent;
    await withRetry(() => send(page));
    store.markExported(page.map((order) => order.id), now());
    sent += page.length;
    offset += pageSize;
  }
}
`);
  write('src/retry.mjs', `export async function withRetry(task, retries = 3, wait = (ms) => new Promise((r) => setTimeout(r, ms))) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await task();
    } catch (error) {
      if (attempt >= retries) throw error;
      await wait(50 * 2 ** attempt);
    }
  }
}
`);
  areas.forEach((area, a) => {
    const body = Array.from({ length: 16 }, (_, i) => `// Returns the ${area} rule ${i} for a level.
export function ${area}Rule${i}(level) {
  if (level < 0) throw new RangeError('${area} level must not be negative');
  const base = level * ${i + a + 2};
  return base > ${100 + i * 7} ? ${100 + i * 7} : base;
}
`).join('\n');
    write(`src/${area}.mjs`, body);
    write(`test/${area}.test.mjs`, `import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../src/${area}.mjs';

${Array.from({ length: 16 }, (_, i) => `test('${area} rule ${i} is capped and scales', () => {
  assert.equal(rules.${area}Rule${i}(1), ${i + a + 2});
  assert.equal(rules.${area}Rule${i}(1000), ${100 + i * 7});
});`).join('\n')}
`);
  });
  write('test/cart.test.mjs', `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cartTotal } from '../src/cart.mjs';

test('cart total adds items', () => assert.equal(cartTotal([{ price: 2, quantity: 3 }]), 6));
test('cart total rounds half a cent up', () => assert.equal(cartTotal([{ price: 1.005, quantity: 1 }]), 1.01));
`);
  write('test/config.test.mjs', `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.mjs';

test('config has defaults', () => assert.equal(loadConfig().sessionTtl, 3600));
test('config rejects a bad ttl', () => assert.throws(() => loadConfig({ sessionTtl: -1 }), RangeError));
`);
  write('test/export-job.test.mjs', `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportOrders } from '../src/export-job.mjs';
import { OrderStore } from '../src/order-store.mjs';

test('export sends paid orders once', async () => {
  const store = new OrderStore([{ id: 1, status: 'paid' }, { id: 2, status: 'open' }, { id: 3, status: 'paid' }]);
  const seen = [];
  assert.equal(await exportOrders(store, async (page) => seen.push(...page)), 2);
  assert.equal(await exportOrders(store, async (page) => seen.push(...page)), 0);
  assert.deepEqual(seen.map((o) => o.id), [1, 3]);
});
`);
}

export const tasks = {
  bugfix: 'A test in this project fails (`npm test`). Find out why and fix it properly.',
  feature: `Add \`parseDuration(text)\` in \`src/duration.mjs\`. It turns text such as \`1h30m\`, \`90s\` or \`2d 4h\` into seconds.

- Units are d, h, m and s, in any letter case. Numbers are whole numbers.
- Spaces between parts and around the text are allowed.
- Each unit appears at most once, and larger units come first. Anything else, including empty text, throws a \`RangeError\`.

Then let \`sessionTtl\` in \`src/config.mjs\` also accept such a text. \`loadConfig\` must still return it in seconds, and all existing checks must still hold. Add tests.`,
  diagnose: 'Support reports that the nightly order export misses orders on busy days. The missing orders arrive one or more nights later. Find the cause. Do not change any file. Reply with the cause, where it is, and how you would fix it.',
};

if (out) {
  const jobs = Object.keys(tasks).flatMap((task) => (process.env.ARMS ?? 'baseline,tokenclamp').split(',').flatMap((arm) => Array.from({ length: Number(reps) }, () => ({ task, arm }))));
  for (let i = jobs.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [jobs[i], jobs[j]] = [jobs[j], jobs[i]];
  }
  const tool = resolve(out, 'tools');
  for (const part of ['hooks', 'skills']) cpSync(join(repo, part), join(tool, part), { recursive: true });
  // The exact text that the plugin sends when a session starts.
  const hook = spawnSync(process.execPath, [join(tool, 'hooks/mode.mjs')], {
    encoding: 'utf8',
    input: JSON.stringify({ hook_event_name: 'SessionStart', session_id: 'bench' }),
    env: { ...process.env, CLAUDE_PLUGIN_DATA: join(tool, 'data') },
  });
  const rules = JSON.parse(hook.stdout).hookSpecificOutput.additionalContext;
  const map = {};
  jobs.forEach(({ task, arm }, i) => {
    const id = `r${String(i + 1).padStart(2, '0')}`;
    map[id] = { task, arm };
    project(join(out, id, 'shop'), { bug: task === 'bugfix' });
    writeFileSync(join(out, id, 'BRIEF.md'), `${arm === 'tokenclamp' ? `${rules.trim()}\n\n` : ''}# Task\n\nThe project is in the \`shop\` folder next to this file. It has no dependencies to install.\n\n${tasks[task]}\n`);
  });
  writeFileSync(join(out, '..', 'map.json'), JSON.stringify(map, null, 2));
  console.log(`${jobs.length} runs ready`);
}
