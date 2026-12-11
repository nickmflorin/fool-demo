/**
 * Reads the findings and the rewrites out of the check runner's text, which reads the same at
 * every stage: a `<label>: N finding(s)` header followed by one line per finding, and a
 * `check-runner rewrote [and re-staged] N file(s):` header followed by `<label>: <path>` lines.
 */
import { createHash } from 'node:crypto';

import type { FindingTool } from './catalogue.mts';

export type ReportedTool = FindingTool;

export interface ParsedFinding {
  readonly file: string;
  /**
   * Stable across passes, so a finding raised at one pass and gone at the next is the same one.
   */
  readonly id: string;
  readonly label: string;
  readonly line: number;
  readonly message: string;
  readonly rule: string;
  readonly tool: ReportedTool;
}

export interface ParsedSection {
  readonly count: number;
  readonly findings: readonly ParsedFinding[];
  readonly label: string;
  readonly tool: ReportedTool;
}

export interface ParsedCheckOutput {
  readonly refused: boolean;
  readonly rewrote: readonly { readonly file: string; readonly label: string }[];
  readonly sections: readonly ParsedSection[];
}

const Labels: Readonly<Record<string, ReportedTool>> = {
  cspell: 'cspell',
  eslint: 'eslint',
  'eslint-typed': 'eslint',
  jsdoc: 'jsdoc',
  prettier: 'prettier',
  'rule-cards': 'rules',
  'rule-diff': 'rules',
  test: 'tests',
  typecheck: 'typescript',
  validators: 'validators',
};

export const toolOfLabel = (label: string): ReportedTool | undefined => Labels[label];

const SectionHeader = /^([\w-]+): (\d+) finding\(s\)/;
const RewroteHeader = /^check-runner rewrote(?: and re-staged)? \d+ (?:local )?file\(s\):?$/;
const RewroteLine = /^([\w-]+): (\S+)$/;
const LineFinding = /^(\S+?\.[\w]+):(\d+)(?::\d+)? (.+)$/;
const RuleDiffFinding = /^(\S+?\.[\w]+): ([\w./-]+): (.+)$/;
const EslintRule = /\(([@\w/-]+)\)$/;
const ValidatorFinding = /^(?:❌ )?(\S+?\.[\w]+): (.+)$/;
const UnknownWord = /Unknown word \(([^)]+)\)/;

export const findingIdOf = (parts: {
  readonly file: string;
  readonly message: string;
  readonly rule: string;
  readonly tool: string;
}): string =>
  createHash('sha1')
    .update([parts.tool, parts.rule, parts.file, parts.message].join('\u0000'))
    .digest('hex')
    .slice(0, 12);

const findingOf = (label: string, tool: ReportedTool, text: string): null | ParsedFinding => {
  const validated = tool === 'validators' ? ValidatorFinding.exec(text.trim()) : null;
  if (validated !== null) {
    const [, file = '', message = ''] = validated;
    return {
      file,
      id: findingIdOf({ file, message, rule: label, tool }),
      label,
      line: 1,
      message,
      rule: label,
      tool,
    };
  }
  const ruled = tool === 'rules' ? RuleDiffFinding.exec(text) : null;
  if (ruled !== null) {
    const [, file = '', rule = '', message = ''] = ruled;
    return {
      file,
      id: findingIdOf({ file, message, rule, tool }),
      label,
      line: 1,
      message,
      rule,
      tool,
    };
  }
  const matched = LineFinding.exec(text);
  if (matched === null) {
    return null;
  }
  const [, file = '', line = '1', rest = ''] = matched;
  let message = rest.replace(/^- /, '');
  let rule: string = label;
  if (tool === 'eslint') {
    rule = EslintRule.exec(message)?.[1] ?? label;
    message = message.replace(EslintRule, '').trim();
  } else if (tool === 'cspell') {
    const word = UnknownWord.exec(message)?.[1];
    rule = 'unknown-word';
    message = word === undefined ? message : `Unknown word (${word})`;
  } else if (tool === 'jsdoc') {
    rule = 'jsdoc-shape';
  }
  return {
    file,
    id: findingIdOf({ file, message, rule, tool }),
    label,
    line: Number(line),
    message,
    rule,
    tool,
  };
};

/**
 * Reads the check runner's text at any stage.
 */
export const parseCheckOutput = (text: string): ParsedCheckOutput => {
  const sections: ParsedSection[] = [];
  const rewrote: { file: string; label: string }[] = [];
  let current: null | {
    count: number;
    findings: ParsedFinding[];
    label: string;
    tool: ReportedTool;
  } = null;
  let inRewrote = false;
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (RewroteHeader.test(line)) {
      inRewrote = true;
      current = null;
      continue;
    }
    if (inRewrote) {
      const rewrite = RewroteLine.exec(line);
      if (rewrite !== null && toolOfLabel(rewrite[1] ?? '') !== undefined) {
        rewrote.push({ file: rewrite[2] ?? '', label: rewrite[1] ?? '' });
        continue;
      }
      inRewrote = false;
    }
    const header = SectionHeader.exec(line);
    const headerTool = header === null ? undefined : toolOfLabel(header[1] ?? '');
    if (header !== null && headerTool !== undefined) {
      current = {
        count: Number(header[2]),
        findings: [],
        label: header[1] ?? '',
        tool: headerTool,
      };
      sections.push(current);
      continue;
    }
    if (current !== null) {
      const finding = findingOf(current.label, current.tool, line);
      if (finding !== null) {
        current.findings.push(finding);
      }
    }
  }
  return {
    refused: /refuses the (commit|push)|holds the turn on/.test(text),
    rewrote,
    sections,
  };
};
