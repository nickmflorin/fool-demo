import type { FakeEnvironment } from '../environment.mts';

import { FakeStore } from '../store/store.mts';

export const GitHubUsage = `Usage: yarn workspace @larder/demo github fake <command> [--json]

Commands:
  up [--no-install] [--source <ref>]   create the bare remote, the sandbox clone and the store
  reset                                return the store and the remote to the seed base
  down                                 remove the remote, the sandbox and the store
  state                                print the store (issues, pull requests, reviews, statuses, events)

The files live in $FAKE_GITHUB_ROOT, by default ~/.local/share/fool-demo/fake-github.`;

export interface GitHubCommandEnvironment {
  /**
   * The checkout whose refs seed the remote: the main checkout.
   */
  readonly checkoutRoot: string;
  readonly environment: FakeEnvironment;
  readonly writeError: (text: string) => void;
  readonly writeOutput: (text: string) => void;
}

const valueOf = (argv: readonly string[], flag: string): string | undefined => {
  const index = argv.indexOf(flag);
  return index === -1 ? undefined : argv[index + 1];
};

/**
 * Runs one `github fake` command and returns its exit status: 0 on success, 1 on a failure and 2
 * on invalid arguments.
 */
export const main = (argv: readonly string[], { checkoutRoot, environment, writeError, writeOutput }: GitHubCommandEnvironment): 0 | 1 | 2 => {
  const json = argv.includes('--json');
  // --profile and --github are accepted so every demo command takes them; the fake's own lifecycle
  // does not depend on either.
  const positionals = argv.filter((arg, index) => !arg.startsWith('--') && !['--profile', '--github', '--source'].includes(argv[index - 1] ?? ''));
  const [scope, command] = positionals;
  if (scope !== 'fake' || command === undefined) {
    writeError(GitHubUsage);
    return 2;
  }
  const log = (line: string): void => {
    if (json) writeOutput(JSON.stringify({ detail: line, kind: 'step' }));
    else writeOutput(line);
  };
  try {
    switch (command) {
      case 'up': {
        environment.up({ checkout: checkoutRoot, install: !argv.includes('--no-install'), log, source: valueOf(argv, '--source') ?? 'origin/main' });
        const { paths } = environment;
        const start = `cd ${paths.sandbox} && claude`;
        if (json) {
          writeOutput(JSON.stringify({ kind: 'done', root: paths.root, sandbox: paths.sandbox, start, summary: 'The fake GitHub is up.' }));
        } else {
          writeOutput('');
          writeOutput(`The fake GitHub is up. Sandbox: ${paths.sandbox}`);
          writeOutput('Start a Claude Code session in it with fake mode on (its .claude/settings.local.json puts the gh');
          writeOutput('stand-in first on PATH, clears every GitHub token and turns the GitHub MCP server off):');
          writeOutput(`  ${start}`);
          writeOutput('Seed it from this checkout with:');
          writeOutput('  yarn workspace @larder/demo scenario seed --github fake');
        }
        return 0;
      }
      case 'reset':
        environment.reset(log);
        if (json) writeOutput(JSON.stringify({ kind: 'done', summary: 'The fake GitHub is back at the seed base.' }));
        return 0;
      case 'down':
        environment.down(log);
        if (json) writeOutput(JSON.stringify({ kind: 'done', summary: 'The fake GitHub is removed.' }));
        return 0;
      case 'state': {
        if (!environment.isUp) throw new Error('The fake GitHub is not up. Run "github fake up" first.');
        const state = FakeStore.at(environment.paths.state).read();
        const summary = environment.summary();
        if (json) {
          writeOutput(JSON.stringify({ kind: 'fake-github.state', state, summary }));
        } else {
          writeOutput(`root: ${summary.root}`);
          writeOutput(`main: ${summary.branches.find(branch => branch.name === 'main')?.sha.slice(0, 7) ?? '-'}, seed-base: ${summary.seedBase?.slice(0, 7) ?? '-'}`);
          writeOutput(`branches: ${summary.branches.map(branch => branch.name).join(', ')}`);
          writeOutput(`issues: ${summary.issues.open} open, ${summary.issues.closed} closed`);
          writeOutput(`pull requests: ${summary.pullRequests.open} open, ${summary.pullRequests.merged} merged, ${summary.pullRequests.closed} closed`);
          for (const issue of state.issues) {
            const pull = issue.pull === undefined ? '' : ` [${issue.pull.head} -> ${issue.pull.base}${issue.pull.draft ? ', draft' : ''}${issue.pull.merged ? ', merged' : ''}]`;
            writeOutput(`  #${issue.number} ${issue.state} ${issue.author}: ${issue.title}${pull}`);
          }
          writeOutput(`events: ${state.events.length}`);
        }
        return 0;
      }
      default:
        writeError(GitHubUsage);
        return 2;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (json) writeOutput(JSON.stringify({ error: message, kind: 'failed' }));
    else writeError(message);
    return 1;
  }
};
