import type { Planted } from '../scenario.mts';
import type { Process } from '../scheduler.mts';
import type { Origin, PrState, Sim, Thread } from '../state.mts';
import type { DeveloperId } from '../types.mts';

import { CommentExcerpts, DefectExcerpts } from '../excerpts.mts';
import { until, wait } from '../scheduler.mts';

import { startCi } from './ci.mts';
import {
  agent,
  baseName,
  commit,
  counted,
  labelOf,
  progress,
  push,
  readRules,
  say,
  spelled,
  stopChecks,
  writeFile,
} from './common.mts';

const skillNode = (
  sim: Sim,
  developer: DeveloperId,
  name: string,
  label: string,
  origin: Origin,
): string => {
  const id = sim.startNode({
    developer,
    kind: 'skill',
    label,
    name,
    parent: origin.under ?? sim.developer(developer).root,
  });
  sim.nodeState(id, 'running');
  return id;
};

/**
 * Returns a sentence as the rest of another one: its first letter lowered, unless it opens with a
 * name from the code.
 */
const lowered = (sentence: string): string =>
  /^[A-Z][a-z]*(?:['’]\w+)?(?:[\s,]|$)/.test(sentence)
    ? sentence.charAt(0).toLowerCase() + sentence.slice(1)
    : sentence;

const replyOf = (thread: Thread, sha: string): { body: string; outcome: 'declined' | 'fixed' } => {
  if (thread.reply !== null) {
    switch (thread.reply.outcome) {
      case 'declined':
        return thread.reply;
      case 'fixed':
        return thread.reply.body.includes(sha)
          ? thread.reply
          : { body: thread.reply.body, outcome: 'fixed' };
    }
  }
  return {
    body: `Fixed in ${sha}: ${lowered(thread.body.split('. ')[0]?.replace(/\.$/, '') ?? 'done')}, as suggested.`,
    outcome: 'fixed',
  };
};

const ReplyLabels = {
  declined: 'Declined',
  fixed: 'Fixed',
} as const satisfies Record<NonNullable<Thread['reply']>['outcome'], string>;

const shaOfReply = (outcome: NonNullable<Thread['reply']>['outcome'], sha: null | string) => {
  switch (outcome) {
    case 'declined':
      return null;
    case 'fixed':
      return sha;
  }
};

const unlock = (pr: PrState): void => {
  pr.busy = false;
};

/**
 * Sends the replies on every open thread once the push carrying their fixes has landed.
 */
export const replyAll = (
  sim: Sim,
  pr: PrState,
  by: DeveloperId,
  threads: readonly Thread[],
  sha: null | string,
): void => {
  for (const thread of threads) {
    const reply = replyOf(thread, sha ?? '');
    thread.resolved = true;
    sim.emit('github', {
      by,
      commentId: thread.id,
      kind: 'thread.replied',
      outcome: reply.outcome,
      pullRequest: pr.number,
      reply: reply.body,
      sha: shaOfReply(reply.outcome, sha),
      text: `${ReplyLabels[reply.outcome]}: ${baseName(thread.file)}:${String(thread.line)}`,
    });
  }
};

/**
 * Defines how a sentence says every one of a count.
 */
const AllOf: Readonly<Partial<Record<number, string>>> = { 1: 'it', 2: 'both' };

/**
 * Says how the comments on a pull request will be answered.
 */
const answeringText = (pr: PrState, threads: readonly Thread[]): string => {
  const explained = threads.filter(thread => thread.reply?.outcome === 'declined').length;
  const fixed = threads.length - explained;
  const left =
    `#${String(pr.number)} has ${spelled(threads.length)} ` +
    `${threads.length === 1 ? 'comment' : 'comments'} to answer`;
  if (explained === 0) {
    return `${left}: fixing ${AllOf[threads.length] ?? 'them all'}.`;
  }
  return fixed === 0
    ? `${left}: explaining why it stays as it is.`
    : `${left}: fixing ${spelled(fixed)} and explaining ${spelled(explained)}.`;
};

/**
 * Answers the review feedback on a pull request: fixes what it agrees with, declines the rest
 * with a reason, pushes once, then replies on every thread.
 */
export function* addressFeedback(
  sim: Sim,
  developer: DeveloperId,
  pr: PrState,
  origin: Origin,
): Process {
  const node = skillNode(
    sim,
    developer,
    'pr-addressing',
    `#${String(pr.number)} ${pr.short}`,
    origin,
  );
  yield* sim.lock(pr);
  yield* sim.hold(pr);
  const threads = pr.threads.filter(thread => !thread.resolved);
  sim.prStage(pr, 'address', 'active', `Answering ${String(threads.length)} comments`);
  sim.tell(developer, answeringText(pr, threads));
  let sha: null | string = null;
  yield* agent(
    sim,
    {
      description: `Address the feedback on #${String(pr.number)}`,
      developer,
      issue: pr.issue,
      label: labelOf(
        `#${String(pr.number)}`,
        threads.map(({ file }) => file),
      ),
      model: 'sonnet',
      parent: node,
      pr: pr.number,
      skill: 'pr-addressing',
      station: 'fix',
      type: 'code-fixer',
    },
    function* body(id) {
      const fixes = threads.filter(thread => thread.reply?.outcome !== 'declined');
      say(
        sim,
        id,
        `${String(threads.length)} comments: ${String(fixes.length)} to fix, ${String(
          threads.length - fixes.length,
        )} to decline`,
      );
      const steps = fixes.length + 3;
      progress(sim, id, 'reading the comments', 1, steps);
      sim.nodeStep(id, 'note', `reading ${counted(threads.length, 'comment')}`);
      for (const [index, thread] of fixes.entries()) {
        progress(sim, id, `fixing ${baseName(thread.file)}`, index + 2, steps);
        sim.nodeStep(id, 'note', `writing the fix in ${baseName(thread.file)}`);
        if (index === 0) {
          yield* readRules(sim, id, thread.file.includes('/tests/') ? 'Testing' : 'TypeScript', 1);
        }
        say(sim, id, `Fixing ${baseName(thread.file)}:${String(thread.line)}`);
        yield* writeFile(sim, id, pr.number, thread.file, {
          change: CommentExcerpts[thread.title],
          gate: null,
          tool: 'Edit',
        });
      }
      if (fixes.length === 0) {
        yield wait(sim.pace.read);
      } else {
        progress(sim, id, 'running the checks', steps - 1, steps);
        yield* stopChecks(
          sim,
          id,
          pr.number,
          fixes.map(thread => thread.file),
          sim.rng.int(0, 1),
        );
        yield* commit(
          sim,
          id,
          pr.number,
          fixes.map(thread => thread.file),
          false,
        );
        sha = yield* push(sim, id, pr, `answers ${String(fixes.length)} comments`);
      }
      progress(sim, id, 'comments settled', steps, steps);
      return `${String(fixes.length)} fixed · ${String(threads.length - fixes.length)} declined`;
    },
  );
  replyAll(sim, pr, developer, threads, sha);
  sim.nodeStep(node, 'note', `replied on ${String(threads.length)} threads`);
  sim.prStage(pr, 'address', 'done', `Answered ${String(threads.length)} comments`);
  unlock(pr);
  sim.emitPr(pr);
  sim.endNode(node, 'done', `${counted(threads.length, 'comment')} answered`);
}

/**
 * Returns the files a pull request's review fixes changed. A pull request stacked on it still
 * carries their old versions, so its rebase onto main after the squash-merge conflicts there.
 */
const fixedFilesOf = (pr: PrState): string[] => [
  ...new Set(
    pr.threads.flatMap(thread => {
      switch (thread.reply?.outcome) {
        case 'declined':
        case undefined:
          return [];
        case 'fixed':
          return [thread.file];
      }
    }),
  ),
];

/**
 * Fixes a failing CI run: reads the failed job, repairs it, pushes, and watches the new run.
 */
export function* fixCi(sim: Sim, developer: DeveloperId, pr: PrState, origin: Origin): Process {
  const node = skillNode(
    sim,
    developer,
    'pr-fixing-ci',
    `#${String(pr.number)} ${pr.short}`,
    origin,
  );
  yield* sim.lock(pr);
  sim.nodeStep(node, 'ci', 'reads the failing job: checks › Tests', 'failed');
  sim.tell(developer, `Finding out why the tests fail on #${String(pr.number)}.`);
  sim.prStage(pr, 'ci', 'active', 'Fixing the failing check');
  yield* agent(
    sim,
    {
      description: `Fix CI on #${String(pr.number)}`,
      developer,
      issue: pr.issue,
      label: labelOf(
        `#${String(pr.number)}`,
        pr.planted.slice(0, 1).map(({ file }) => file),
      ),
      model: 'sonnet',
      parent: node,
      pr: pr.number,
      skill: 'pr-fixing-ci',
      station: 'fix',
      type: 'code-fixer',
    },
    function* body(id) {
      const planted = pr.planted.at(0);
      say(sim, id, planted?.cause ?? 'Reading the failing job');
      progress(sim, id, 'reading the failing job', 1, 4);
      sim.nodeStep(id, 'note', 'reading the failing job');
      yield wait(sim.rng.around(sim.pace.read));
      yield* readRules(sim, id, 'Testing', 1);
      const file = planted?.file ?? pr.files.at(0) ?? 'src/index.mts';
      progress(sim, id, `fixing ${baseName(file)}`, 2, 4);
      sim.nodeStep(id, 'note', `writing the fix in ${baseName(file)}`);
      yield* writeFile(sim, id, pr.number, file, {
        change: DefectExcerpts[planted?.defect ?? ''],
        gate: null,
        tool: 'Edit',
      });
      if (planted !== undefined) {
        sim.emit('hook', {
          agentId: id,
          by: 'agent',
          defect: planted.defect,
          id: `ci-${String(pr.number)}-${planted.defect}`,
          injected: true,
          kind: 'finding.fixed',
          stage: 'ci',
        });
      }
      sim.emit('hook', {
        agentId: id,
        kind: 'fix.applied',
        pullRequest: pr.number,
        what: planted?.fix ?? 'Fixed the failing check',
      });
      pr.planted = [];
      progress(sim, id, 'committing and pushing', 3, 4);
      yield* commit(sim, id, pr.number, [file], false);
      yield* push(sim, id, pr, 'fixes the failing test');
      progress(sim, id, 'fix pushed', 4, 4);
      sim.tell(developer, 'Found it and fixed it. The tests are running again.');
      return 'CI fix pushed';
    },
  );
  unlock(pr);
  const watch = sim.startNode({
    developer,
    kind: 'skill',
    label: `#${String(pr.number)}`,
    name: 'pr-watching-ci',
    parent: node,
  });
  sim.nodeState(watch, 'running');
  yield until(() => pr.ci === null || pr.ci.done);
  const passed = pr.checks === 'passing';
  sim.nodeStep(
    watch,
    'ci',
    passed ? 'the new run passed' : 'the new run failed',
    passed ? 'done' : 'failed',
  );
  sim.endNode(watch, passed ? 'done' : 'failed', passed ? 'green' : 'still red');
  sim.endNode(node, 'done', passed ? 'CI green' : 'CI still failing');
}

/**
 * Rebases a pull request onto its base: resolving a conflict with an agent where the files
 * overlap, and moving a stacked pull request onto `main` once the one below it merged.
 */
export function* rebase(
  sim: Sim,
  developer: DeveloperId,
  pr: PrState,
  origin: Origin,
  parent?: string,
): Process {
  const node =
    parent ?? skillNode(sim, developer, 'pr-rebasing', `#${String(pr.number)} ${pr.short}`, origin);
  yield* sim.lock(pr);
  const onto = sim.baseOf(pr);
  sim.prStage(pr, 'rebase', 'active', `Rebasing onto ${onto}`);
  const overlap = pr.conflictFiles.length > 0;
  if (overlap) {
    yield* agent(
      sim,
      {
        description: `Resolve the conflict on #${String(pr.number)}`,
        developer,
        issue: pr.issue,
        label: labelOf(`#${String(pr.number)}`, pr.conflictFiles),
        model: 'sonnet',
        parent: node,
        pr: pr.number,
        skill: 'pr-rebasing',
        station: 'rebase',
        type: 'conflict-resolver',
      },
      function* body(id) {
        const steps = pr.conflictFiles.length + 1;
        for (const [index, file] of pr.conflictFiles.entries()) {
          progress(sim, id, `resolving ${baseName(file)}`, index + 1, steps);
          say(sim, id, `Both sides changed ${baseName(file)}: keeping both`);
          yield* writeFile(sim, id, pr.number, file, {
            change: ['-<<<<<<< HEAD', `->>>>>>> ${pr.branch}`],
            gate: null,
            pace: 'fix',
            tool: 'Edit',
          });
        }
        sim.guards.stopping(id);
        sim.guards.stopHeld(id, 0);
        sim.guards.stopped(id);
        progress(sim, id, 'conflict resolved', steps, steps);
        return `${counted(pr.conflictFiles.length, 'file')} resolved`;
      },
    );
  } else {
    yield wait(sim.rng.around(sim.pace.gitOp));
  }
  sim.nodeStep(
    node,
    'rebase',
    overlap
      ? `rebased #${String(pr.number)} onto ${onto}, resolved ${pr.conflictFiles
          .map(baseName)
          .join(', ')}`
      : `rebased #${String(pr.number)} onto ${onto}, no conflicts`,
  );
  const dropped = rebaseDefectOf(sim, pr);

  if (dropped !== undefined && sim.once(`rebase-defect-${String(pr.number)}`)) {
    pr.planted = [...pr.planted, dropped];
  }
  pr.conflict = false;
  pr.conflictFiles = [];
  yield* push(sim, node, pr, `rebased onto ${onto}`, { force: true });
  sim.prStage(pr, 'rebase', 'done', `Rebased onto ${onto}`);
  unlock(pr);
  if (parent === undefined) {
    sim.endNode(node, 'done', `rebased onto ${onto}`);
  }
}

/**
 * Returns the defect a rebase brings into the pull request, where it resolves a conflict in the
 * file the issue's work names for one.
 */
const rebaseDefectOf = (sim: Sim, pr: PrState): Planted | undefined => {
  const defect = (pr.issue === null ? undefined : sim.issues.get(pr.issue))?.work?.rebaseDefect;
  return defect !== undefined && pr.conflictFiles.includes(defect.file) ? defect : undefined;
};

/**
 * Rebases every one of the developer's pull requests that needs it, bottom of the stack first.
 */
export function* restack(sim: Sim, developer: DeveloperId, origin: Origin): Process {
  const node = skillNode(sim, developer, 'pr-rebasing', 'the whole stack', origin);
  const order = [...sim.prs.values()]
    .filter(pr => pr.author === developer && pr.conflict)
    .filter(pr => pr.state === 'open')
    .sort((left, right) => sim.stackDepthOf(left) - sim.stackDepthOf(right));
  for (const pr of order) {
    yield* rebase(sim, developer, pr, origin, node);
  }
  sim.endNode(node, 'done', `${String(order.length)} rebased`);
}

/**
 * Marks a draft ready for review, which starts its first CI run.
 */
export function* markReady(sim: Sim, developer: DeveloperId, pr: PrState): Process {
  yield* sim.lock(pr);
  yield wait(sim.rng.around(sim.pace.gitOp));
  sim.publish(pr);
  const text = `marked #${String(pr.number)} ready for review`;
  sim.nodeStep(sim.developer(developer).root, 'note', text);
  sim.tell(developer, `I ${text}.`);
  if (sim.baseOf(pr) === 'main') {
    startCi(sim, pr);
  }
  unlock(pr);
  sim.emitPr(pr);
}

/**
 * Merges a pull request through the merge gate, and marks what the merge leaves behind: open
 * pull requests that now conflict, and those stacked on it.
 */
export function* merge(sim: Sim, developer: DeveloperId, pr: PrState, origin: Origin): Process {
  const hand = sim.developer(developer).developer.works === 'hand';
  const node = hand
    ? sim.developer(developer).root
    : skillNode(sim, developer, 'pr-merging', `#${String(pr.number)} ${pr.short}`, origin);
  yield* sim.lock(pr);
  const refusal = sim.gateOf(pr);
  if (refusal !== null) {
    sim.nodeStep(node, 'merge', `merge gate refused: ${refusal}`, 'failed');
    unlock(pr);
    if (!hand) {
      sim.endNode(node, 'failed', refusal);
    }
    return;
  }
  sim.nodeStep(
    node,
    'merge',
    `merge gate clear on #${String(pr.number)}: CI green · approved · no open threads · ` +
      'no conflict',
    'running',
  );
  yield wait(sim.rng.around(hand ? sim.pace.handStep : sim.pace.gitOp));
  landPr(sim, developer, pr);
  sim.nodeStep(node, 'merge', `squash-merged #${String(pr.number)} into main`);
  unlock(pr);
  if (!hand) {
    sim.endNode(node, 'done', `#${String(pr.number)} merged`);
  }
}

const landPr = (sim: Sim, developer: DeveloperId, pr: PrState): void => {
  pr.state = 'merged';
  sim.prStage(pr, 'land', 'done', `Merged #${String(pr.number)}`, sim.actorOf(developer));
  sim.emitPr(pr);
  const issue = pr.issue === null ? undefined : sim.issues.get(pr.issue);
  if (issue !== undefined) {
    issue.state = 'closed';
    sim.emitIssue(issue);
  }
  sim.emit('ledger', {
    branch: pr.branch,
    detail: {},
    event: 'released',
    kind: 'ledger',
    session: developer,
  });
  sim.caption(`#${String(pr.number)} "${pr.short}" merged into main`, 'good', developer);
  if (pr.home !== null && pr.homeIsSession) {
    sim.endNode(pr.home, 'done', 'merged');
  }
  for (const other of sim.prs.values()) {
    if (other === pr) {
      continue;
    }
    if (other.state !== 'open') {
      continue;
    }
    other.state satisfies 'open';
    if (other.stackedOn === pr.number) {
      other.conflict = true;
      other.conflictFiles = fixedFilesOf(pr);
      other.conflictCount += 1;
      sim.emitPr(other);
      continue;
    }
    if (sim.baseOf(other) !== 'main') {
      continue;
    }
    const shared = other.files.filter(file => pr.files.includes(file));
    if (shared.length > 0) {
      other.conflict = true;
      other.conflictFiles = shared;
      other.conflictCount += 1;
      sim.emitPr(other);
      sim.caption(
        `#${String(pr.number)} merging left #${String(other.number)} in conflict on ${baseName(
          shared[0] ?? '',
        )}`,
        'warn',
        other.author,
      );
    }
  }
};
