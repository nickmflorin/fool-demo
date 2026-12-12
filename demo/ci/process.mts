import { spawn } from 'node:child_process';

import { z } from 'zod';

import type { ICiGitHub, IShell, OpenPullRequest, ShellOptions, ShellResult } from './types.mts';

export const processShellOf = (environment: NodeJS.ProcessEnv): IShell => ({
  run: (
    command: string,
    args: readonly string[],
    { cwd, signal }: ShellOptions,
  ): Promise<ShellResult> =>
    new Promise(resolve => {
      const child = spawn(command, [...args], {
        cwd,
        detached: true,
        env: { ...environment, FORCE_COLOR: '0' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString();
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });
      const kill = (): void => {
        if (child.pid !== undefined) {
          try {
            process.kill(-child.pid, 'SIGTERM');
          } catch {
            child.kill('SIGTERM');
          }
        }
      };
      signal?.addEventListener('abort', kill, { once: true });
      child.on('error', error => {
        signal?.removeEventListener('abort', kill);
        resolve({ code: 127, stderr: `${stderr}${error.message}`, stdout });
      });
      child.on('close', code => {
        signal?.removeEventListener('abort', kill);
        resolve({ code: code ?? 1, stderr, stdout });
      });
    }),
});

const PullRequestListSchema = z.array(
  z.object({
    author: z.object({ login: z.string() }),
    baseRefName: z.string(),
    headRefName: z.string(),
    headRefOid: z.string(),
    isCrossRepository: z.boolean(),
    isDraft: z.boolean(),
    number: z.number().int(),
  }),
);

const PullRequestFields =
  'number,author,headRefOid,headRefName,baseRefName,isCrossRepository,isDraft';

const toOpenPullRequest = (
  raw: z.infer<typeof PullRequestListSchema>[number],
): OpenPullRequest => ({
  author: raw.author.login,
  baseRef: raw.baseRefName,
  headRef: raw.headRefName,
  headSha: raw.headRefOid,
  isCrossRepository: raw.isCrossRepository,
  isDraft: raw.isDraft,
  number: raw.number,
});

export class GhCiGitHub implements ICiGitHub {
  private readonly cwd: string;
  private readonly repository: string;
  private readonly shell: IShell;

  private constructor(shell: IShell, cwd: string, repository: string) {
    this.shell = shell;
    this.cwd = cwd;
    this.repository = repository;
  }

  public static of(shell: IShell, cwd: string, repository: string): GhCiGitHub {
    return new GhCiGitHub(shell, cwd, repository);
  }

  public async listOpenPullRequests(): Promise<readonly OpenPullRequest[]> {
    const result = await this.gh([
      'pr',
      'list',
      '--repo',
      this.repository,
      '--state',
      'open',
      '--limit',
      '100',
      '--json',
      PullRequestFields,
    ]);
    return PullRequestListSchema.parse(JSON.parse(result)).map(toOpenPullRequest);
  }

  public async pullRequest(number: number): Promise<OpenPullRequest> {
    const result = await this.gh([
      'pr',
      'view',
      String(number),
      '--repo',
      this.repository,
      '--json',
      PullRequestFields,
    ]);
    const raw = PullRequestListSchema.parse([JSON.parse(result)]).at(0);
    if (raw === undefined) {
      throw new Error(`pull request #${number} was not found`);
    }
    return toOpenPullRequest(raw);
  }

  public async setStatus({
    context,
    description,
    sha,
    state,
    targetUrl,
  }: Parameters<ICiGitHub['setStatus']>[0]): Promise<void> {
    await this.gh([
      'api',
      '--method',
      'POST',
      `repos/${this.repository}/statuses/${sha}`,
      '-f',
      `state=${state}`,
      '-f',
      `context=${context}`,
      '-f',
      `description=${description}`,
      ...(targetUrl === null ? [] : ['-f', `target_url=${targetUrl}`]),
    ]);
  }

  public async viewer(): Promise<string> {
    return (await this.gh(['api', 'user', '--jq', '.login'])).trim();
  }

  private async gh(args: readonly string[]): Promise<string> {
    const result = await this.shell.run('gh', args, { cwd: this.cwd });
    if (result.code !== 0) {
      throw new Error(`gh ${args.slice(0, 2).join(' ')} failed: ${result.stderr.trim()}`);
    }
    return result.stdout;
  }
}
