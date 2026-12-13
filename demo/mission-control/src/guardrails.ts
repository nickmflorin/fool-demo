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
    rules: HeldRule[];
  };
  judge: null | { display: number; rules: number; state: JudgeState };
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
 * Describes the change a writer has under way, from its first write to its push.
 */
export interface ChangeTrail {
  commit: null | { display: number; restaged: string[]; state: CommitState };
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
  stop: null | { display: number; isRunning: boolean };
  touched: number;
  types: null | { display: number; isRunning: boolean };
}

/**
 * Describes what a developer owes before a commit can land: how much now, and the most there was
 * since nothing was owed.
 */
export interface Owed {
  display: number;
  files: number;
  now: number;
  peak: number;
}

export type NoteTone = 'bad' | 'good' | 'info' | 'warn';

/**
 * Describes one thing a guardrail just did, as the panel's feed says it.
 */
export interface GuardNote {
  agentId: null | string;
  display: number;
  pullRequest: null | number;
  text: string;
  tone: NoteTone;
}

export interface Guardrails {
  notes: GuardNote[];
  owed: Record<string, Partial<Record<EventOf<'owed.changed'>['what'], Owed>>>;
  /**
   * The rules met, newest first.
   */
  rules: RuleUse[];
  trails: Record<string, ChangeTrail>;
}

export const initialGuardrails = (): Guardrails => ({ notes: [], owed: {}, rules: [], trails: {} });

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

const emptyTrail = (display: number): ChangeTrail => ({
  commit: null,
  files: [],
  judge: null,
  pushed: null,
  sha: null,
  started: display,
  stop: null,
  touched: display,
  types: null,
});

const changeTrail = (
  guards: Guardrails,
  agentId: string,
  display: number,
  change: (trail: ChangeTrail) => ChangeTrail,
): Guardrails => ({
  ...guards,
  trails: {
    ...guards.trails,
    [agentId]: {
      ...change(lookup(guards.trails, agentId) ?? emptyTrail(display)),
      touched: display,
    },
  },
});

/**
 * Returns the guardrails with one file of a writer's change updated. A write after a commit landed
 * begins the writer's next change.
 */
