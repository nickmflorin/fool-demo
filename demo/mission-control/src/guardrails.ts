import type { FindingRow } from './activity.ts';
import type { CheckName, RunEvent } from './events.ts';

import { lookup } from './lookup.ts';
import { baseName, plural } from './words.ts';

type EventOf<Kind extends RunEvent['kind']> = Extract<RunEvent, { kind: Kind }>;

export interface HeldRule {
  id: string;
  title: string;
}

/**
 * Describes one rule someone met: the write it held, when it was read, and when it let go. A rule
 * read with no write waiting on it has no file.
 */
export interface RuleUse {
  agentId: string;
  file: null | string;
  id: string;
  met: number;
  read: null | number;
  released: null | number;
  title: string;
}

/**
 * Describes one file of a change and what each guardrail did to it.
 */
export interface FileTrail {
  /**
   * The agent that wrote it first, whose name it stays under when a fixer or the prose writer
   * takes it over.
   */
  author: string;
  /**
   * The agent that wrote it last, or waits to.
   */
  by: string;
  excerpt: string[];
  file: string;
  format: null | { display: number; isRunning: boolean };
  hold: null | {
    cards: number;
    display: number;
    /**
     * The titles of the held rules read since the hold.
     */
    read: string[];
    released: null | number;
    /**
     * The rules the log lists. A live gate can name fewer than it counts.
     */
    rules: HeldRule[];
    /**
     * How many rules the write was held on, by the gate's own count.
     */
    total: number;
  };
  judge: null | { display: number; rules: number; state: JudgeState };
  /**
   * The last hold it got through, which it goes back to when a later one is given up.
   */
  passed: FileTrail['hold'];
  stop: null | { display: number; isRunning: boolean };
  written: null | {
    added: null | number;
    display: number;
    lines: number;
    removed: number;
  };
}

export type JudgeState = EventOf<'judge.run'>['state'];

export type CommitState = EventOf<'commit.run'>['state'];

/**
 * Describes one change under way, from its first write to its push: the files every agent on it
 * writes, and the one commit its session makes of them.
 */
export interface ChangeTrail {
  commit: null | {
    display: number;
    /**
     * Whether the log tells each try of it, so the words of a step add nothing to how it went.
     */
    isTold: boolean;
    /**
     * Why it was refused, in the words of the hook that did, where no finding says it.
     */
    reason: null | string;
    restaged: string[];
    state: CommitState;
  };
  files: FileTrail[];
  /**
   * The judge's read of everything staged, at the commit.
   */
  judge: null | { display: number; state: JudgeState };
  /**
   * Set once the change is pushed; a real run's log names the branch rather than the hash.
   */
  pushed: null | { display: number; pullRequest: null | number };
  sha: null | string;
  started: number;
  touched: number;
  types: null | { display: number; isRunning: boolean };
}

/**
 * Describes what a developer owes before a commit can land: how much now, and the most there was
 * since nothing was owed.
 */
export interface Owed {
  /**
   * The agent that last added to what is owed, and the one that last settled some of it.
   */
  by: null | string;
  /**
   * The change it holds up, as `Guardrails.trails` names it.
   */
  change: string;
  display: number;
  files: number;
  now: number;
  peak: number;
  settledBy: null | string;
}

export type NoteTone = 'bad' | 'good' | 'info' | 'warn';

/**
 * Describes one thing a guardrail just did, as the panel's feed says it.
 */
export interface GuardNote {
  agentId: null | string;
  display: number;
  /**
   * The hold it tells, on a note of one.
   */
  hold?: NotedHold;
  pullRequest: null | number;
  text: string;
  tone: NoteTone;
}

/**
 * Defines a write the gate held: on how many rules, and how many more only advise on it.
 */
interface NotedHold {
  advised: number;
  file: string;
  total: number;
}

export interface Guardrails {
  notes: GuardNote[];
  owed: Record<string, Partial<Record<EventOf<'owed.changed'>['what'], Owed>>>;
  /**
   * The plan each developer was last shown in their conversation.
   */
  plans: Record<string, EventOf<'chat.plan'>>;
  /**
   * The rules met, newest first.
   */
  rules: RuleUse[];
  /**
   * The changes, each under the session whose commit it becomes, or the agent that commits its own.
   */
  trails: Record<string, ChangeTrail>;
}

