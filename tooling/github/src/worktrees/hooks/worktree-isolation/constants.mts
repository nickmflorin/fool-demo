/**
 * Defines the command segment that launches a Claude Code session: `claude` as its first word,
 * after at most one `env`, `exec` or `nohup` and any variable assignments.
 */
export const SessionLaunchPattern = /^\s*(?:(?:env|exec|nohup)\s+)?(?:\w+=\S*\s+)*claude(?:\s|$)/;

/**
 * Defines the text a denial of a session launch ends on, naming the procedure that starts the
 * session in another checkout without the developer running the command.
 */
export const SessionLaunchNote =
  ' This call launches a Claude Code session in another checkout. Start it through "Starting a ' +
  'Session in Another Checkout", under step 3 of ' +
  '.claude/skills/sessions-starting-background/SKILL.md: ExitWorktree (action keep) to the main ' +
  'checkout, git worktree add there (--detach for a session that only reads), EnterWorktree ' +
  '(path) into it, claude --bg from inside it, then EnterWorktree (path) back. Never hand the ' +
  'developer the launch command to run in a terminal.';
