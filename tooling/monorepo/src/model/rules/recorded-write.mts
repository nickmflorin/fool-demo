import type { RecordedWriteSource } from './schemas.mts';
import type { GateTable } from './selection/gates/index.mts';
import type { ILibraryRule } from './types.mts';
import type { CardedRules } from './write/pending-write.mts';
import type { AgentModel } from '../../config/agents.mts';
import type { ChangeSize } from '../../source/change-size.mts';

import { changeSizeOf } from '../../source/change-size.mts';
import { touchedUnitsOf } from '../../source/changes.mts';
import { Lazy } from '../base/index.mts';

import { textAfterEditsOf } from './text-after-edits.mts';
import { PendingWrite } from './write/pending-write.mts';

/**
 * Defines the text a recorded write touched, as an agent reviews it.
 */
export interface RecordedWriteSample {
  readonly context: string;
  readonly path: string;
  /**
   * The touched text a detector reads, cut at 700 characters so an agent can judge it.
   */
  readonly text: string;
  readonly tool: string;
}

/**
 * Defines the gates and the rule library a recorded write is judged against.
 */
export interface RecordedWriteHoldOptions {
  readonly gates: GateTable;
  readonly library: readonly ILibraryRule[];
}

const NothingRead = new Set<string>();
const NothingCarded: CardedRules = { has: () => false };
const SampleTextLength = 700;
const SampleMinimumLength = 40;
const WriteTool = 'Write';

interface MarkedChangesOptions {
  readonly before: string;
  readonly text: string;
  readonly touched: string;
}

const lineIndexOf = (text: string): number => {
  const { length } = text.split('\n');
  return length - 1;
};

const markedChangesOf = ({ before, text, touched }: MarkedChangesOptions): string => {
  const touchedLines = touched.split('\n');
  const textLines = text.split('\n');
  const beforeLines = before.split('\n');
  const limit = Math.min(textLines.length, beforeLines.length);
  const firstChange = textLines.findIndex((line, index) => line !== beforeLines.at(index));
  const prefix = firstChange === -1 ? limit : Math.min(firstChange, limit);
  const beforeReversed = beforeLines.toReversed();
  const lastChange = textLines
    .toReversed()
    .findIndex((line, index) => line !== beforeReversed.at(index));
  const suffix = lastChange === -1 ? limit - prefix : Math.min(lastChange, limit - prefix);
  const changedEnd = textLines.length - suffix;
  const parts = text.split(touched);
  const starts = parts
    .slice(0, -1)
    .map((_part, index) => lineIndexOf(parts.slice(0, index + 1).join(touched)));
  const startLine =
    starts.find(start => start < changedEnd && start + touchedLines.length > prefix) ??
    Math.min(...starts);
  return touchedLines
    .map((line, index) => {
      const lineIndex = startLine + index;
      return lineIndex >= prefix && lineIndex < changedEnd ? `+${line}` : ` ${line}`;
    })
    .join('\n');
};

/**
 * Owns one write recorded from a transcript: whether it can be judged, what it would be held on and
 * how much text it changed.
 */
export class RecordedWrite {
  readonly #source: RecordedWriteSource;

  public constructor(source: RecordedWriteSource) {
    this.#source = source;
  }

  /**
   * The timestamp of the write, or null where the recorded line carries none.
   */
  public get at(): null | string {
    return this.#source.at;
  }

  /**
   * How much text the write changed, or null where it has no size, as for a `Write` or a created
   * file.
   */
  public get changeSize(): ChangeSize | null {
    return changeSizeOf(this.#source.input, this.#before);
  }

  /**
   * The name of the context the write was made from: `main`, or the agent type.
   */
  public get context(): string {
    return this.#source.context;
  }

  /**
   * Whether the write can be replayed against the gate: a `Write`, or an edit whose transcript
   * recorded the file's text before it.
   *
   * Some transcripts record no original file for an edit, so the text the live gate decided from is
   * unknown, and judging the edit without it can count rules the gate never held it on.
   */
  public get isJudgeable(): boolean {
    return this.#source.tool === WriteTool || this.#source.before !== null;
  }

  public get isRetried(): boolean {
    return this.#source.isRetried;
  }

  public get isSubagent(): boolean {
    return this.#source.isSubagent;
  }

  /**
   * The tier of the model that made the write, or null where the recorded line names none.
   */
  public get model(): AgentModel | null {
    return this.#source.model;
  }

  public get repoPath(): string {
    return this.#source.repoPath;
  }

  public get sample(): null | RecordedWriteSample {
    const text = this.touchedText;
    return text === null
      ? null
      : {
          context: this.#source.context,
          path: this.#source.repoPath,
          text: text.slice(0, SampleTextLength),
          tool: this.#source.tool,
        };
  }

  /**
   * The touched text with each line prefixed `+` where the write changed it and a space where it is
   * context, or null where {@link RecordedWrite.touchedText} is null.
   */
  public get touchedDiff(): null | string {
    if (this.touchedText === null) {
      return null;
    }
    return this.#before === undefined
      ? this.touchedText
          .split('\n')
          .map(line => `+${line}`)
          .join('\n')
      : markedChangesOf({ before: this.#before, text: this.#text, touched: this.touchedText });
  }

  /**
   * The whole text the write touched, or null where too little was touched to judge.
   */
  public get touchedText(): null | string {
    const text = touchedUnitsOf(this.#text, {
      before: this.#before,
      repoPath: this.#source.repoPath,
    }).trim();
    return text.length < SampleMinimumLength ? null : text;
  }

  public get transcript(): string {
    return this.#source.transcript;
  }

  get #before(): string | undefined {
    return this.#source.before ?? undefined;
  }

  get #text(): string {
    return textAfterEditsOf(this.#source.input, this.#before ?? '');
  }

  public hasReadUnprompted(stem: string): boolean {
    return this.#source.read.includes(stem) && !this.#source.held.includes(stem);
  }

  /**
   * Lists the stems of the rules the write is held on under the given gates.
   *
   * The decision is made with nothing read and nothing carded, because one decision answers every
   * rule at once and the reads are applied in the tally. The write counts as not carried, because
   * searching today's checkout says nothing about an old write.
   */
  public heldStemsIn({ gates, library }: RecordedWriteHoldOptions): ReadonlySet<string> {
    const decision = new PendingWrite({
      before: this.#before,
      creating: this.#source.tool === WriteTool && this.#source.before === null,
      gates,
      input: this.#source.input,
      isCarried: false,
      library,
      repoPath: this.#source.repoPath,
      text: new Lazy(() => this.#text),
    }).holdDecisionIn({
      advised: NothingRead,
      advisory: undefined,
      carded: NothingCarded,
      name: this.#source.context,
      read: NothingRead,
    });
    return new Set((decision.gated ?? []).map(rule => rule.stem));
  }

  /**
   * Lists the held stems that none of the write's recorded carded, held or read stems covers.
   */
  public uncoveredOf(held: ReadonlySet<string>): readonly string[] {
    const covered = new Set([...this.#source.carded, ...this.#source.held, ...this.#source.read]);
    return [...held].filter(stem => !covered.has(stem));
  }
}
