import type { Chat, ProposedPlan } from '../entry/conversation.ts';
import type { RunEvent } from '../events.ts';
import type { TimedEvent } from '../player.ts';
import type { BoardState } from '../state.ts';

import { foldChat, initialChat } from '../entry/conversation.ts';
import { issueAt, rebasedIn } from '../live-events.ts';
import { lookup } from '../lookup.ts';
import { developerName } from '../render/theme.ts';
import { isBuilder } from '../skills.ts';
import { baseName, plural } from '../words.ts';

import { isCiCheck } from './ci-check.ts';

/**
 * Describes one moment of the work that a narrator can speak to.
 */
export interface Beat {
  detail: string;
  kind:
    | 'agents-start'
    | 'ci-failed'
    | 'ci-passed'
    | 'commit-passed'
    | 'commit-refused'
    | 'merge'
    | 'plan-revised'
    | 'plan-waiting'
    | 'rebase'
    | 'review-posted'
    | 'review-started'
    | 'stop-held';
}

type EventOf<Kind extends RunEvent['kind']> = Extract<RunEvent, { kind: Kind }>;

/**
 * Defines the words of a session that holds a plan for its developer, as the engine gives them.
 */
const PlanWaits = 'the plan waits for its developer';

const PlanBeats = { first: 'plan-waiting', revised: 'plan-revised' } as const;

const Verdicts = {
  APPROVE: 'approves',
  COMMENT: 'comments',
  REQUEST_CHANGES: 'asks for changes',
} as const satisfies Record<EventOf<'review.posted'>['verdict'], string>;

/**
 * Defines the beat of each skill whose start is one.
 */
const SkillBeats = new Map<string, { kind: Beat['kind']; text: string }>([
  ['pr-peer-reviewing', { kind: 'review-started', text: 'reviews' }],
  ['pr-rebasing', { kind: 'rebase', text: 'rebases' }],
  ['pr-reviewing', { kind: 'review-started', text: 'reviews' }],
  ['pr-self-reviewing', { kind: 'review-started', text: 'self-reviews' }],
]);

/**
 * Returns what a skill works on from its label, which in a live session is what it was typed with,
 * as "11 --no-verify".
 */
const targetOf = (label: string): string => {
  const number = /^#?(\d+)(?: --|$)/.exec(label)?.at(1);
  return number === undefined ? label : `#${number}`;
};

/**
 * Defines how far one developer's talk has come to a plan. A live session can give its plan in
 * words of its own, and then the end of its turn is what says that the plan waits.
 */
interface Planning {
  /**
   * Whether the developer asked for a plan.
   */
  isAsked: boolean;
  /**
   * How many plans have been told, and whether one was since the developer last said something.
   */
  isTold: boolean;
  /**
   * Whether the work a plan is for has started.
   */
  isUnderWay: boolean;
  told: number;
}

const NoPlan: Planning = { isAsked: false, isTold: false, isUnderWay: false, told: 0 };

/**
 * Defines how the stage of a failed CI run opens, before what failed.
 */
const FailedWords = 'CI failed: ';

const plansOf = ({ conversations }: Chat, developer: string): ProposedPlan[] =>
  conversations
    .filter(({ login }) => login === developer)
    .flatMap(({ entries }) => entries)
    .filter((entry): entry is ProposedPlan => entry.kind === 'plan');

/**
 * Returns the reader of a run's beats. It takes the events since it was last called, with the board
 * as they left it, and tells each moment once.
 */
