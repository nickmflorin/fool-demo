import type { RunEventBody, Source } from '../mission-control/src/events.ts';

export type { NodeKind, NodeState, NodeStepKind } from '../mission-control/src/events.ts';

export type Model = 'haiku' | 'opus' | 'sonnet';

/**
 * Defines every body the engine emits, which are Mission Control's run events, the work tree
 * events among them.
 */
export type SimEventBody =
  | RunEventBody
  | { developer: string; kind: 'chat.turn'; state: 'working' | 'yours' };

export type SimEvent = SimEventBody & { at: string; seq: number; source: Source };