export const initialGuardrails = (): Guardrails => ({
  notes: [],
  owed: {},
  plans: {},
  rules: [],
  trails: {},
});

/**
 * Defines how many notes are kept, more than the panel ever has rows for.
 */
const NoteLimit = 24;

/**
 * Defines how many rules met are kept, more than the panel ever has room for.
 */
const RuleLimit = 40;

const note = (guards: Guardrails, value: GuardNote): Guardrails => ({
  ...guards,
  notes: [value, ...guards.notes].slice(0, NoteLimit),
});

const holdNote = (
  { agentId, display, pullRequest }: Pick<GuardNote, 'agentId' | 'display' | 'pullRequest'>,
  hold: NotedHold,
): GuardNote => ({
  agentId,
  display,
  hold,
  pullRequest,
  text:
    `write gate held ${baseName(hold.file)} on ${plural(hold.total, 'rule')}` +
    (hold.advised === 0 ? '' : `, ${hold.advised} advised`),
  tone: 'warn',
});

const emptyTrail = (display: number): ChangeTrail => ({
  commit: null,
  files: [],
  judge: null,
  pushed: null,
  sha: null,
  started: display,
  touched: display,
  types: null,
});

const changeTrail = (
  guards: Guardrails,
  changeId: string,
  display: number,
  change: (trail: ChangeTrail) => ChangeTrail,
): Guardrails => ({
  ...guards,
  trails: {
    ...guards.trails,
    [changeId]: {
      ...change(lookup(guards.trails, changeId) ?? emptyTrail(display)),
      touched: display,
    },
  },
});

/**
 * Describes one file of a change as an event names it: the change, the file and who is on it.
 */
interface Touch {
  agentId: string;
  changeId: string;
  file: string;
}

/**
 * Returns the guardrails with one file of a change updated. A write after a commit landed begins
 * the next change.
 */
const changeFile = (
  guards: Guardrails,
  { agentId, changeId, file }: Touch,
  display: number,
  change: (trail: FileTrail) => FileTrail,
): Guardrails =>
  changeTrail(guards, changeId, display, trail => {
    const under = hasLanded(trail) ? emptyTrail(display) : trail;
    const files = under.files.some(entry => entry.file === file)
      ? under.files
      : [
          ...under.files,
          {
            author: agentId,
            by: agentId,
            excerpt: [],
            file,
            format: null,
            hold: null,
            judge: null,
            passed: null,
            stop: null,
            written: null,
          },
        ];
    return { ...under, files: files.map(entry => (entry.file === file ? change(entry) : entry)) };
  });

/**
 * Returns the guardrails after a stop, which checks what one agent wrote, or at the end of a turn
 * what every agent on the change did.
 */
const stopFiles = (
  guards: Guardrails,
  { agentId, changeId }: Omit<Touch, 'file'>,
  stop: NonNullable<FileTrail['stop']>,
): Guardrails =>
  changeTrail(guards, changeId, stop.display, trail => ({
    ...trail,
    files: trail.files.map(entry =>
      agentId === changeId || entry.by === agentId ? { ...entry, stop } : entry,
    ),
  }));

export const hasLanded = ({ commit }: ChangeTrail): boolean => {
  switch (commit?.state) {
    case 'committed':
      return true;
    case 'refused':
    case 'restaged':
    case 'started':
    case undefined:
      return false;
  }
};

const commitTo = (
  guards: Guardrails,
  changeId: string,
  display: number,
  state: CommitState,
  {
    isTold = false,
    reason,
    restaged,
    sha,
  }: { isTold?: boolean; reason?: string; restaged?: string[]; sha?: null | string } = {},
): Guardrails =>
  changeTrail(guards, changeId, display, trail => {
    // Checks that run again after a commit landed are the next commit's, which has no hash yet.
    const under =
      hasLanded(trail) &&
      !hasLanded({ ...trail, commit: { display, isTold, reason: null, restaged: [], state } })
        ? { ...trail, commit: null, judge: null, pushed: null, sha: null, types: null }
        : trail;
    return {
      ...under,
      commit: {
        display,
        isTold: isTold || under.commit?.isTold === true,
        reason: reason ?? (state === under.commit?.state ? under.commit.reason : null),
        restaged: restaged ?? under.commit?.restaged ?? [],
        state,
      },
      sha: sha ?? under.sha,
    };
  });

