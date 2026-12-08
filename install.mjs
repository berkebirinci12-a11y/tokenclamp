#!/usr/bin/env node
// Copies the skill into the skills folders of Claude Code and other agents.
// Usage: npx github:berkebirinci12-a11y/tokenclamp [--uninstall]
import { cpSync, lstatSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('./skills/tokenclamp', import.meta.url));
const targets = [
  join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'skills', 'tokenclamp'),
  join(homedir(), '.agents', 'skills', 'tokenclamp'),
];

// Returns false when nothing is there. Throws when it is not our own folder.
function isInstalled(target) {
  const stat = lstatSync(target, { throwIfNoEntry: false });
  if (!stat) return false;
  if (stat.isSymbolicLink()) throw new Error(`${target} is a link. Remove it first.`);
  let skill = '';
  try {
    skill = readFileSync(join(target, 'SKILL.md'), 'utf8');
  } catch {
    // Handled below: without our SKILL.md this is someone else's folder.
  }
  if (!/^name: tokenclamp\r?$/m.test(skill)) throw new Error(`${target} exists but is not tokenclamp. Move it first.`);
  return true;
}

function main(args) {
  if (args.some((a) => a !== '--uninstall')) {
    console.error('Usage: npx github:berkebirinci12-a11y/tokenclamp [--uninstall]');
    return 2;
  }
  const uninstall = args.length > 0;
  const installed = targets.map(isInstalled); // Check every folder before changing any.
  targets.forEach((target, i) => {
    if (installed[i]) rmSync(target, { recursive: true, force: true });
    if (!uninstall) {
      mkdirSync(dirname(target), { recursive: true });
      cpSync(source, target, { recursive: true });
    }
    if (installed[i] || !uninstall) console.log(`${uninstall ? 'Removed' : 'Installed'} ${target}`);
  });
  console.log(uninstall ? 'tokenclamp is uninstalled.' : '\nDone. Start a new session and type /tokenclamp, or just ask your agent to save tokens.');
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  console.error(`tokenclamp: ${error.message}`);
  process.exitCode = 1;
}
