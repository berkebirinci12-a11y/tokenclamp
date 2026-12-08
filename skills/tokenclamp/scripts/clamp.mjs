#!/usr/bin/env node
// Runs a noisy command, saves its full output, prints only what matters.
// Usage: node clamp.mjs <command> [args...]   or   node clamp.mjs "<shell command>"
import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MIN_CHARS = 2000; // Shorter output is never touched.
export const BUDGET = 6000; // Target size of clamped output, in characters.

const PREFIX = 'tokenclamp-';
const LOG_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_LINE = 400;

const ANSI = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[@-Z\\-_]/g;
const PASS = /^\s*(?:[✓✔√]|ok\b|PASS\b)|\bPASSED\b|\.\.\. ok$/;
const ERROR = /error|exception|\bfail(?:s|ed|ure|ures|ing)?\b|\bfatal\b|\bpanick?(?:ed)?\b|traceback|\bassert|\bnot ok\b|undefined reference|\bsegmentation fault\b|\b(?:cannot|can't|unable to|denied|missing|killed|timed out)\b|^E\s{2,}|^\s*[✗✘✖×●]/i;
const WARN = /\bwarn(?:ing)?s?\b|\bdeprecated\b/i;

const isError = (line) => ERROR.test(line) && !PASS.test(line);

export function clean(text) {
  return text
    .replace(ANSI, '')
    .replace(/\r+\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\r+$/, '').replace(/^[^]*\r/, ''))
    .join('\n');
}

// Folds runs of repeated lines. `n` is how many source lines an entry stands for.
function fold(lines) {
  const runs = [];
  for (const raw of lines) {
    const text = raw.trimEnd();
    const last = runs.at(-1);
    if (last && last.text === text) last.n++;
    else runs.push({ text, n: 1 });
  }

  const out = [];
  for (let i = 0; i < runs.length; ) {
    const shape = runs[i].text.replace(/\d+/g, '#');
    let end = i + 1;
    if (!isError(runs[i].text) && !WARN.test(runs[i].text)) {
      while (end < runs.length && runs[end].text.replace(/\d+/g, '#') === shape) end++;
    }
    const group = runs.slice(i, end);
    if (group.length >= 4) {
      const n = group.slice(1, -1).reduce((sum, r) => sum + r.n, 0);
      out.push(group[0], { text: `[${n} similar lines]`, n }, group.at(-1));
    } else {
      out.push(...group);
    }
    i = end;
  }
  return out.map(({ text, n }) => ({ n, text: n > 1 && text && !/^\[\d+ similar lines\]$/.test(text) ? `${text}  [x${n}]` : text }));
}

const shorten = (line) =>
  line.length <= MAX_LINE ? line : `${line.slice(0, 280)} [${line.length - 360} chars cut] ${line.slice(-80)}`;

export function compress(text, budget = BUDGET) {
  const entries = fold(clean(text).trimEnd().split('\n'));
  const whole = entries.map((e) => e.text).join('\n');
  if (whole.length <= budget / 2) return whole;

  const lines = entries.map((e) => shorten(e.text));
  const keep = new Set();
  let used = 0;
  const add = (i, limit) => {
    if (i < 0 || i >= lines.length || keep.has(i)) return;
    const gap = keep.has(i - 1) || keep.has(i + 1) ? 0 : 24;
    const cost = lines[i].length + 1 + gap;
    if (used + cost > limit) return;
    keep.add(i);
    used += cost;
  };

  // Priority: last lines (the summary), first lines (what ran), distinct
  // errors, their context, warnings. Extra tail only if no error was recognised.
  for (let k = 1; k <= 20; k++) add(lines.length - k, budget * 0.35);
  for (let k = 0; k < 5; k++) add(k, budget * 0.45);

  const seen = new Set();
  const errors = [];
  lines.forEach((line, i) => {
    if (!isError(line) || seen.has(line)) return;
    seen.add(line);
    errors.push(i);
  });
  for (const i of errors) add(i, budget * 0.8);
  // Near context for every error first, then the longer detail (diffs, stacks).
  for (const offsets of [[1, 2, -1, 3, 4], [5, 6, 7, 8, 9, 10, 11, 12, -2]]) {
    for (const i of errors) if (keep.has(i)) for (const d of offsets) if (!PASS.test(lines[i + d] ?? '')) add(i + d, budget * 0.95);
  }
  lines.forEach((line, i) => WARN.test(line) && add(i, budget * 0.95));
  if (!errors.length) for (let k = 21; k <= 40; k++) add(lines.length - k, budget);

  const out = [];
  let omitted = 0;
  let hidden = 0;
  const flush = () => {
    if (omitted) out.push(`[${omitted} lines omitted${hidden ? `, ${hidden} with errors` : ''}]`);
    omitted = hidden = 0;
  };
  lines.forEach((line, i) => {
    if (!keep.has(i)) {
      omitted += entries[i].n;
      if (isError(line)) hidden += entries[i].n;
      return;
    }
    flush();
    out.push(line);
  });
  flush();
  return out.join('\n');
}

