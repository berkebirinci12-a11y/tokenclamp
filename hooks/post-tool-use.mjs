// Replaces long output of known-noisy commands with a clamped version.
// Anything unexpected leaves the original result untouched.
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { clamp, saveLog } from '../skills/tokenclamp/scripts/clamp.mjs';
import { currentMode } from './state.mjs';

const NOISY = new RegExp(
  '^(?:' +
    [
      '(?:npm|pnpm|yarn|bun) (?:test|t|run|ci|i|install|add|build|update|rebuild)',
      'yarn$',
      '(?:(?:npx|bunx|pnpm exec|yarn) )?(?:jest|vitest|mocha|ava|playwright|cypress|tsc|eslint|webpack|turbo|nx|vite build|next build)',
      'node --test',
      '(?:python3?|py) -m (?:pytest|unittest|tox|pip install)',
      '(?:pytest|tox|nox|mypy|pip3? install|uv sync|uv add|uv pip install|poetry install)',
      'cargo (?:build|test|check|clippy|install)',
      'go (?:build|test|vet|install|get)',
      '(?:\\./)?(?:mvn|mvnw|gradle|gradlew)',
      'dotnet (?:build|test|restore|publish)',
      '(?:make|cmake|ninja|bazel|xcodebuild)',
      'swift (?:build|test)',
      'docker (?:build|buildx|pull|compose (?:build|pull))',
      '(?:bundle install|(?:bundle exec )?(?:rspec|rake)|composer install|phpunit)',
    ].join('|') +
    ')(?![\\w./-])',
);
const NEUTRAL = /^(?:cd|export|set|echo|mkdir|true)\b/;

// Every part of the command must be known. `cat a.ts && npm test` is left
// alone because the file content is something the model asked to see.
export function isNoisy(command) {
  if (/--(?:help|version|json)\b/.test(command)) return false;
  const parts = command
    .replace(/\s*\d?>&\d/g, '')
    .split(/&&|\|\||;|\n/)
    .map((part) => part.trim().replace(/^(?:\w+=\S*\s+)+/, '').replace(/\s+/g, ' '))
    .filter(Boolean);
  if (parts.some((part) => /[|<>`]|\$\(/.test(part))) return false;
  return parts.some((part) => NOISY.test(part)) && parts.every((part) => NOISY.test(part) || NEUTRAL.test(part));
}

function main() {
  if (currentMode() === 'off') return;
  const { tool_input: input, tool_response: response } = JSON.parse(readFileSync(0, 'utf8'));
  if (typeof response?.stdout !== 'string' || typeof input?.command !== 'string') return;
  // Images, background tasks and output Claude Code already moved to a file.
  if (response.isImage || response.interrupted || response.backgroundTaskId || response.persistedOutputPath) return;
  if (!isNoisy(input.command)) return;

  const raw = [response.stdout, response.stderr].filter(Boolean).join('\n');
  const stdout = clamp(raw, () => saveLog(raw));
  if (stdout === null) return;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PostToolUse', updatedToolOutput: { ...response, stdout, stderr: '' } },
    }),
  );
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    main();
  } catch {
    // Fail open: the model sees the original output.
  }
}
