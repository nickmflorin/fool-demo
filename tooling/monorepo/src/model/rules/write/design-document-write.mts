import { FileWrite } from '@tooling/lib/claude-hooks';
import type { FencedBlock } from '@tooling/lib/markdown';
import { fencedBlocks, FenceLineKind, fenceLineKindsOf } from '@tooling/lib/markdown';

import type { FileTree } from '../../../markdown/index.mts';

import { DesignUnit } from '../../../config/rules.mts';
import { fileTreesOf } from '../../../markdown/index.mts';
import { sequenceRunsOf } from '../../../source/index.mts';
import { Lazy, Model } from '../../base/index.mts';

/**
 * Defines the write a {@link DesignDocumentWrite} classifies.
 */
export interface DesignDocumentWriteSource {
  /**
   * The file's text before the write, or undefined for a file that does not exist yet.
   */
  readonly before: string | undefined;
  readonly input: unknown;
}

interface LinePair {
  readonly after: readonly string[];
  readonly before: readonly string[];
}

interface LineChanges {
  readonly added: readonly number[];
  readonly removed: readonly number[];
}

interface NumberedLine {
  readonly index: number;
  readonly text: string;
}

interface Line {
  readonly start: number;
  readonly text: string;
}

interface FenceLineStep {
  readonly fenced: boolean;
  readonly opens: number;
}

const UntaggedTag = '';

const PlainTextTags = new Set(['plaintext', 'text', 'txt']);

const FenceLineSteps = {
  [FenceLineKind.Closing]: { fenced: true, opens: 0 },
  [FenceLineKind.Inside]: { fenced: true, opens: 0 },
  [FenceLineKind.None]: { fenced: false, opens: 0 },
  [FenceLineKind.Opening]: { fenced: true, opens: 1 },
} as const satisfies Record<FenceLineKind, FenceLineStep>;

const numberedLinesOf = (lines: readonly string[]): NumberedLine[] =>
  lines.map((text, index) => ({ index, text }));

const changedLinesOf = ({ after, before }: LinePair): LineChanges => {
  const gaps = sequenceRunsOf(
    { after: numberedLinesOf(after), before: numberedLinesOf(before) },
    { keyOf: line => line.text },
  ).flatMap(run => (run.kind === 'gap' ? [run] : []));
  return {
    added: gaps.flatMap(gap => gap.added.map(line => line.index)),
    removed: gaps.flatMap(gap => gap.removed.map(line => line.index)),
  };
};

const blockUnitOf = ({ code, tag }: Pick<FencedBlock, 'code' | 'tag'>): DesignUnit => {
  if (tag !== UntaggedTag && !PlainTextTags.has(tag)) {
    return DesignUnit.CodeBlock;
  }
  if (fileTreesOf(code).length > 0) {
    return DesignUnit.Tree;
  }
  return tag === UntaggedTag ? DesignUnit.CodeBlock : DesignUnit.Prose;
};

const fencedUnitsOf = (text: string): (DesignUnit | null)[] => {
  const blockUnits = fencedBlocks(text).map(blockUnitOf);
  let opened = 0;
  return fenceLineKindsOf(text).map((kind, index) => {
    const { fenced, opens } = FenceLineSteps[kind];
    opened += opens;
    if (!fenced) {
      return null;
    }
    const unit = blockUnits.at(opened - 1);
    /* istanbul ignore next -- `fencedBlocks` and `fenceLineKindsOf` read fences with one shared
       reader, so every fenced line sits in a block and this branch cannot run. */
    if (unit === undefined) {
      throw new Error(`Line ${index + 1} sits in fenced block ${opened}, which was not found.`);
    }
    return unit;
  });
};

const linesOf = (text: string): Line[] => {
  let start = 0;
  return text.split('\n').map(line => {
    const entry = { start, text: line };
    start += line.length + 1;
    return entry;
  });
};

const openUnitOf = ({ start, text }: Line, trees: readonly FileTree[]): DesignUnit => {
  if (trees.some(tree => tree.start <= start && start <= tree.end)) {
    return DesignUnit.Tree;
  }
  const trimmed = text.trim();
  return trimmed.startsWith('|') ? DesignUnit.Table : DesignUnit.Prose;
};

const lineUnitsOf = (text: string): (DesignUnit | null)[] => {
  const fenced = fencedUnitsOf(text);
  const trees = fileTreesOf(text);
  return linesOf(text).map((line, index) => {
    if (line.text.trim() === '') {
      return null;
    }
    return fenced.at(index) ?? openUnitOf(line, trees);
  });
};

/**
 * Resolves which units of a design document a write changes, and which of a document's fenced
 * blocks hold code.
 */
export class DesignDocumentWrite extends Model<DesignDocumentWriteSource> {
  readonly #units = new Lazy((): ReadonlySet<DesignUnit> => {
    const { before, input } = this.raw;
    const after = new FileWrite(input).textAfter(before ?? '');
    const { added, removed } = changedLinesOf({
      after: after.split('\n'),
      before: before === undefined ? [] : before.split('\n'),
    });
    const afterUnits = lineUnitsOf(after);
    const beforeUnits = lineUnitsOf(before ?? '');
    return new Set([
      ...added.flatMap(index => afterUnits.at(index) ?? []),
      ...removed.flatMap(index => beforeUnits.at(index) ?? []),
    ]);
  });

  private constructor(source: DesignDocumentWriteSource) {
    super(source);
  }

  /**
   * The units of every line the write adds or removes, a moved or reflowed line included.
   */
  public get units(): ReadonlySet<DesignUnit> {
    return this.#units.value;
  }

  /**
   * Lists the fenced blocks of a document that hold code, leaving out a file tree and a plain-text
   * block of prose.
   */
  public static codeBlocksIn(document: string): FencedBlock[] {
    return fencedBlocks(document).flatMap(block => {
      const isCode = blockUnitOf(block) === DesignUnit.CodeBlock;
      return isCode ? [block] : [];
    });
  }

  public static of(source: DesignDocumentWriteSource): DesignDocumentWrite {
    return new DesignDocumentWrite(source);
  }
}