/**
 * Returns the guardrails after a step whose words say how a commit or a push went, which is where
 * a log with no commit events tells it.
 */
const afterStep = (
  guards: Guardrails,
  { id, text }: EventOf<'node.step'>,
  changeId: string,
  display: number,
): Guardrails => {
  const trail = lookup(guards.trails, changeId);
  if (trail === undefined) {
    return guards;
  }
  if (text.startsWith('commit refused')) {
    return commitTo(guards, changeId, display, 'refused');
  }
  if (text.startsWith('committed')) {
    return hasLanded(trail) || trail.commit?.isTold === true
      ? guards
      : note(commitTo(guards, changeId, display, 'committed'), {
          agentId: id,
          display,
          pullRequest: null,
          text: `commit landed with ${plural(trail.files.length, 'file')}, every check passed`,
          tone: 'good',
        });
  }
  if (!text.startsWith('pushed')) {
    return guards;
  }
  const sha = /^pushed ([0-9a-f]{7,40})\b/.exec(text)?.at(1) ?? null;
  const number = /#(\d+)/.exec(text)?.at(1);
  return note(
    changeTrail(guards, changeId, display, entry => ({
      ...entry,
      pushed: { display, pullRequest: number === undefined ? null : Number(number) },
      sha: entry.sha ?? sha,
    })),
    {
      agentId: id,
      display,
      pullRequest: null,
      text: number === undefined ? 'pushed the branch' : `pushed to #${number}`,
      tone: 'good',
    },
  );
};

/**
 * Defines which checks rewrite a file rather than read it.
 */
const IsFormatter = {
  ci: false,
  format: true,
  lint: false,
  rules: false,
  spelling: false,
  tests: false,
  types: false,
} as const satisfies Record<CheckName, boolean>;

const afterCheck = (
  guards: Guardrails,
  { agentId, check, file, stage, state }: EventOf<'check.run'>,
  changeId: string,
  display: number,
): Guardrails => {
  if (agentId === null || lookup(guards.trails, changeId) === undefined) {
    return guards;
  }
  const begins = { failed: false, passed: false, started: true }[state];
  // A check on one file says nothing of the rest, so only one over the whole change settles it.
  const isRunning = begins || file !== undefined;
  switch (stage) {
    case 'after-write':
      return file === undefined || !IsFormatter[check]
        ? guards
        : changeFile(guards, { agentId, changeId, file }, display, entry => ({
            ...entry,
            format: { display, isRunning: begins },
          }));
    case 'ci':
    case undefined:
    case 'write-gate':
      return guards;
    case 'commit': {
      const under = lookup(guards.trails, changeId);
      const isFirst = under === undefined || under.commit === null || hasLanded(under);
      return {
        failed: () => commitTo(guards, changeId, display, 'refused'),
        passed: () => guards,
        started: () => (isFirst ? commitTo(guards, changeId, display, 'started') : guards),
      }[state]();
    }
    case 'push':
      return changeTrail(guards, changeId, display, trail => ({
        ...trail,
        types: { display, isRunning: begins },
      }));
    case 'stop':
      return stopFiles(guards, { agentId, changeId }, { display, isRunning });
  }
};

/**
 * Returns the guardrails after an agent read a rule, which counts towards the write it waits on
 * where that write was held for it.
 */
const afterRead = (
  guards: Guardrails,
  { agentId, rule, title }: EventOf<'rule.read'>,
  changeId: string,
  display: number,
): Guardrails => {
  const held = guards.rules.find(
    use => use.agentId === agentId && use.id === rule && use.released === null,
  );
  if (held === undefined || held.file === null) {
    return {
      ...guards,
      rules: [
        {
          agentId,
          file: null,
          id: rule,
          met: display,
          read: display,
          released: display,
          title,
        },
        ...guards.rules,
      ].slice(0, RuleLimit),
    };
  }
  return changeFile(
    {
      ...guards,
      rules: guards.rules.map(use => (use === held ? { ...use, read: display } : use)),
    },
    { agentId, changeId, file: held.file },
    display,
    entry => ({
      ...entry,
      hold:
        entry.hold === null
          ? null
          : { ...entry.hold, read: [...new Set([...entry.hold.read, title])] },
    }),
  );
};

