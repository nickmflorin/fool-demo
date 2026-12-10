import { FenceLineKind, fenceLineKindsOf } from '@tooling/lib/markdown';
import type { PositiveLabel } from '@tooling/monorepo/config/wiki';
import { OffSetLabel, OffSetLabels, PositiveLabels } from '@tooling/monorepo/config/wiki';

/**
 * Defines a positive verdict on a code example that no `Disallowed` example answers.
 */
export interface UnpairedVerdict {
  readonly label: PositiveLabel;
  /**
   * The 1-based line of the document the label sits on.
   */
  readonly line: number;
}

/**
 * Defines a verdict on a code example written with a label word outside the set.
 */
export interface OffSetVerdict {
  readonly label: OffSetLabel;
  /**
   * The 1-based line of the document the label sits on.
   */
  readonly line: number;
  /**
   * The label in the set that replaces it.
   */
  readonly replacement: (typeof OffSetLabels)[OffSetLabel];
}

interface Verdict {
  readonly label: string;
  readonly line: number;
}

interface ExampleBlock {
  readonly section: number;
  readonly verdicts: readonly Verdict[];
}

const Heading = /^#{1,6}\s/;

const LabelWords = [...PositiveLabels, 'Disallowed', 'Error', ...Object.values(OffSetLabel)];

const LabelLine = new RegExp(
  String.raw`^\s*(?:\/\/|\{\/\*+|\/\*+|\*|#|--|<!--)?\s*(?<label>${LabelWords.join('|')})` +
    String.raw`(?:(?:,| —) [^:\n]{0,80}| (?:by|in|where)\b[^:\n]{0,80})?:`,
);

const isPositiveLabel = (value: string): value is PositiveLabel =>
  PositiveLabels.some(label => label === value);

const isOffSetLabel = (value: string): value is OffSetLabel =>
  Object.values(OffSetLabel).some(label => label === value);

const blocksOf = (markdown: string): readonly ExampleBlock[] => {
  const lines = markdown.split('\n');
  const kinds = fenceLineKindsOf(markdown);
  return [...lines.keys()]
    .filter(index => kinds.at(index) === FenceLineKind.Opening)
    .map(opener => {
      const closer = kinds.findIndex(
        (kind, index) => index > opener && kind !== FenceLineKind.Inside,
      );
      return {
        section: lines
          .slice(0, opener)
          .filter((line, index) => kinds.at(index) === FenceLineKind.None && Heading.test(line))
          .length,
        verdicts: lines
          .slice(opener + 1, closer === -1 ? lines.length : closer)
          .flatMap((line, offset) => {
            const label = LabelLine.exec(line)?.groups?.label;
            return label === undefined ? [] : [{ label, line: opener + 2 + offset }];
          }),
      };
    });
};

const unpairedIn = (block: ExampleBlock): readonly UnpairedVerdict[] =>
  block.verdicts.flatMap(verdict =>
    isPositiveLabel(verdict.label) ? [{ label: verdict.label, line: verdict.line }] : [],
  );

/**
 * Finds every positive verdict in a document that no `Disallowed` example answers, in its own block
 * or in the fenced block immediately before or after it under the same heading.
 *
 * A verdict is a label opening a line inside a fenced block, such as `// Correct:`, `# Preferred:`
 * or a bare `Disallowed:` in a `text` block. The label `Error:` rules nothing in or out, so it
 * neither needs a pair nor counts as one.
 *
 * @param {string} markdown The document's contents.
 *
 * @returns {readonly UnpairedVerdict[]} The unanswered verdicts, in document order.
 */
export const findUnpairedVerdicts = (markdown: string): readonly UnpairedVerdict[] => {
  const blocks = blocksOf(markdown);
  return blocks.flatMap((block, index) =>
    blocks
      .slice(Math.max(index - 1, 0), index + 2)
      .some(
        neighbor =>
          neighbor.section === block.section &&
          neighbor.verdicts.some(verdict => verdict.label === 'Disallowed'),
      )
      ? []
      : unpairedIn(block),
  );
};

/**
 * Finds every verdict in a document written with a label word outside the set, such as `Good:` or
 * `Bad:`, which the pairing reads as neither half of a pair.
 *
 * @param {string} markdown The document's contents.
 *
 * @returns {readonly OffSetVerdict[]} The verdicts to relabel, in document order.
 */
export const findOffSetVerdicts = (markdown: string): readonly OffSetVerdict[] =>
  blocksOf(markdown).flatMap(block =>
    block.verdicts.flatMap(({ label, line }) =>
      isOffSetLabel(label) ? [{ label, line, replacement: OffSetLabels[label] }] : [],
    ),
  );
