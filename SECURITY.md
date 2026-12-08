# Security

## Reporting a vulnerability

Please use [private vulnerability reporting](https://github.com/berkebirinci12-a11y/tokenclamp/security/advisories/new) instead of a public issue. Only the latest release is supported.

## What tokenclamp does on your machine

- The hooks run locally with your user rights. They read the hook input and write log files. They make no network requests and collect no telemetry.
- In bypass permissions mode only, a hook puts `clamp.mjs` in front of simple build, test and install commands. It never approves a command, and it changes nothing in other permission modes, so your permission rules keep matching.
- The chosen level and one small file per session are stored in the plugin's data folder. Session files older than a week are deleted.
- `tokenclamp status` reads the token counts in the session's own transcript. Nothing from it is stored or sent.
- `clamp.mjs` runs exactly the command it is given, with your user rights. With a single argument, that argument is run by your shell.
- Full command output is stored in `tokenclamp-*` folders in the system temp directory. On Linux and macOS only your user can read them. On Windows they inherit the permissions of your temp folder.
- Logs contain whatever the command printed, including secrets if it prints any. Folders older than 24 hours are deleted the next time a log is written. Delete them earlier by removing `tokenclamp-*` from your temp directory.
- The installer writes only to `skills/tokenclamp` in your Claude Code folder and in `~/.agents`. It refuses links and folders that are not tokenclamp.
