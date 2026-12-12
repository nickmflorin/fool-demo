import type { Process } from '../scheduler.mts';
import type { PrState, Sim } from '../state.mts';
import type { DeveloperId } from '../types.mts';

import { wait } from '../scheduler.mts';

import { push } from './common.mts';
import { replyAll } from './follow.mts';
import { post } from './review.mts';

/**
 * Runs one step of a developer working by hand: every step lands on their one session, with no
 * agents.
 */
function* step(
  sim: Sim,
  developer: DeveloperId,
  kind: 'note' | 'push' | 'rebase' | 'review',
  text: string,
  beats = 1,
): Process {
  const { root } = sim.developer(developer);
  sim.nodeStep(root, kind, text, 'running');
  yield wait(sim.rng.around(sim.pace.handStep * beats));
  sim.nodeStep(root, kind, text, 'done');
}

export function* handReview(sim: Sim, developer: DeveloperId, pr: PrState): Process {
  pr.reviewing.add(developer);
  sim.prStage(
    pr,
    'review',
    'active',
    `${sim.nameOf(developer)} reads #${String(pr.number)}`,
    'teammate',
  );
  yield* step(sim, developer, 'review', `reads the diff of #${String(pr.number)} ${pr.short}`, 1.6);
  const again = pr.reviewedHeads.has(developer);
  const nit = !again && sim.rng.chance(0.3) && pr.files.at(0) !== undefined;
  post(
    sim,
    developer,
    pr,
    {
      comments: nit
        ? [
            {
              body: 'Small one: this name could say what it holds. Fine to merge either way.',
              file: pr.files[0] ?? 'src/index.mts',
              line: sim.rng.int(5, 40),
              reply: null,
              severity: 'low',
              title: 'name could say what it holds',
            },
          ]
        : [],
      summary: again ? 'Thanks, all answered. Approving.' : 'Looks good to me.',
      verdict: 'APPROVE',
    },
    'teammate',
  );
  sim.nodeStep(sim.developer(developer).root, 'review', `approved #${String(pr.number)}`);
  pr.reviewing.delete(developer);
}

export function* handAddress(sim: Sim, developer: DeveloperId, pr: PrState): Process {
  yield* sim.lock(pr);
  yield* sim.hold(pr);
  const threads = pr.threads.filter(thread => !thread.resolved);
  sim.prStage(pr, 'address', 'active', `${sim.nameOf(developer)} answers the review`, 'teammate');
  yield* step(
    sim,
    developer,
    'note',
    `reads the ${String(threads.length)} comments on #${String(pr.number)}`,
  );
  const fixes = threads.filter(thread => thread.reply?.outcome !== 'declined');
  let sha: null | string = null;
  if (fixes.length > 0) {
    yield* step(
      sim,
      developer,
      'note',
      `fixes #${String(pr.number)} by hand`,
      Math.min(3, fixes.length),
    );
    const { root } = sim.developer(developer);
    sha = yield* push(sim, root, pr, 'addresses the review', { session: developer });
  }
  replyAll(sim, pr, developer, threads, sha);
  sim.nodeStep(
    sim.developer(developer).root,
    'note',
    `replied on ${String(threads.length)} threads of #${String(pr.number)}`,
  );
  sim.prStage(pr, 'address', 'done', `${sim.nameOf(developer)} answered the review`, 'teammate');
  pr.busy = false;
  sim.emitPr(pr);
}

export function* handFixCi(sim: Sim, developer: DeveloperId, pr: PrState): Process {
  yield* sim.lock(pr);
  yield* step(sim, developer, 'note', `reads the failing CI log on #${String(pr.number)}`);
  sim.clearPlanted(pr);
  yield* step(sim, developer, 'note', 'fixes the failing test by hand', 2);
  yield* push(sim, sim.developer(developer).root, pr, 'fixes CI', { session: developer });
  sim.release(pr);
}

export function* handRebase(sim: Sim, developer: DeveloperId, pr: PrState): Process {
  yield* sim.lock(pr);
  const onto = sim.baseOf(pr);
  yield* step(
    sim,
    developer,
    'rebase',
    `rebases #${String(pr.number)} onto ${onto} by hand`,
    pr.conflictFiles.length > 0 ? 2 : 1,
  );
  sim.clearConflict(pr);
  yield* push(sim, sim.developer(developer).root, pr, `rebased onto ${onto}`, {
    force: true,
    session: developer,
  });
  sim.release(pr);
}
