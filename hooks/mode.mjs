// Sends the rules once per session and once per subagent. Handles
// `tokenclamp lite|full|ultra|on|off|status` without a model request.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { currentMode, fixedMode, lastLevel, LEVELS, saveMode, setToldMode, toldMode } from './state.mjs';

const skill = new URL('../skills/tokenclamp/', import.meta.url);

function rules(level) {
  const script = fileURLToPath(new URL('scripts/clamp.mjs', skill)).replaceAll('\\', '/');
  const others = LEVELS.filter((l) => l !== level).join('|');
  return readFileSync(new URL('SKILL.md', skill), 'utf8')
    .replaceAll('\r\n', '\n')
    .replace(/^---\n[\s\S]+?\n---\n/, '')
    .replace(/<!-- manual -->[\s\S]*?<!-- \/manual -->\n*/g, '')
    .replace(new RegExp(`^- \\*\\*(?:${others})\\*\\*.*\\n`, 'gm'), '')
    .replace('# tokenclamp', `# tokenclamp ${level}`)
    .replaceAll('node scripts/clamp.mjs', () => `node "${script}"`)
    .trim();
}

function usage(path) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    return '';
  }
  const requests = new Map();
  for (const line of text.split('\n')) {
    let message;
    try {
      message = JSON.parse(line).message;
    } catch {
      continue;
    }
    const u = message?.usage;
    if (!u || !message.id) continue;
    // One request is logged once per content block. The last entry is complete.
    requests.set(message.id, {
      context: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
      output: u.output_tokens ?? 0,
    });
  }
  const list = [...requests.values()];
  if (!list.length) return '';
  const n = (x) => x.toLocaleString('en');
  const output = list.reduce((sum, r) => sum + r.output, 0);
  return `\nThis session: ${n(list.length)} requests, ${n(output)} output tokens, ${n(list.at(-1).context)} tokens of context sent with the last request.`;
}

function command(prompt, input) {
  const word = prompt.trim().toLowerCase().match(/^\/?(?:tokenclamp:)?tokenclamp\s+(lite|full|ultra|on|off|status)$/)?.[1] ?? (/^stop tokenclamp$/i.test(prompt.trim()) ? 'off' : '');
  if (!word) return null;
  if (word === 'status') return `tokenclamp: ${currentMode()}${usage(input.transcript_path)}`;
  if (fixedMode()) return `tokenclamp: ${fixedMode()}, set by the TOKENCLAMP environment variable. Change it there.`;
  const mode = word === 'on' ? lastLevel() : word;
  saveMode(mode);
  return `tokenclamp: ${mode}. ${mode === 'off' ? 'Type "tokenclamp on" to turn it back on.' : 'Applies from your next message.'}`;
}

function main() {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const event = input.hook_event_name;
  const say = (additionalContext) => process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext } }));

  if (event === 'UserPromptSubmit') {
    const reason = command(String(input.prompt ?? ''), input);
    if (reason) return void process.stdout.write(JSON.stringify({ decision: 'block', reason }));
  }

  const mode = currentMode();
  if (event === 'UserPromptSubmit' && toldMode(input.session_id) === mode) return;
  if (event !== 'SubagentStart') setToldMode(input.session_id, mode);
  if (mode !== 'off') say(rules(mode));
  else if (event === 'UserPromptSubmit') say('tokenclamp is off. Its rules no longer apply.');
}

try {
  main();
} catch {
  // Never get in the way of a session.
}
