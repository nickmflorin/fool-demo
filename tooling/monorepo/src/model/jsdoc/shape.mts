import { fencedBlocks } from '@tooling/lib/markdown';

import type { JsdocBlock } from './blocks.mts';

import { TypeScriptExtensions } from '../../config/extensions.mts';
import { DeclarationKind } from '../../config/jsdoc.mts';

import { firstSentenceOf } from './blocks.mts';

/**
 * Defines the procedure the agent follows per finding.
 *
 * Every check here is a shape the vantage table fixes, so the resolution is the leaf's, and the one
 * thing a reader tends to do instead (reword a block that should not exist) is named so it is not
 * done.
 */
export const JsdocGuidance = [
  'Each finding names the shape the block breaks; the leaf that fixes it is',
  'docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/<leaf>.md, and the',
  'vantage table is docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md.',
  'A block whose only content restates the declaration is deleted rather than reworded, and a',
  'component or an internal declaration carries a block only for a why from outside the',
  'repository. An em dash is rewritten as its own sentence, after a colon, or in parentheses or',
  'commas (docs/wiki/practices/documentation/prose-style.md). For more than a handful of',
  'findings, the rewriting-jsdoc skill is the procedure.',
].join('\n');

const Extensions = TypeScriptExtensions.map(extension => `.${extension}`);

/**
 * Decides whether the check reads the file: a TypeScript source outside the suites and the
 * declaration files, since a spec takes no JSDoc and a `.d.ts` is generated or vendored.
 */
export const isCheckedFile = (file: string): boolean =>
  Extensions.some(extension => file.endsWith(extension)) &&
  !file.endsWith('.d.ts') &&
  !/(?:^|\/)tests?\/|\.(?:test|spec)\.[cm]?tsx?$/.test(file);

const CaptionOpener =
  /^(?:The|A|An|One|Each|Every|Some|Any|All|No|Its|Their|This|These|Those|That|It|They|Whether|Where|What|Which|When|How|Why|Who)\b/;

const RoleClassifier =
  /^(?:A hook that|A type guard that|A type assertion that|A callback invoked|An extension of|An \{@link \w+\} that|Thrown when)\b/;

const MemberVerbOpener =
  /^(?:Holds|Identifies|Records|Names|Indicates|Represents|Marks|Stores|Contains|Specifies|Renders|Returns|Sets|Gets|Handles|Describes|Publishes)\b/;

const GetterDeclaration = /^(?:\w+\s+)*get\b/;

const DefinesOpener = /^Defines\b/;

const ComponentOpener = /^(?:Renders\b|A component that \w)/;

const InstantOpener = /^When\b/;

const RecordTypeOpener = /^(?:Defines|Describes)\b/;

const EmDash = String.fromCodePoint(0x2014);

const LinkingOpener =
  /^(?:So|Because|Since|Therefore|Thus|Hence|Otherwise|Instead|Then|Without|That|This|These|Those|It|Its|They|Their|Such|Both|Each|The same|Where|When|But|And|Yet|Still)\b/;

const LinkingWord = /\b(?:therefore|thus|hence|as a result)\b/i;

