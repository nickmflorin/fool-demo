import { linesPresentIn } from '@tooling/github/git';

const SubstantiveLength = 20;

const NewLineShare = 0.1;

const PunctuationOnly = /^[^A-Za-z0-9]*$/;

const ImportLine = /^(?:import\b[^=]*\bfrom\s|import\s*['"]|export\b[^=]*\bfrom\s|\}\s*from\s)/;

const ListedName = /^(?:type\s+)?[A-Za-z_$][\w$]*(?:\s+as\s+[A-Za-z_$][\w$]*)?,$/;

const hasSetAsideLines = (text: string): boolean =>
  text
    .split('\n')
    .map(line => line.trim())
    .some(line => ImportLine.test(line) || ListedName.test(line));

const codeLinesOf = (text: string): string[] => [
  ...new Set(
    text
      .split('\n')
      .map(line => line.trim())
      .filter(
        line => !PunctuationOnly.test(line) && !ImportLine.test(line) && !ListedName.test(line),
      ),
  ),
];

/**
 * Reports whether the text a write adds is carried from code the checkout already holds: moved or
 * split rather than written.
 *
 * Every rule that gates a write governs what is new in it, and a write that moves or splits a file
 * adds nothing the rules have not already passed.
 *
 * Text is not carried in three cases:
 *
 * 1. It has no line of twenty characters or more, because a short line recurs in every file and
 *    finding it elsewhere says nothing about where it came from
 * 2. It is import, re-export and listed-name lines alone, because a new barrel or a new import is a
 *    decision the rules govern, where a moved import rides with the code it serves
 * 3. The search fails or times out, so the write is held as it would be without this test.
 *
 * @param {string} added The text the write adds.
 * @param {string} root The checkout the file sits in, whose working tree is searched.
 * @param {string} excludePath
 *   The file the write is to, left out of the search so text the write keeps from itself is not
 *   read as moved.
 */
export const isCarriedText = (added: string, root: string, excludePath: string): boolean => {
  const codeLines = codeLinesOf(added);
  if (codeLines.length === 0) {
    return !hasSetAsideLines(added);
  }
  const lines = codeLines.filter(line => line.length >= SubstantiveLength);
  if (lines.length === 0) {
    return false;
  }
  const found = linesPresentIn(root, lines, { exclude: excludePath });
  return lines.filter(line => !found.has(line)).length <= Math.floor(lines.length * NewLineShare);
};
