import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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
    'rg "process.env" demo',
    'gh auth status',
    'git commit -m "open the list, and set an env"',
    'git push --force-with-lease=fix/one:4f2c1ab --force-if-includes -u origin fix/one',
    'rm -rf /tmp/review-11 .cache',
    'cat .env.example',
    'ps aux',
    'export FOO=1; yarn test',
    'gh repo view nickmflorin/fool-demo',
    'git push',
    'git push -u origin HEAD:refs/heads/fix/one',
    'git commit -F /tmp/message.txt',
    'git commit -m "fix(pantry): -n is not a number" -- packages/pantry/src/reorder.mts',
    'git config --get remote.origin.url',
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
    'gh auth status -t',
    'security dump-keychain -d',
    'git-credential-osxkeychain get',
    'env -0',
    'export',
    'declare',
    'compgen -e',
    '(env)',
    "bash -c 'env'",
    'ps e',
    'ps -Eww',
    'node -p process.env.GH_TOKEN',
    'node -p process.env',
    `python3 -c "import os; print(os.getenv('GH_TOKEN'))"`,
    `awk 'BEGIN { print ENVIRON["GH_TOKEN"] }'`,
    'cat .env',
    'cat ~/.npmrc',
    'cat ~/.docker/config.json',
    'cat ~/.claude/.credentials.json',
    'gh repo view other/repo',
    'gh repo clone other/repo',
    'gh issue list -Rother/repo',
    'GH_REPO=other/repo gh issue list',
    'gh api -X DELETE repos/nickmflorin/fool-demo',
    'gh api repos/nickmflorin/fool-demo/pulls/comments/7 --method DELETE',
    'git push --force',
    'git push -f origin fix/one',
    'git push --force-with-lease origin fix/one',
    'git push origin +fix/one',
    'rm -rf ../../x',
    'rm -rf ~/x',
    'rm -rf "$HOME/x"',
    'git push --receive-pack="sh run.sh" . HEAD:x',
    'git push . HEAD:x',
    'git push https://github.com/other/place HEAD',
    'git push origin --delete fix/one',
    'git push origin :fix/one',
    'git push --no-verify origin fix/one',
    'git -c core.hooksPath=/tmp/h push origin fix/one',
    'git config core.hooksPath /tmp/h',
    'GIT_SSH_COMMAND="sh run.sh" git push origin fix/one',
    'git commit -F ../../secret',
    'git commit --no-verify -m x',
    'CHECKS=off git commit -m x',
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

  it('keeps searches inside them too, and every command in the sandbox', () => {
    const glob = (pattern: string): boolean => judgeCall('Glob', { pattern }, place).allowed;
    expect(
      ['**/*.mts', 'demo/{a,b}/*.ts', '../**/.env', '/etc/*', '~/.config/**'].map(glob),
    ).toStrictEqual([true, true, false, false, false]);
    expect(judgeCall('Grep', { glob: '../../**', pattern: 'TOKEN' }, place).allowed).toBe(false);
    expect(
      judgeCall('Bash', { command: 'ls', dangerouslyDisableSandbox: true }, place).allowed,
    ).toBe(false);
  });

  it('follows a link out of its folders, and refuses what it leads to', () => {
    const root = mkdtempSync(join(tmpdir(), 'guard-'));
    mkdirSync(join(root, 'checkout'));
    mkdirSync(join(root, 'secrets'));
    writeFileSync(join(root, 'secrets', 'token'), 'x');
    symlinkSync(join(root, 'secrets'), join(root, 'checkout', 'c'));

    const read = (path: string): boolean =>
      judgeCall('Read', { file_path: path }, { ...place, folders: [join(root, 'checkout')] })
        .allowed;

    expect(['c/token', 'c', 'c/new/file'].map(read)).toStrictEqual([false, false, false]);
    expect(read('packages/new.mts')).toBe(true);
    rmSync(root, { recursive: true });
  });

  it.each([
    '.husky/pre-push',
    '.git/hooks/pre-push',
    '.claude/settings.json',
    '.claude/worktrees/one/.husky/pre-push',
    '.claude/worktrees/one/tooling/agents/src/hook.mts',
    'tooling/lib/src/claude-hooks.mts',
    'eslint.config.mjs',
    'checks.config.local.mts',
  ])('lets a session change nothing in %s, which runs outside its sandbox', path => {
    expect(judgeCall('Write', { content: '', file_path: path }, place).allowed).toBe(false);
    expect(judgeCall('Read', { file_path: path }, place).allowed).toBe(true);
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
