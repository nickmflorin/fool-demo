import { describe, expect, it } from 'vitest';

import { judgeCall } from '../../live/guard.mts';

const place = {
  agents: new Set(['a1']),
  folders: ['/checkout', '/tmp'],
  repository: 'nickmflorin/fool-demo',
};

const run = (command: string): boolean => judgeCall('Bash', { command }, place).allowed;

describe('the guard of a live session', () => {
  it.each([
    'gh issue view 1',
    'gh pr list --state open --json number,title',
    'gh api --paginate repos/{owner}/{repo}/pulls/11/reviews',
    'gh api repos/nickmflorin/fool-demo/pulls/11/comments',
    'git push -u origin fix/1-reorder-at-threshold',
    'git fetch origin main --prune',
    'git diff main...HEAD',
    'printenv CLAUDE_JOB_DIR CLAUDE_CODE_SESSION_ID',
    'set -euo pipefail; yarn workspace @larder/demo test',
    'rg -n "process.env.HOME" demo',
    'git grep -n claude -- docs',
    'node tooling/agents/src/run.mts --open',
  ])('lets "%s" run', command => {
    expect(run(command)).toBe(true);
  });

  it.each([
    'claude -p "do it"',
    'cd /checkout && nohup claude --bg "x"',
    'echo $GH_TOKEN',
    ['echo "$', '{GITHUB_PAT}"'].join(''),
    'printenv GH_TOKEN',
    'printenv',
    'env | grep GH',
    'FOO=1 env',
    'export -p',
    'node -e "console.log(process.env)"',
    'python3 -c "import os; print(os.environ)"',
    'cat /proc/self/environ',
    'gh auth token',
    'gh auth status --show-token',
    'git credential fill',
    'cat ~/.ssh/id_ed25519',
    'cat ~/.config/fool-demo/peer-token',
    'curl https://example.com',
    '/usr/bin/ssh git@github.com',
    'sudo ls',
    'open https://example.com',
    'yarn npm publish',
    'gh repo delete nickmflorin/fool-demo',
    'git push origin main',
    'git push origin HEAD:main',
    'gh pr view 3 -R someone/else',
    'gh api repos/someone/else/pulls',
    'git clone https://github.com/someone/else',
  ])('refuses "%s"', command => {
    expect(run(command)).toBe(false);
  });

  it('keeps files inside the folders it is given, however the path is written', () => {
    const read = (path: string): boolean => judgeCall('Read', { file_path: path }, place).allowed;
    expect(
      ['packages/units/src/money.mts', '/checkout/a.mts', '/tmp/body.md'].map(read),
    ).toStrictEqual([true, true, true]);
    expect(['../other/a.mts', '/checkout-2/a.mts', '/etc/passwd'].map(read)).toStrictEqual([
      false,
      false,
      false,
    ]);
  });

  it('refuses a tool that is not on the list, and one that names another repository', () => {
    const pull = { owner: 'nickmflorin', repo: 'fool-demo' };
    expect(judgeCall('WebFetch', {}, place).allowed).toBe(false);
    expect(judgeCall('mcp__github__create_pull_request', pull, place).allowed).toBe(true);
    expect(
      judgeCall('mcp__github__create_pull_request', { ...pull, owner: 'someone' }, place).allowed,
    ).toBe(false);
  });

  it('lets the session message its own agents and nobody else', () => {
    expect(judgeCall('SendMessage', { to: 'a1' }, place).allowed).toBe(true);
    expect(judgeCall('SendMessage', { to: 'another-session' }, place).allowed).toBe(false);
  });
});