const SentenceEnd = /[.!?](?=\s+[A-Z`])/g;

const Abbreviation = /\b(?:e\.g|i\.e|vs)\.$/i;

const NonNewline = /[^\n]/g;

const ParagraphRun = /[^\n]*\S[^\n]*(?:\n[^\n]*\S[^\n]*)*/g;

const ListOrTableLine = /^\s*(?:\d+\.\s|[-*]\s|\|)/m;

const Whitespace = /\s+/g;

const MinimumSentenceCount = 3;

const UnlinkedParagraphAdvice =
  'none following from the one before; first delete each sentence a reader learns from the ' +
  'repository (only a why from outside it stays), then make what survives one flowing paragraph, ' +
  "or a lead-in ending in a colon with a numbered list (content.md, 'A Discrete Set Inside a " +
  "Block Is a List or a Table')";

interface BodyParagraph {
  readonly line: number;
  readonly prose: string;
}

const fenceEndOf = (text: string, { end }: { readonly end: number }): number => {
  if (end >= text.length) {
    return text.length;
  }
  return `${text}\n`.indexOf('\n', end + 1);
};

const withoutFences = (text: string): string => {
  let result = '';
  let cursor = 0;
  for (const block of fencedBlocks(text)) {
    const openingStart = text.lastIndexOf('\n', block.start - 2) + 1;
    const stop = fenceEndOf(text, block);
    result += text.slice(cursor, openingStart);
    result += text.slice(openingStart, stop).replace(NonNewline, '');
    cursor = stop;
  }
  return result + text.slice(cursor);
};

const bodyParagraphsOf = (block: JsdocBlock): BodyParagraph[] => {
  const tagIndex = block.text.findIndex(line => line.startsWith('@'));
  const body = withoutFences(
    (tagIndex === -1 ? block.text : block.text.slice(0, tagIndex)).join('\n'),
  );
  return [...body.matchAll(ParagraphRun)]
    .map(match => ({
      line: block.line + body.slice(0, match.index).split('\n').length - 1,
      prose: match[0],
    }))
    .slice(1);
};

const isQuotedAt = (prose: string, end: number): boolean =>
  prose.slice(0, end).split('`').length % 2 === 0;

const sentencesOf = (prose: string): string[] => {
  const ends = [...prose.matchAll(SentenceEnd)]
    .map(match => match.index + 1)
    .filter(end => !isQuotedAt(prose, end) && !Abbreviation.test(prose.slice(0, end)));
  return [0, ...ends]
    .map((start, position) => prose.slice(start, ends.at(position) ?? prose.length).trim())
    .filter(sentence => sentence !== '');
};

const linksBack = (sentence: string): boolean =>
  LinkingOpener.test(sentence) || LinkingWord.test(sentence);

const unlinkedParagraphFindings = (block: JsdocBlock): string[] =>
  bodyParagraphsOf(block)
    .filter(paragraph => !ListOrTableLine.test(paragraph.prose))
    .map(paragraph => ({
      line: paragraph.line,
      sentences: sentencesOf(paragraph.prose.replace(Whitespace, ' ').trim()),
    }))
    .filter(
      ({ sentences }) =>
        sentences.length >= MinimumSentenceCount && !sentences.slice(1).some(linksBack),
    )
    .map(({ line, sentences }) =>
      [
        `a paragraph of ${String(sentences.length)} sentences at line ${String(line)}`,
        UnlinkedParagraphAdvice,
      ].join(', '),
    );

const openingFindings = (block: JsdocBlock, sentence: string): string[] => {
  const opensOnVerb = MemberVerbOpener.test(sentence) || DefinesOpener.test(sentence);
  switch (block.kind) {
    case DeclarationKind.Accessor:
      if (GetterDeclaration.test(block.declaration)) {
        return opensOnVerb
          ? ['a getter opens on a noun phrase naming the value it reads as, never a verb']
          : [];
      }
      return opensOnVerb
        ? ['a setter opens on a noun phrase naming what supplying it settles, never a verb']
        : [];
    case DeclarationKind.Class:
    case DeclarationKind.Function:
    case DeclarationKind.Hook:
    case DeclarationKind.Method:
      return CaptionOpener.test(sentence) && !RoleClassifier.test(sentence)
        ? [
            'a function, a method or a class opens on a predicate whose subject is the ' +
              'declaration (`Loads…`, `Resolves…`, `Owns…`), not on a caption, a question or a ' +
              'pronoun',
          ]
        : [];
    case DeclarationKind.Component:
      return ComponentOpener.test(sentence)
        ? []
        : ['a component opens on `Renders…` or `A component that …`'];
    case DeclarationKind.Constant:
    case DeclarationKind.Local:
      return DefinesOpener.test(sentence) ? [] : ['a constant opens on `Defines…`'];
    case DeclarationKind.Enum:
      return DefinesOpener.test(sentence) ? [] : ['a type opens on `Defines…`'];
    case DeclarationKind.EnumMember:
    case DeclarationKind.Member: {
      if (MemberVerbOpener.test(sentence)) {
        return ["a member opens on a noun phrase naming what the value is, never an agent's verb"];
      }
      if (InstantOpener.test(sentence)) {
        return ['a member naming an instant opens on `The instant…`, not `When…`'];
      }
      if (DefinesOpener.test(sentence)) {
        return ['a member opens on a noun phrase, whoever supplies it, never `Defines…`'];
      }
      return [];
    }
    case DeclarationKind.File:
    case DeclarationKind.Unknown:
    case DeclarationKind.UtilityType:
      return [];
    case DeclarationKind.RecordType:
      return RecordTypeOpener.test(sentence)
        ? []
        : [
            'a record type opens on `Defines…`, or `Describes…` for a shape mirroring something ' +
              'outside the code',
          ];
    case DeclarationKind.Type:
      return RecordTypeOpener.test(sentence)
        ? []
        : [
            'a type opens on `Defines…`, or `Describes…` for a shape mirroring something outside ' +
              'the code',
          ];
  }
};

const tagFindings = (block: JsdocBlock): string[] => {
  const findings: string[] = [];
  const documentsSignature = block.tags.some(tag => tag === 'param' || tag === 'returns');
  if (block.kind === DeclarationKind.Component && documentsSignature) {
    findings.push('a component takes no @param or @returns; its props are documented individually');
  }
  if (
    (block.kind === DeclarationKind.Member || block.kind === DeclarationKind.EnumMember) &&
    documentsSignature
  ) {
    findings.push('a member takes no @param or @returns; the type is the signature');
  }
  if (block.tags.includes('property')) {
    findings.push('@property is disallowed; members are documented on the members');
  }
  if (block.tags.includes('description')) {
    findings.push('the description lives in the body, never behind @description');
  }
  return findings;
};

/**
 * Lists what a block gets wrong about its shape, by the leaf its declaration kind selects.
 *
 * @param {JsdocBlock} block The block and its declaration kind.
 *
 * @returns {string[]} One message per defect; empty for a block that fits its vantage.
 */
export const shapeFindingsOf = (block: JsdocBlock): string[] => {
  const findings: string[] = [];
  const sentence = firstSentenceOf(block);
  if (block.isSingleLine && !block.text.some(line => /^@type\b/.test(line))) {
    findings.push('a block is always multi-line; the one exception is an inline `@type` cast');
  }
  if (sentence !== '') {
    findings.push(...openingFindings(block, sentence));
  }
  if (block.text.some(line => line.includes(EmDash))) {
    findings.push(
      'an em dash; write the clause as its own sentence, after a colon, or in parentheses or ' +
        'commas',
    );
  }
  findings.push(...unlinkedParagraphFindings(block));
  findings.push(...tagFindings(block));
  return findings;
};
