// Runs simple noisy commands through clamp.mjs, because a PostToolUse hook
// cannot shorten the output of a command that fails.
// Only in bypass mode: elsewhere, permission rules such as Bash(npm test)
// would stop matching the changed command.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isNoisy } from './post-tool-use.mjs';
import { currentMode } from './state.mjs';

const script = fileURLToPath(new URL('../skills/tokenclamp/scripts/clamp.mjs', import.meta.url)).replaceAll('\\', '/');
const SIMPLE = /^(cd [\w./:@+-]+ && )?([\w./:@=+,-]+(?: [\w./:@=+,-]+)+)(?: 2>&1)?$/;

function main() {
  const { tool_input: input, permission_mode: permission } = JSON.parse(readFileSync(0, 'utf8'));
  if (permission !== 'bypassPermissions' || input.run_in_background || currentMode() === 'off') return;
  const match = input.command.trim().match(SIMPLE);
  if (!match || /^\w+=/.test(match[2]) || !isNoisy(match[2])) return;
  const command = `${match[1] ?? ''}node "${script}" ${match[2]}`;
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', updatedInput: { ...input, command } } }));
}

try {
  main();
} catch {
  // Fail open: the original command runs.
}