function isJson(text) {
  if (!/^\s*[[{]/.test(text)) return false;
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

// Returns clamped text, or null when the original should be used as is.
// `log` is a path, or a function that writes the log and returns its path.
export function clamp(raw, log) {
  if (raw.length < MIN_CHARS || isJson(raw)) return null;
  const small = compress(raw);
  if (small.length > raw.length * 0.8) return null;
  const path = typeof log === 'function' ? log() : log;
  return `${small}\n[tokenclamp: ${raw.length} -> ${small.length} chars, full output: ${path}]`;
}

// mkdtemp gives a private, unpredictable directory, so logs are not readable
// by other users and cannot be redirected through a planted symlink.
export function newLogPath() {
  for (const name of readdirSync(tmpdir())) {
    if (!name.startsWith(PREFIX)) continue;
    const old = join(tmpdir(), name);
    try {
      if (Date.now() - statSync(old).mtimeMs > LOG_TTL_MS) rmSync(old, { recursive: true, force: true });
    } catch {
      // Someone else's directory, or already gone.
    }
  }
  return join(mkdtempSync(join(tmpdir(), PREFIX)), 'output.log');
}

export function saveLog(raw) {
  const path = newLogPath();
  writeFileSync(path, raw, { mode: 0o600 });
  return path;
}

// npm, yarn and friends are .cmd files on Windows and only start through cmd.exe.
function windowsCommand(args) {
  const bad = args.find((a) => /["%\r\n]/.test(a));
  if (bad !== undefined) throw new Error(`Cannot pass ${JSON.stringify(bad)} safely through cmd.exe. Pass the whole command as one string instead.`);
  return args.map((a) => (/^[\w\-.:\\/=@+,]+$/.test(a) ? a : `"${a}"`)).join(' ');
}

function main(args) {
  if (!args.length) {
    console.error('Usage: node clamp.mjs <command> [args...]   or   node clamp.mjs "<shell command>"');
    return 2;
  }
  const path = newLogPath();
  const fd = openSync(path, 'wx', 0o600);
  const options = { stdio: ['inherit', fd, fd], windowsHide: true };
  let result;
  try {
    if (args.length === 1) {
      // In Git Bash the caller writes bash syntax, so do not hand it to cmd.exe.
      result = spawnSync(args[0], { ...options, shell: process.env.MSYSTEM ? 'bash' : true });
    } else {
      result = spawnSync(args[0], args.slice(1), options);
      if (process.platform === 'win32' && result.error?.code === 'ENOENT') {
        result = spawnSync(windowsCommand(args), { ...options, shell: true });
      }
    }
  } catch (error) {
    result = { error };
  } finally {
    closeSync(fd);
  }

  const raw = readFileSync(path, 'utf8');
  const small = clamp(raw, path);
  process.stdout.write(small === null ? raw : `${small}\n`);
  if (small === null) rmSync(dirname(path), { recursive: true, force: true });
  if (result.error) {
    console.error(`tokenclamp: ${result.error.message}`);
    return 127;
  }
  if (result.signal) console.error(`tokenclamp: command killed by ${result.signal}`);
  return result.status ?? 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
