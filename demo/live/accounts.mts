import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { z } from 'zod';

import { Presenter, Teammate } from '../fake-github/paths.mts';

const run = promisify(execFile);

/**
 * Defines one of the demo's two developers with the GitHub account they work as. The token stays in
 * the process that starts the sessions.
 */
export interface LiveAccount {
  login: string;
  name: string;
  token: string;
}

export class LiveStartError extends Error {
  public override readonly name = 'LiveStartError';
}

const TeammateTokenFile = join(homedir(), '.config', 'fool-demo', 'peer-token');

const AccountSchema = z.object({ id: z.number(), login: z.string() });

/**
 * Reads the two accounts' tokens once: the presenter's from this machine's `gh`, and the
 * Teammate's from its file. Neither is printed, logged or put in an error.
 */
export const readAccounts = async (): Promise<[LiveAccount, LiveAccount]> => {
  let presenter: string;
  try {
    presenter = (await run('gh', ['auth', 'token'])).stdout.trim();
  } catch {
    throw new LiveStartError('GitHub is not signed in on this machine. Run: gh auth login');
  }
  let teammate: string;
  try {
    teammate = readFileSync(TeammateTokenFile, 'utf8').trim();
  } catch {
    throw new LiveStartError(
      "The Teammate's token file is missing: ~/.config/fool-demo/peer-token",
    );
  }
  return [
    { login: Presenter, name: 'Nick', token: presenter },
    { login: Teammate, name: 'Teammate', token: teammate },
  ];
};

/**
 * Returns the identity an account's commits carry, its address one GitHub keeps private. Throws
 * where the token is another account's, so nobody's work lands under the wrong name.
 */
export const commitIdentityOf = async ({ login, name, token }: LiveAccount, api: string) => {
  const answer = await fetch(`${api}/user`, {
    headers: { authorization: `token ${token}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (!answer.ok) {
    throw new LiveStartError(`GitHub does not accept the token of ${name}.`);
  }
  const account = AccountSchema.parse(await answer.json());
  if (account.login.toLowerCase() !== login.toLowerCase()) {
    throw new LiveStartError(`The token of ${name} belongs to ${account.login}, not ${login}.`);
  }
  const address = `${String(account.id)}+${account.login}@users.noreply.github.com`;
  return {
    GIT_AUTHOR_EMAIL: address,
    GIT_AUTHOR_NAME: account.login,
    GIT_COMMITTER_EMAIL: address,
    GIT_COMMITTER_NAME: account.login,
  };
};
