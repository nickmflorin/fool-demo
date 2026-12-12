import type { RunEventBody, Source } from '../mission-control/src/events.ts';

export type NodeKind = 'agent' | 'session' | 'skill';

export type NodeState = 'done' | 'failed' | 'held' | 'queued' | 'retrying' | 'running';

export type NodeStepKind =
  | 'check'
  | 'ci'
  | 'gate'
  | 'merge'
  | 'note'
  | 'push'
  | 'rebase'
  | 'review';

export type Model = 'haiku' | 'opus' | 'sonnet';

/**
 * Describes the work tree events of the control contract's "Work tree and the simulation
 * engine" section.
 */
export type NodeEventBody =
  | {
      depth: number;
      developer: string;
      id: string;
      kind: 'node.started';
      label?: string;
      model?: Model;
      name: string;
      node: NodeKind;
      parent: null | string;
    }
  | { detail?: string; id: string; kind: 'node.state'; state: NodeState }
  | { id: string; kind: 'node.ended'; state: 'done' | 'failed'; summary?: string }
  | { id: string; kind: 'node.rules'; topics: Record<string, number> }
  | {
      id: string;
      kind: 'node.step';
      state: 'done' | 'failed' | 'held' | 'running';
      step: NodeStepKind;
      text: string;
    };

/**
 * Defines every body the engine emits: Mission Control's existing run events and the work
 * tree events.
 */
export type SimEventBody = NodeEventBody | RunEventBody;

export type SimEvent = SimEventBody & { at: string; seq: number; source: Source };
