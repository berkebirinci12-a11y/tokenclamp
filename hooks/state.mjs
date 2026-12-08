// The active level: the TOKENCLAMP variable, else the saved choice, else ultra.
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const LEVELS = ['lite', 'full', 'ultra'];
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const dir = process.env.CLAUDE_PLUGIN_DATA || join(homedir(), '.claude', 'tokenclamp');

function read(name) {
  try {
    return readFileSync(join(dir, name), 'utf8').trim();
  } catch {
    return '';
  }
}

function write(name, value) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), value);
}

const valid = (value, options) => (options.includes(value) ? value : '');

export const fixedMode = () => valid((process.env.TOKENCLAMP || '').toLowerCase(), [...LEVELS, 'off']);
export const currentMode = () => fixedMode() || valid(read('mode'), [...LEVELS, 'off']) || 'ultra';
export const lastLevel = () => valid(read('level'), LEVELS) || 'ultra';

export function saveMode(mode) {
  write('mode', mode);
  if (mode !== 'off') write('level', mode);
}

// Which level a session was last told about. Lets ordinary messages add nothing.
const sessionFile = (id) => `session-${String(id).replace(/[^\w-]/g, '_').slice(0, 80)}`;
export const toldMode = (id) => read(sessionFile(id)) || 'off';

export function setToldMode(id, mode) {
  write(sessionFile(id), mode);
  for (const name of readdirSync(dir)) {
    if (!name.startsWith('session-')) continue;
    try {
      if (Date.now() - statSync(join(dir, name)).mtimeMs > WEEK_MS) rmSync(join(dir, name));
    } catch {
      // Another session removed it first.
    }
  }
}
