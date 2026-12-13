import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Launch } from './session.mts';
import type { LiveWorld } from './world.mts';
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';

import { HttpGitHub } from '../fake-github/http/server.mts';
import { fakePathsOf, fakeTokenOf, Presenter, Teammate } from '../fake-github/paths.mts';
import { BareRemote } from '../fake-github/store/remote.mts';
import { FakeGitHub } from '../fake-github/store/service.mts';
import { emptyState, FakeStore } from '../fake-github/store/store.mts';
import { Issues } from '../scenario/content.mts';

import { openLiveRun } from './world.mts';

/**
 * Defines the parts of a real run that are kept to be played back, a file for each developer: the
 * presenter's from the plan to the review of the pull request, and the Teammate's from a plan on a
 * draft pull request to its first change.
 */
const Recordings = fileURLToPath(new URL('./recordings/', import.meta.url));

const isResult = (message: SDKMessage): boolean => message.type === 'result';

/**
 * Returns a launcher that plays each developer's recorded session in place of starting one: each
 * thing the developer says lets it go on to the end of its next turn.
 */
export const playing =
  (recordings: string, secondsBetween = 0.3): Launch =>
  ({ options, prompt }) => {
    // A checkout of the stand-in has its developer's name, and so has the recording.
    const messages = readFileSync(join(recordings, `${basename(options?.cwd ?? '')}.jsonl`), 'utf8')
      // The recording names its checkout by a path of its own.
      .replaceAll('/checkout/', `${options?.cwd ?? ''}/`)
      .trim()
      .split('\n')
      .map(line => JSON.parse(line) as SDKMessage);

    const play = async function* (): AsyncGenerator<SDKMessage> {
      if (typeof prompt === 'string') {
        return;
      }
      const said = prompt[Symbol.asyncIterator]();
      while ((await said.next()).done !== true) {
        let message = messages.shift();
        while (message !== undefined) {
          await new Promise(resolve => setTimeout(resolve, secondsBetween * 1000));
          yield message;
          message = isResult(message) ? undefined : messages.shift();
        }
      }
    };
    return play() as ReturnType<Launch>;
  };

/**
 * Opens a live run that starts no session and reaches no network: each developer plays
 * a recorded one, over a board with the demo's issues.
 */
export const openStandIn = async (secondsBetween?: number): Promise<LiveWorld> => {
  const root = await mkdtemp(join(tmpdir(), 'fool-demo-stand-in-'));
  const paths = fakePathsOf(root);
  FakeStore.at(paths.state).write(emptyState());
  const board = FakeGitHub.of(FakeStore.at(paths.state), BareRemote.at(paths.remote));
  for (const { author, body, labels, title } of Issues) {
    board.createIssue({ peer: Teammate, presenter: Presenter }[author], { body, labels, title });
  }
  const github = await HttpGitHub.start(root, dirname(process.execPath));
  return openLiveRun({
    accounts: [
      { login: Presenter, name: 'Nick', token: fakeTokenOf(Presenter) },
      { login: Teammate, name: 'Teammate', token: fakeTokenOf(Teammate) },
    ],
    environment: {},
    launch: playing(Recordings, secondsBetween),
    level: { effort: 'low', minutes: 60, model: 'sonnet' },
    onStop: async () => {
      await github.close();
      await rm(root, { force: true, recursive: true });
    },
    prepare: ({ directory }) => ({
      path: join(root, basename(directory)),
      ready: Promise.resolve(),
    }),
    reality: { agents: 'recorded', ci: 'simulated', github: 'simulated', profile: 'fake' },
    repository: 'nickmflorin/fool-demo',
    upstream: { api: github.address, git: github.address },
  });
};