const CommitNote = {
  committed: { text: 'commit landed', tone: 'good' },
  refused: { text: 'commit refused', tone: 'bad' },
  restaged: { text: 'commit hook rewrote and re-staged', tone: 'good' },
  started: { text: 'commit began: every check runs again on', tone: 'info' },
} as const satisfies Record<CommitState, { text: string; tone: NoteTone }>;

/**
 * Returns a hook's reason without the name it shouts first, such as `DOC DEBT: `.
 */
const plainReason = (text: string): string => text.replace(/^[A-Z][A-Z ]+: /, '');

/**
 * Returns the guardrails with the holds given up that nobody waits on any more: their agent ended,
 * or its session went on to a commit or ended its turn. A file never written leaves the change.
 */
const giveUp = (
  guards: Guardrails,
  display: number,
  isOver: (by: string, file: null | string) => boolean,
): Guardrails => ({
  ...guards,
  rules: guards.rules.map(use =>
    use.released === null && isOver(use.agentId, use.file) ? { ...use, released: display } : use,
  ),
  trails: Object.fromEntries(
    Object.entries(guards.trails).map(([id, trail]) => [
      id,
      {
        ...trail,
        files: trail.files.flatMap(entry =>
          entry.hold?.released !== null || !isOver(entry.by, entry.file)
            ? [entry]
            : entry.written === null
              ? []
              : [{ ...entry, hold: entry.passed }],
        ),
      },
    ]),
  ),
});

const afterCommit = (
  guards: Guardrails,
  { agentId, files, findings, restaged, sha, state, text }: EventOf<'commit.run'>,
  changeId: string,
  display: number,
): Guardrails => {
  const about = {
    committed: sha === null ? '' : ` as ${sha.slice(0, 7)}`,
    refused:
      findings === 0 && text !== undefined
        ? `: ${plainReason(text)}`
        : ` on ${plural(findings, 'finding')}`,
    restaged: ` ${plural(restaged.length, 'file')}`,
    started: ` ${plural(new Set(files).size, 'file')}`,
  }[state];
  return note(
    commitTo(guards, changeId, display, state, {
      isTold: true,
      reason: text === undefined ? undefined : plainReason(text),
      restaged: restaged.length > 0 ? restaged : undefined,
      sha,
    }),
    {
      agentId,
      display,
      pullRequest: null,
      text: `${CommitNote[state].text}${about}`,
      tone: CommitNote[state].tone,
    },
  );
};

const JudgeNote = {
  failed: { text: 'background judge found a problem in', tone: 'bad' },
  passed: { text: 'background judge cleared', tone: 'good' },
  started: { text: 'background judge began reading', tone: 'info' },
} as const satisfies Record<JudgeState, { text: string; tone: NoteTone }>;

/**
 * Folds one event into what the guardrails did. `raised` is the finding an event closes, which
 * names the file where the event itself does not, and `changeOf` tells which change an agent's work
 * goes into.
 */
