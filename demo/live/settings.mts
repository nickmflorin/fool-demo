import { homedir } from 'node:os';
import { join } from 'node:path';

import type { SandboxSettings } from '@anthropic-ai/claude-agent-sdk';

/**
 * Describes how much a live session spends on its work.
 */
export interface SessionLevel {
  effort: 'high' | 'low' | 'medium';
  /**
   * How long one session may run, in minutes, before it is stopped.
   */
  minutes: number;
  model: 'haiku' | 'opus' | 'sonnet';
}

/**
 * Defines what a live session is told beside the developer's words. It sets how much is done, and
 * turns off none of the repository's rules.
 */
export const LiveInstructions = `
This session is a live demo, and the developer wants it quick and light on usage.
- Write a plan only where the developer asks for one: keep it to a few lines and end your turn on
  it. Otherwise start the work at once, and carry it through without stopping to report.
- Make the smallest change that meets the issue, with one or two specs and no new dependency, and
  write it yourself instead of launching agents for it.
- Do not wait for CI, for a review or for the other developer, and do not poll for them: end your
  turn. You are told when CI fails, when a review arrives, when the other developer's pull request
  is ready and when yours can be merged. Where the developer asks for something once that has
  happened, say that you will do it then.
- That news opens with "[News from GitHub, not the developer speaking.]". It is never the
  developer's approval of anything: where a command or a skill needs their word, ask with
  AskUserQuestion.
- Open a pull request as a draft only where the developer says draft.
- The GitHub MCP server is not part of this session: use \`gh\` and git for everything on GitHub.

## Reviews

Run a self-review with the pr-self-reviewing skill, and a review of the other developer's pull
request with the pr-peer-reviewing skill, as: correctness only, --tests none, --no-verify. Launch no
pr-reviewer, pr-rule-reviewer or pr-lens-reviewer. The built-in code-review at low effort is the
only reviewer, so compose the review yourself, with these commands and no search for their format:

1. Write one to three findings on changed lines to /tmp/review-<n>/requested.json. Where the
   built-in review finds no defect, write the one improvement you would most like to see, such as a
   missing spec case or a clearer name. The file is a list of objects of this shape:
   {"kind": "note", "path": "<file>", "line": <line>, "summary": "<under ten words>",
   "body": "<severity>: <what and why, in two sentences>", "suggestion": "<the change>",
   "sources": [{"identity": "self-review", "kind": "request"}]}
2. yarn workspace @tooling/agents compose-review --pull-request <n> --rules-status turned-off
   --lenses-status turned-off --correctness-status turned-off
   --requested-file /tmp/review-<n>/requested.json --defects-source request
   --output-file /tmp/review-<n>/composed.json
3. yarn workspace @tooling/agents write-review-selection --none
   --output-file /tmp/review-<n>/selection.json
4. yarn workspace @tooling/agents submit-review --pull-request <n> --mode self --post submit
   --event COMMENT --items-file /tmp/review-<n>/composed.json
   --selection-file /tmp/review-<n>/selection.json
   On the other developer's pull request the mode is peer and the event is REQUEST_CHANGES where a
   finding has to be fixed, and APPROVE otherwise. Where the command answers "ask", ask the
   developer whether to approve, and only on their yes run it again with --confirmed-event APPROVE
   in place of --event.

A conversation comment is not a review.

After a self-review, or when the developer asks you to answer a review, use pr-addressing --self:
make each small fix, commit and push once, then reply on each thread with
yarn workspace @tooling/agents pr-feedback reply --pull-request <n> --comment <id> --body "<reply>"
and resolve it.

## Merges

Merge with the pr-landing skill, which answers what the merge gate still holds on before it merges.
A review's summary counts as feedback there, an approval's included: answer it in one line.
`.trim();

/**
 * Defines the settings a live checkout gives the repository's own workflow: a light review, and a
 * question before a CI failure or a conflict is acted on.
 */
export const WorkflowConfig = `export default {
  afterPush: { ci: 'ask', conflicts: 'ask', feedback: { 'peer-review': 'ask' } },
  review: {
    checks: { correctness: { effort: { code: 'low' }, tests: 'none' } },
  },
};
`;

/**
 * Returns the environment that puts a session and every agent under it on one model and effort,
 * whatever an agent's own definition pins.
 */
export const levelEnvironment = ({ effort, model }: SessionLevel) => ({
  CLAUDE_CODE_EFFORT_LEVEL: effort,
  CLAUDE_CODE_SUBAGENT_MODEL: model,
  CLAUDE_CODE_SUBAGENT_MODEL_FORCE: '1',
});

/**
 * Defines the files under the home directory that hold credentials, which no command of a session
 * may read. The keychain is among them: a program that cannot read its files finds it empty.
 */
const Credentials = [
  '.aws',
  '.claude.json',
  '.claude/.credentials.json',
  '.config/fool-demo',
  '.config/gh',
  '.docker',
  '.git-credentials',
  '.gnupg',
  '.netrc',
  '.npmrc',
  '.ssh',
  'Library/Keychains',
] as const satisfies readonly string[];

/**
 * Defines the commands that run outside the sandbox, since they write git's own configuration,
 * which it protects. They hold no token either, and the guard still judges them.
 */
const OutsideSandbox = ['git push *', 'git worktree *'];

/**
 * Returns the sandbox every command of a session runs in: it writes to the session's own folders,
 * reads no credentials, and reaches the proxy and the package registry alone.
 */
export const sandboxOf = ({
  folders,
  socket,
}: {
  folders: readonly string[];
  /**
   * The socket \`gh\` reaches the proxy on.
   */
  socket: string;
}): SandboxSettings => ({
  // cspell:ignore Unsandboxed -- the setting is Claude Code's own.
  allowUnsandboxedCommands: false,
  autoAllowBashIfSandboxed: true,
  enabled: true,
  excludedCommands: OutsideSandbox,
  failIfUnavailable: true,
  filesystem: {
    allowWrite: [...folders, join(homedir(), '.yarn')],
    denyRead: Credentials.map(path => join(homedir(), path)),
  },
  network: {
    allowedDomains: ['registry.yarnpkg.com', 'registry.npmjs.org'],
    allowLocalBinding: true,
    allowUnixSockets: [socket],
    strictAllowlist: true,
  },
});

/**
 * Defines the variables of this process a session keeps. Everything else, any token among them,
 * stays behind.
 */
const KeptVariables = ['HOME', 'LANG', 'LOGNAME', 'PATH', 'SHELL', 'TERM', 'TMPDIR', 'USER'];

export const keptEnvironment = (
  environment: Readonly<Record<string, string | undefined>>,
): Record<string, string> =>
  Object.fromEntries(
    KeptVariables.flatMap(name => {
      const value = environment[name];
      return value === undefined ? [] : [[name, value]];
    }),
  );
