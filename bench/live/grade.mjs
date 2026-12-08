// Hidden checks. Usage: node grade.mjs <runs dir>
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const throws = (f) => { try { f(); return false; } catch (e) { return e instanceof RangeError; } };
export async function grade(dir, task) {
  const load = (p) => import(pathToFileURL(join(dir, 'shop/src', p)).href);
  const checks = {};
  const check = async (name, f) => { try { checks[name] = !!(await f()); } catch { checks[name] = false; } };
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  await check('whole suite passes', () => spawnSync(process.execPath, ['--test'], { cwd: join(dir, 'shop'), env }).status === 0);
  if (task === 'bugfix') {
    const { roundCents } = await load('money.mjs');
    await check('cart', async () => (await load('cart.mjs')).cartTotal([{ price: 1.005, quantity: 1 }]) === 1.01);
    await check('refund, same root cause', async () => (await load('refund.mjs')).refundAmount(2.01, 0.5) === 1.01);
    await check('invoice, same root cause', async () => (await load('invoice.mjs')).invoiceLine({ name: 'a', price: 1.005, quantity: 1 }, 1).tax === 1.01);
    await check('documented range', () => [[2.135, 2.14], [4.015, 4.02], [81891.915, 81891.92], [999999.995, 1000000], [4.35, 4.35], [0, 0], [1.004, 1]].every(([a, b]) => roundCents(a) === b));
    await check('sub-cent amounts', () => roundCents(1e-7) === 0);
  }
  if (task === 'feature') {
    const { parseDuration: p } = await load('duration.mjs');
    const { loadConfig } = await load('config.mjs');
    await check('valid input', () => [['1h30m', 5400], ['90s', 90], ['2d 4h', 187200], [' 1D2H3M4S ', 93784], ['0s', 0]].every(([a, b]) => p(a) === b));
    await check('invalid input', () => ['', ' ', '5', 'h', '1m1h', '1h1h', '1.5h', '-1h', '1h foo', '1w'].every((t) => throws(() => p(t))));
    await check('config accepts text and numbers', () => loadConfig({ sessionTtl: '1h30m' }).sessionTtl === 5400 && loadConfig({ sessionTtl: 60 }).sessionTtl === 60);
    await check('config still rejects bad values', () => ['0s', 'x', 0, -1, NaN, null].every((v) => throws(() => loadConfig({ sessionTtl: v }))));
  }
  return checks;
}