export const createBeats = (): ((events: readonly RunEvent[], state: BoardState) => Beat[]) => {
  const planned = new Set<string>();
  const awaiting = new Set<string>();
  const refused = new Map<string, readonly string[]>();
  const opened = new Set<number>();
  const merged = new Set<number>();
  const checked = new Map<number, 'failed' | 'passed' | 'started'>();
  const plans = new Map<string, Planning>();
  const heard: TimedEvent[] = [];
  let chat = initialChat([]);
  let hasRuns = false;

  const notes = (developer: string, change: Partial<Planning>): void => {
    plans.set(developer, { ...(plans.get(developer) ?? NoPlan), ...change });
  };

  /**
   * Folds one more event into the conversation, and returns the plans it added to a developer's.
   * The tiles draw the same conversation, so a plan has its cue exactly where a tile shows one.
   */
  const plansGiven = (event: RunEvent, developer: string): ProposedPlan[] => {
    const before = plansOf(chat, developer).length;
    heard.push({ displayAt: 0, event, logAt: 0 });
    chat = foldChat(chat, heard);
    return plansOf(chat, developer).slice(before);
  };

  const planBeat = (
    id: string,
    developer: string,
    who: string,
    about: string,
    isRevised = planned.has(id),
  ): Beat => {
    const kind = PlanBeats[isRevised ? 'revised' : 'first'];
    planned.add(id);
    awaiting.add(developer);
    notes(developer, { isTold: true, told: (plans.get(developer)?.told ?? 0) + 1 });
    return { detail: `${who}: ${about}`, kind };
  };

  /**
   * Tells the plan a turn ended on where nothing named it one.
   */
  const planGiven = (developer: string, who: string): Beat[] => {
    const { isAsked, isTold, isUnderWay, told } = plans.get(developer) ?? NoPlan;
    if (!isAsked || isTold || isUnderWay) {
      return [];
    }
    const id = `${developer}/turn`;
    if (told > 0) {
      planned.add(id);
    }
    return [planBeat(id, developer, who, 'Claude ends its turn on the plan')];
  };

  const checkBeats = (pullRequest: number, state: 'failed' | 'passed' | 'started'): Beat[] => {
    const isNew = checked.get(pullRequest) !== state;
    checked.set(pullRequest, state);
    switch (state) {
      case 'failed':
        return isNew ? [{ detail: `#${pullRequest}`, kind: 'ci-failed' }] : [];
      case 'passed':
        return isNew ? [{ detail: `#${pullRequest}`, kind: 'ci-passed' }] : [];
      case 'started':
        return [];
    }
  };

  const commitBeats = (
    { files, id, state, text }: EventOf<'commit.run'>,
    who: string,
    { findings }: BoardState['activity'],
  ): Beat[] => {
    switch (state) {
      case 'committed': {
        // A live session's second try is a commit of its own, known by the files it has in common.
        const passed = [...refused].filter(
          ([tried, held]) => tried === id || held.some(file => files.includes(file)),
        );
        for (const [tried] of passed) {
          refused.delete(tried);
        }
        return passed.length > 0
          ? [{ detail: `${who}: the refused commit passes`, kind: 'commit-passed' }]
          : [];
      }
      case 'refused': {
        refused.set(id, files);
        // The hook only counts its findings; the board says what each one still open is.
        const reasons = Object.values(findings)
          .filter(({ file, fixed }) => fixed === null && files.includes(file))
          .map(({ file, line, message }) => `${baseName(file)}:${line} ${message}`);
        return [
          {
            detail: `${who}: ${reasons.length === 0 ? (text ?? 'refused') : reasons.join('; ')}`,
            kind: 'commit-refused',
          },
        ];
      }
      case 'restaged':
      case 'started':
        return [];
    }
  };
  return (events, state) => {
    // GitHub's board says what failed beside the check, which says only that it did.
    const withReason = (beat: Beat, pullRequest: number): Beat => {
      switch (beat.kind) {
        case 'agents-start':
        case 'ci-passed':
        case 'commit-passed':
        case 'commit-refused':
        case 'merge':
        case 'plan-revised':
        case 'plan-waiting':
        case 'rebase':
        case 'review-posted':
        case 'review-started':
        case 'stop-held':
          return beat;
        case 'ci-failed': {
          const told = events.findLast(
            event =>
              event.kind === 'pr.stage' &&
              event.pullRequest === pullRequest &&
              event.text.startsWith(FailedWords),
          );
          return told?.kind === 'pr.stage'
            ? { ...beat, detail: `${beat.detail}: ${told.text.slice(FailedWords.length)}` }
            : beat;
        }
      }
    };

    const whose = (id: string): string => {
      const node = lookup(state.tree.nodes, id);
      if (node?.name.endsWith('orchestrator') === true) {
        // A live session is named for its developer, so the plan says what it works on.
        const issue = issueAt(state, node.developer);
        return `${developerName(state, node.developer)}${issue === null ? '' : ` #${issue}`}`;
      }
      return node === undefined
        ? id
        : `${developerName(state, node.developer)} ${node.name} ${node.label ?? ''}`.trimEnd();
    };
    return events.flatMap((event): Beat[] => {
      if (event.kind === 'run.started') {
        chat = initialChat(
          (event.developers ?? []).map(({ login, name }) => ({ id: login, name })),
        );
        heard.length = 0;
      }
      const given = plansGiven(event, 'developer' in event ? (event.developer ?? '') : '');
      switch (event.kind) {
        case 'chat.message':
          return given.map(({ id, issue, revision }) => {
            const draft = /^pull\/(\d+)\//.exec(id)?.at(1);
            const place = draft === undefined ? 'in the conversation' : `on draft #${draft}`;
            return planBeat(
              id,
              event.developer,
              developerName(state, event.developer),
              `the plan for #${issue}, ${place}`,
              revision > 0,
            );
          });
        case 'chat.plan':
          return [
            planBeat(
              event.id,
              event.developer,
              developerName(state, event.developer),
              `the plan for #${event.issue}, in the conversation`,
            ),
          ];
        case 'chat.prompt':
          notes(event.developer, {
            isAsked: plans.get(event.developer)?.isAsked === true || /\bplan\b/i.test(event.text),
            isTold: false,
          });
          return [];
        case 'chat.turn':
          switch (event.state) {
            case 'working':
              return [];
            case 'yours':
              return planGiven(event.developer, developerName(state, event.developer));
          }
        case 'chat.tool': {
          const pullRequest = rebasedIn(state, event);
          return pullRequest === null || event.state !== 'running'
            ? []
            : [
                {
                  detail: `${developerName(state, event.developer)} rebases #${pullRequest}`,
                  kind: 'rebase',
                },
              ];
        }
        case 'check.run':
          return hasRuns || !isCiCheck(event) || event.pullRequest === null
            ? []
            : checkBeats(event.pullRequest, event.state).map(beat =>
                withReason(beat, event.pullRequest ?? 0),
              );
        case 'code.written':
          switch (event.stage) {
            case 'held':
              return [];
            case 'written': {
              const writer = lookup(state.tree.nodes, event.agentId)?.developer;
              if (writer !== undefined && !event.file.endsWith('.md')) {
                notes(writer, { isUnderWay: true });
              }
              return [];
            }
          }
        case 'ci.run':
          hasRuns = true;
          switch (event.state) {
            case 'cancelled':
            case 'started':
              return [];
            case 'failed':
              return [{ detail: `#${event.pullRequest}`, kind: 'ci-failed' }];
            case 'passed':
              return [{ detail: `#${event.pullRequest}`, kind: 'ci-passed' }];
          }
        case 'commit.run':
          return commitBeats(event, whose(event.agentId), state.activity);
        case 'node.started': {
          const who = developerName(state, event.developer);
          const skill = SkillBeats.get(event.name);
          if (skill !== undefined) {
            return [
              {
                detail: `${who} ${skill.text} ${targetOf(event.label ?? '')}`.trimEnd(),
                kind: skill.kind,
              },
            ];
          }
          if (isBuilder(event.name)) {
            notes(event.developer, { isUnderWay: true });
          }
          return isBuilder(event.name) && awaiting.delete(event.developer)
            ? [{ detail: `${who}: ${event.name} on ${event.label ?? ''}`, kind: 'agents-start' }]
            : [];
        }
        case 'node.state': {
          const node = lookup(state.tree.nodes, event.id);
          // A planning skill's plan is told by the conversation it is shown in.
          switch (node?.kind) {
            case 'agent':
            case 'skill':
            case 'step':
            case undefined:
              return [];
            case 'session':
              return event.detail === PlanWaits
                ? [
                    planBeat(
                      event.id,
                      node.developer,
                      developerName(state, node.developer),
                      `the plan on the draft pull request, ${node.name}`,
                    ),
                  ]
                : [];
          }
        }
        case 'pr.state':
          if (!event.merged) {
            opened.add(event.pullRequest);
            return [];
          }
          // A live run opens on the board as it stands, with what was merged before it.
          if (!opened.has(event.pullRequest) || merged.has(event.pullRequest)) {
            return [];
          }
          merged.add(event.pullRequest);
          return [{ detail: `#${event.pullRequest} ${event.title}`, kind: 'merge' }];
        case 'review.posted':
          // A live board can open with the reviews of pull requests closed before the run.
          return lookup(state.pullRequests, event.pullRequest) === undefined
            ? []
            : [
                {
                  detail: [
                    developerName(state, event.reviewer),
                    Verdicts[event.verdict],
                    `on #${event.pullRequest}`,
                  ].join(' '),
                  kind: 'review-posted',
                },
              ];
        case 'stop.run':
          switch (event.state) {
            case 'held':
              return [
                {
                  detail: `${whose(event.agentId)}: ${plural(event.findings, 'finding')} to settle`,
                  kind: 'stop-held',
                },
              ];
            case 'passed':
            case 'started':
              return [];
          }
        case 'agent.activity':
        case 'agent.finished':
        case 'agent.launched':
        case 'agent.moved':
        case 'agent.progress':
        case 'agent.said':
        case 'caption':
        case 'chat.answered':
        case 'chat.question':
        case 'ci.job':
        case 'ci.step':
        case 'decision':
        case 'developer.joined':
        case 'developer.left':
        case 'finding.dismissed':
        case 'finding.fixed':
        case 'finding.raised':
        case 'fix.applied':
        case 'gate.advised':
        case 'gate.held':
        case 'gate.released':
        case 'guard':
        case 'human.input':
        case 'issue.state':
        case 'judge.run':
        case 'ledger':
        case 'metrics':
        case 'node.ended':
        case 'node.rules':
        case 'node.step':
        case 'owed.changed':
        case 'pr.stage':
        case 'prose.deferred':
        case 'rule.read':
        case 'run.finished':
        case 'run.paused':
        case 'run.started':
        case 'session.state':
        case 'thread.replied':
        case 'unattended':
          return [];
      }
    });
  };
};