export const reduceGuardrails = (
  guards: Guardrails,
  event: RunEvent,
  display: number,
  {
    changeOf,
    developerOf,
    raised,
  }: {
    changeOf: (agentId: string) => string;
    developerOf: (agentId: string) => null | string;
    raised: FindingRow | undefined;
  },
): Guardrails => {
  switch (event.kind) {
    case 'agent.activity':
    case 'agent.finished':
    case 'agent.launched':
    case 'agent.moved':
    case 'agent.progress':
    case 'agent.said':
    case 'caption':
    case 'chat.answered':
    case 'chat.message':
    case 'chat.prompt':
    case 'chat.question':
    case 'chat.tool':
    case 'ci.job':
    case 'ci.step':
    case 'decision':
    case 'developer.joined':
    case 'developer.left':
    case 'fix.applied':
    case 'guard':
    case 'human.input':
    case 'issue.state':
    case 'ledger':
    case 'metrics':
    case 'node.rules':
    case 'node.started':
    case 'node.state':
    case 'pr.stage':
    case 'pr.state':
    case 'review.posted':
    case 'run.finished':
    case 'run.paused':
    case 'run.started':
    case 'session.state':
    case 'thread.replied':
    case 'unattended':
      return guards;
    case 'chat.plan':
      return { ...guards, plans: { ...guards.plans, [event.developer]: event } };
    case 'chat.turn':
      switch (event.state) {
        case 'working':
          return guards;
        case 'yours':
          return giveUp(guards, display, by => developerOf(by) === event.developer);
      }
    case 'check.run':
      return afterCheck(guards, event, changeOf(event.agentId ?? ''), display);
    case 'ci.run': {
      const said = {
        cancelled: null,
        failed: { text: 'CI failed', tone: 'bad' },
        passed: { text: 'CI passed: every job is green', tone: 'good' },
        started: { text: 'CI began: every check once more, on a clean machine', tone: 'info' },
      } as const;
      const told = said[event.state];
      return told === null
        ? guards
        : note(guards, { agentId: null, display, pullRequest: event.pullRequest, ...told });
    }
    case 'code.written': {
      // A file outside the checkout, such as a pull request's body under /tmp, is not code.
      if (event.file.startsWith('/')) {
        return guards;
      }
      const touch = { ...event, changeId: changeOf(event.agentId) };
      switch (event.stage) {
        case 'held':
          return changeFile(guards, touch, display, entry => ({ ...entry, by: event.agentId }));
        case 'written':
          return note(
            changeFile(guards, touch, display, entry => ({
              ...entry,
              by: event.agentId,
              excerpt: event.excerpt ?? [],
              format: null,
              judge: null,
              stop: null,
              written: {
                added: event.added ?? null,
                display,
                lines: event.lines,
                removed: event.removed ?? 0,
              },
            })),
            {
              agentId: event.agentId,
              display,
              pullRequest: null,
              text: `wrote ${baseName(event.file)}`,
              tone: 'info',
            },
          );
      }
    }
    case 'commit.run': {
      const changeId = changeOf(event.agentId);
      return afterCommit(
        giveUp(guards, display, by => changeOf(by) === changeId),
        event,
        changeId,
        display,
      );
    }
    case 'finding.dismissed':
      return raised === undefined
        ? guards
        : note(guards, {
            agentId: raised.agentId,
            display,
            pullRequest: raised.pullRequest,
            text: `${baseName(raised.file)}, finding dismissed: ${raised.message}`,
            tone: 'info',
          });
    case 'finding.fixed': {
      if (raised === undefined) {
        return guards;
      }
      const by = { agent: 'the agent', autofix: 'autofix', formatter: 'the formatter' }[event.by];
      return note(guards, {
        agentId: raised.agentId,
        display,
        pullRequest: raised.pullRequest,
        text: `${baseName(raised.file)} fixed by ${by}: ${event.fix ?? raised.message}`,
        tone: 'good',
      });
    }
    case 'finding.raised':
      return note(guards, {
        agentId: event.agentId,
        display,
        pullRequest: null,
        text: `${baseName(event.file)}:${event.line} ${event.message}`,
        tone: 'bad',
      });
    case 'gate.advised': {
      const count = Number(/(\d+) (?:\w+ )?rule/.exec(event.text)?.at(1) ?? event.rules.length);
      const held = guards.notes.find(
        (entry): entry is GuardNote & { hold: NotedHold } =>
          entry.agentId === event.agentId && entry.hold?.file === event.file,
      );
      // The gate advises as it holds, so the line that tells the hold tells the advice too.
      return held === undefined
        ? note(guards, {
            agentId: event.agentId,
            display,
            pullRequest: null,
            text: `write gate advises ${plural(count, 'rule')} on ${baseName(event.file)}`,
            tone: 'info',
          })
        : {
            ...guards,
            notes: guards.notes.map(entry =>
              entry === held
                ? holdNote(held, { ...held.hold, advised: held.hold.advised + count })
                : entry,
            ),
          };
    }
    case 'gate.held': {
      const total = Number(
        /held on (\d+) rule/.exec(event.text ?? '')?.at(1) ?? event.rules.length,
      );
      const met = event.rules.map(
        (rule): RuleUse => ({
          ...rule,
          agentId: event.agentId,
          file: event.file,
          met: display,
          read: null,
          released: null,
        }),
      );
      return note(
        changeFile(
          { ...guards, rules: [...met, ...guards.rules].slice(0, RuleLimit) },
          { ...event, changeId: changeOf(event.agentId) },
          display,
          entry => ({
            ...entry,
            by: event.agentId,
            hold: { cards: 0, display, read: [], released: null, rules: event.rules, total },
            passed: entry.hold?.released === null ? entry.passed : entry.hold,
          }),
        ),
        holdNote(
          { agentId: event.agentId, display, pullRequest: null },
          { advised: 0, file: event.file, total },
        ),
      );
    }
    case 'gate.released':
      // A live run ends every hold, one whose write was let go with no rule met.
      return event.cards === 0 && event.reads === 0
        ? giveUp(guards, display, (by, file) => by === event.agentId && file === event.file)
        : note(
            changeFile(
              {
                ...guards,
                rules: guards.rules.map(use =>
                  use.file === event.file &&
                  use.released === null &&
                  changeOf(use.agentId) === changeOf(event.agentId)
                    ? { ...use, released: display }
                    : use,
                ),
              },
              { ...event, changeId: changeOf(event.agentId) },
              display,
              entry => ({
                ...entry,
                hold:
                  entry.hold === null
                    ? null
                    : { ...entry.hold, cards: event.cards ?? 0, released: display },
              }),
            ),
            {
              agentId: event.agentId,
              display,
              pullRequest: null,
              text: `write gate let ${baseName(event.file)} through`,
              tone: 'good',
            },
          );
    case 'judge.run': {
      const changeId = changeOf(event.agentId);
      const judged = {
        'after-write': () =>
          changeFile(guards, { ...event, changeId }, display, entry => ({
            ...entry,
            judge: { display, rules: event.rules, state: event.state },
          })),
        commit: () =>
          changeTrail(guards, changeId, display, trail => ({
            ...trail,
            judge: { display, state: event.state },
          })),
      }[event.stage]();
      return note(judged, {
        agentId: event.agentId,
        display,
        pullRequest: null,
        text: `${JudgeNote[event.state].text} ${baseName(event.file)}`,
        tone: JudgeNote[event.state].tone,
      });
    }
    case 'node.ended':
      return giveUp(guards, display, by => by === event.id);
    case 'node.step':
      return afterStep(guards, event, changeOf(event.id), display);
    case 'owed.changed': {
      const before = lookup(guards.owed, event.developer)?.[event.what];
      const grown = before === undefined || before.now === 0 ? 0 : before.peak;
      const isSettling = event.now < (before?.now ?? 0);
      return {
        ...guards,
        owed: {
          ...guards.owed,
          [event.developer]: {
            ...lookup(guards.owed, event.developer),
            [event.what]: {
              by: isSettling ? (before?.by ?? null) : event.agentId,
              change: isSettling && before !== undefined ? before.change : changeOf(event.agentId),
              display,
              files: event.files,
              now: event.now,
              // The most there was stays up once all is settled, so what was paid off still shows.
              peak: event.now === 0 ? (before?.peak ?? 0) : Math.max(grown, event.now),
              settledBy: isSettling
                ? event.agentId
                : grown === 0
                  ? null
                  : (before?.settledBy ?? null),
            },
          },
        },
      };
    }
    case 'prose.deferred':
      return note(guards, {
        agentId: event.agentId,
        display,
        pullRequest: null,
        text: `${baseName(event.file)}: doc block left to the prose writer`,
        tone: 'warn',
      });
    case 'rule.read':
      return afterRead(guards, event, changeOf(event.agentId), display);
    case 'stop.run':
      return stopFiles(
        guards,
        { agentId: event.agentId, changeId: changeOf(event.agentId) },
        { display, isRunning: { held: true, passed: false, started: true }[event.state] },
      );
  }
};