const changeFile = (
  guards: Guardrails,
  { agentId, file }: { agentId: string; file: string },
  display: number,
  change: (trail: FileTrail) => FileTrail,
): Guardrails =>
  changeTrail(guards, agentId, display, trail => {
    const under = hasLanded(trail) ? emptyTrail(display) : trail;
    const files = under.files.some(entry => entry.file === file)
      ? under.files
      : [
          ...under.files,
          { excerpt: [], file, format: null, hold: null, judge: null, written: null },
        ];
    return { ...under, files: files.map(entry => (entry.file === file ? change(entry) : entry)) };
  });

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
  agentId: string,
  display: number,
  state: CommitState,
  { restaged, sha }: { restaged?: string[]; sha?: null | string } = {},
): Guardrails =>
  changeTrail(guards, agentId, display, trail => {
    // Checks that run again after a commit landed are the next commit's, which has no hash yet.
    const under =
      hasLanded(trail) && !hasLanded({ ...trail, commit: { display, restaged: [], state } })
        ? { ...trail, commit: null, judge: null, pushed: null, sha: null, types: null }
        : trail;
    return {
      ...under,
      commit: { display, restaged: restaged ?? under.commit?.restaged ?? [], state },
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
  display: number,
): Guardrails => {
  const trail = lookup(guards.trails, id);
  if (trail === undefined) {
    return guards;
  }
  if (text.startsWith('commit refused')) {
    return commitTo(guards, id, display, 'refused');
  }
  if (text.startsWith('committed')) {
    return hasLanded(trail)
      ? guards
      : note(commitTo(guards, id, display, 'committed'), {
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
    changeTrail(guards, id, display, entry => ({
      ...entry,
      pushed: { display, pullRequest: number === undefined ? null : Number(number) },
      sha: entry.sha ?? sha,
    })),
    {
      agentId: id,
      display,
      pullRequest: null,
      text: number === undefined ? 'pushed the branch' : `pushed, and opened #${number}`,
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
  display: number,
): Guardrails => {
  if (agentId === null || lookup(guards.trails, agentId) === undefined) {
    return guards;
  }
  const begins = { failed: false, passed: false, started: true }[state];
  // A check on one file says nothing of the rest, so only one over the whole change settles it.
  const isRunning = begins || file !== undefined;
  switch (stage) {
    case 'after-write':
      return file === undefined || !IsFormatter[check]
        ? guards
        : changeFile(guards, { agentId, file }, display, entry => ({
            ...entry,
            format: { display, isRunning: begins },
          }));
    case 'ci':
    case undefined:
    case 'write-gate':
      return guards;
    case 'commit': {
      const under = lookup(guards.trails, agentId);
      const isFirst = under === undefined || under.commit === null || hasLanded(under);
      return {
        failed: () => commitTo(guards, agentId, display, 'refused'),
        passed: () => guards,
        started: () => (isFirst ? commitTo(guards, agentId, display, 'started') : guards),
      }[state]();
    }
    case 'push':
      return changeTrail(guards, agentId, display, trail => ({
        ...trail,
        types: { display, isRunning: begins },
      }));
    case 'stop':
      return changeTrail(guards, agentId, display, trail => ({
        ...trail,
        stop: { display, isRunning },
      }));
  }
};

/**
 * Returns the guardrails after an agent read a rule, which counts towards the write it waits on
 * where that write was held for it.
 */
const afterRead = (
  guards: Guardrails,
  { agentId, rule, title }: EventOf<'rule.read'>,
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
    { agentId, file: held.file },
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

const afterCommit = (
  guards: Guardrails,
  { agentId, files, findings, restaged, sha, state }: EventOf<'commit.run'>,
  display: number,
): Guardrails => {
  const about = {
    committed: sha === null ? '' : ` as ${sha.slice(0, 7)}`,
    refused: ` on ${plural(findings, 'finding')}`,
    restaged: ` ${plural(restaged.length, 'file')}`,
    started: ` ${plural(files.length, 'file')}`,
  }[state];
  return note(
    commitTo(guards, agentId, display, state, {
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
 * names the file where the event itself does not.
 */
export const reduceGuardrails = (
  guards: Guardrails,
  event: RunEvent,
  display: number,
  raised: FindingRow | undefined,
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
    case 'chat.plan':
    case 'chat.prompt':
    case 'chat.question':
    case 'chat.tool':
    case 'chat.turn':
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
    case 'node.ended':
    case 'node.rules':
    case 'node.started':
    case 'node.state':
    case 'pr.stage':
    case 'pr.state':
    case 'prose.deferred':
    case 'review.posted':
    case 'run.finished':
    case 'run.paused':
    case 'run.started':
    case 'session.state':
    case 'thread.replied':
    case 'unattended':
      return guards;
    case 'check.run':
      return afterCheck(guards, event, display);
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
      switch (event.stage) {
        case 'held':
          return changeFile(guards, event, display, entry => entry);
        case 'written':
          return note(
            changeFile(guards, event, display, entry => ({
              ...entry,
              excerpt: event.excerpt ?? [],
              format: null,
              judge: null,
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
    case 'commit.run':
      return afterCommit(guards, event, display);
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
    case 'gate.held': {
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
          event,
          display,
          entry => ({
            ...entry,
            hold: { cards: 0, display, read: [], released: null, rules: event.rules },
          }),
        ),
        {
          agentId: event.agentId,
          display,
          pullRequest: null,
          text: `write gate held ${baseName(event.file)} on ${plural(event.rules.length, 'rule')}`,
          tone: 'warn',
        },
      );
    }
    case 'gate.released':
      return note(
        changeFile(
          {
            ...guards,
            rules: guards.rules.map(use =>
              use.agentId === event.agentId && use.file === event.file && use.released === null
                ? { ...use, released: display }
                : use,
            ),
          },
          event,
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
      const judged = {
        'after-write': () =>
          changeFile(guards, event, display, entry => ({
            ...entry,
            judge: { display, rules: event.rules, state: event.state },
          })),
        commit: () =>
          changeTrail(guards, event.agentId, display, trail => ({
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
    case 'node.step':
      return afterStep(guards, event, display);
    case 'owed.changed': {
      const before = lookup(guards.owed, event.developer)?.[event.what];
      const grown = before === undefined || before.now === 0 ? 0 : before.peak;
      return {
        ...guards,
        owed: {
          ...guards.owed,
          [event.developer]: {
            ...lookup(guards.owed, event.developer),
            [event.what]: {
              display,
              files: event.files,
              now: event.now,
              // The most there was stays up once all is settled, so what was paid off still shows.
              peak: event.now === 0 ? (before?.peak ?? 0) : Math.max(grown, event.now),
            },
          },
        },
      };
    }
    case 'rule.read':
      return afterRead(guards, event, display);
    case 'stop.run':
      return changeTrail(guards, event.agentId, display, trail => ({
        ...trail,
        stop: {
          display,
          isRunning: { held: true, passed: false, started: true }[event.state],
        },
      }));
  }
};
