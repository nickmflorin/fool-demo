/**
 * Derives the dashboard's code-generation events (`code.written`, `finding.raised`,
 * `finding.fixed`, and `check.run` with its `stage` and `file`) from what each stage of the
 * machinery said, and keeps the session's ledger of open findings and planted defects current.
 *
 * Each function takes the ledger and returns the events with the ledger after them; none of them
 * touches the disk except through the `read` it is handed.
 */
import { basename } from 'node:path';

import type { FindingTool, FixedBy, Stage } from './catalogue.mts';
import type { ParsedFinding } from './findings.mts';
import type { Ledger, LedgerFinding, LedgerInjection } from './ledger.mts';

import { defectNamed } from './catalogue.mts';
import { parseCheckOutput } from './findings.mts';

export type CheckName = 'format' | 'lint' | 'rules' | 'spelling' | 'tests' | 'types';

export type CodeEvent =
  | {
      readonly agentId: null | string;
      readonly by: FixedBy;
      readonly id: string;
      readonly injected: boolean;
      readonly kind: 'finding.fixed';
      readonly stage: Exclude<Stage, 'write-gate'>;
    }
  | {
      readonly agentId: null | string;
      readonly check: CheckName;
      readonly detail?: string;
      readonly file?: string;
      readonly kind: 'check.run';
      readonly pullRequest: null;
      readonly stage: Stage;
      readonly state: 'failed' | 'passed' | 'started';
    }
  | {
      readonly agentId: null | string;
      readonly defect?: string;
      readonly file: string;
      readonly id: string;
      readonly injected: boolean;
      readonly kind: 'finding.raised';
      readonly line: number;
      readonly message: string;
      readonly rule: string;
      readonly severity: 'error' | 'warning';
      readonly stage: Stage;
      readonly tool: FindingTool;
    }
  | {
      readonly agentId: null | string;
      readonly file: string;
      readonly kind: 'code.written';
      readonly lines: number;
      readonly stage: 'held' | 'written';
      readonly tool: 'Edit' | 'Write';
    };

export interface Derived {
  readonly events: readonly CodeEvent[];
  readonly ledger: Ledger;
}

/**
 * Reads a repository-relative file's text, or null where it cannot be read.
 */
export type ReadFile = (file: string) => null | string;

const CheckOfTool: Readonly<Record<FindingTool, CheckName>> = {
  cspell: 'spelling',
  eslint: 'lint',
  jsdoc: 'rules',
  prettier: 'format',
  rules: 'rules',
  tests: 'tests',
  typescript: 'types',
  validators: 'rules',
};

const NounOfTool: Readonly<Record<FindingTool, string>> = {
  cspell: 'spelling',
  eslint: 'lint',
  jsdoc: 'JSDoc',
  prettier: 'format',
  rules: 'rule',
  tests: 'test',
  typescript: 'type',
  validators: 'repository',
};

/**
 * Defines the tools each stage runs, so a finding gone from a later pass is counted as fixed only
 * where that pass would have reported it.
 */
export const ToolsAtStage: Readonly<Record<Stage, readonly FindingTool[]>> = {
  'after-write': ['prettier'],
  ci: ['prettier', 'cspell', 'eslint', 'typescript', 'tests'],
  commit: ['prettier', 'eslint', 'cspell', 'jsdoc', 'rules', 'validators'],
  push: ['typescript'],
  stop: ['prettier', 'eslint', 'cspell', 'jsdoc', 'rules'],
  'write-gate': [],
};

const fixStageOf = (stage: Stage): Exclude<Stage, 'write-gate'> =>
  stage === 'write-gate' ? 'after-write' : stage;

const injectedFindingId = (injection: LedgerInjection): string => `trouble-${injection.id}`;

const isCaughtBy = (injection: LedgerInjection, finding: ParsedFinding): boolean =>
  (injection.status === 'planted' || injection.status === 'raised') &&
  injection.file === finding.file &&
  (injection.rule === finding.rule ||
    (injection.defect === 'explicit-any' && finding.rule.includes('no-unsafe')));

/**
 * Says who removed a planted defect: the agent where its own write removed it, otherwise the fixer
 * of the check pass it vanished in (the Stop summary names no file it rewrote, so the pass is
 * credited whole), unless the defect is one only the agent can fix.
 */
const fixerOf = (injection: LedgerInjection, inCheckPass: boolean): FixedBy => {
  if (!inCheckPass || injection.by === 'agent') {
    return 'agent';
  }
  return injection.tool === 'prettier' ? 'formatter' : 'autofix';
};

/**
 * Resolves the planted defects whose text is gone from their files.
 */
const resolveInjections = (
  ledger: Ledger,
  {
    agentId,
    files,
    inCheckPass,
    read,
    stage,
  }: {
    readonly agentId: null | string;
    readonly files: null | ReadonlySet<string>;
    readonly inCheckPass: boolean;
    readonly read: ReadFile;
    readonly stage: Stage;
  },
): Derived => {
  const events: CodeEvent[] = [];
  let open = [...ledger.open];
  const injections = ledger.injections.map(injection => {
    if (
      injection.status === 'fixed' ||
      injection.status === 'withdrawn' ||
      (files !== null && !files.has(injection.file))
    ) {
      return injection;
    }
    const text = read(injection.file);
    if (text === null || text.includes(injection.marker)) {
      return injection;
    }
    const by = fixerOf(injection, inCheckPass);
    if (injection.status === 'planted' && by === 'agent') {
      return { ...injection, fixedBy: by, status: 'withdrawn' as const };
    }
    const id = injection.findingId ?? injectedFindingId(injection);
    if (injection.status === 'planted') {
      events.push({
        agentId: injection.agentId,
        defect: injection.defect,
        file: injection.file,
        id,
        injected: true,
        kind: 'finding.raised',
        line: injection.line,
        message: defectNamed(injection.defect)?.title ?? injection.defect,
        rule: injection.rule,
        severity: injection.by === 'agent' ? 'error' : 'warning',
        stage,
        tool: injection.tool,
      });
    }
    const raisedAt = open.find(finding => finding.id === id)?.stage;
    events.push({
      agentId: injection.agentId,
      by,
      id,
      injected: true,
      kind: 'finding.fixed',
      stage: fixStageOf(by === 'agent' ? (raisedAt ?? stage) : stage),
    });
    open = open.filter(finding => finding.id !== id);
    return { ...injection, fixedBy: by, status: 'fixed' as const };
  });
  return { events, ledger: { ...ledger, injections, open } };
};

/**
 * Takes one pass of the check runner at a stage: after a write, at a stop, or at a commit or a
 * push, whose text reads the same.
 */
export const checkPass = (
  ledger: Ledger,
  {
    agentId,
    files,
    read,
    stage,
    text,
  }: {
    readonly agentId: null | string;
    /**
     * The files the pass judged, or null where it judged everything the session left changed.
     */
    readonly files: null | readonly string[];
    readonly read: ReadFile;
    readonly stage: Stage;
    readonly text: string;
  },
): Derived => {
  const parsed = parseCheckOutput(text);
  const events: CodeEvent[] = [];
  const covered = files === null ? null : new Set(files);
  for (const section of parsed.sections) {
    const shown = [...new Set(section.findings.map(finding => basename(finding.file)))];
    const file = section.findings[0]?.file;
    events.push({
      agentId,
      check: CheckOfTool[section.tool],
      detail:
        `${String(section.count)} ${NounOfTool[section.tool]} finding(s)` +
        (shown.length === 0 ? '' : ` in ${shown.join(', ')}`),
      ...(file === undefined ? {} : { file }),
      kind: 'check.run',
      pullRequest: null,
      stage,
      state: 'failed',
    });
  }
  const rewrote = new Map<string, Set<string>>();
  for (const { file, label } of parsed.rewrote) {
    rewrote.set(file, (rewrote.get(file) ?? new Set()).add(label));
    events.push({
      agentId,
      check: label === 'prettier' ? 'format' : 'lint',
      detail: `${label} rewrote ${basename(file)}`,
      file,
      kind: 'check.run',
      pullRequest: null,
      stage,
      state: 'passed',
    });
  }
  if (parsed.sections.length === 0 && parsed.rewrote.length === 0) {
    const file = files?.length === 1 ? files[0] : undefined;
    events.push({
      agentId,
      check: stage === 'after-write' ? 'format' : stage === 'push' ? 'types' : 'lint',
      detail: `${stage} checks clean`,
      ...(file === undefined ? {} : { file }),
      kind: 'check.run',
      pullRequest: null,
      stage,
      state: 'passed',
    });
  }

  let injections = [...ledger.injections];
  const open: LedgerFinding[] = [...ledger.open];
  const current = new Set<string>();
  for (const finding of parsed.sections.flatMap(section => section.findings)) {
    current.add(finding.id);
    if (open.some(known => known.id === finding.id)) {
      continue;
    }
    const caught = injections.find(injection => isCaughtBy(injection, finding));
    if (caught !== undefined && caught.status === 'planted' && caught.rule === finding.rule) {
      injections = injections.map(injection =>
        injection === caught
          ? { ...injection, findingId: finding.id, status: 'raised' as const }
          : injection,
      );
    }
    events.push({
      agentId,
      ...(caught === undefined ? {} : { defect: caught.defect }),
      file: finding.file,
      id: finding.id,
      injected: caught !== undefined,
      kind: 'finding.raised',
      line: finding.line,
      message: finding.message,
      rule: finding.rule,
      severity: 'error',
      stage,
      tool: finding.tool,
    });
    open.push({
      agentId,
      file: finding.file,
      id: finding.id,
      injected: caught !== undefined,
      stage,
      tool: finding.tool,
    });
  }

  const resolved = resolveInjections(
    { ...ledger, injections, open },
    { agentId, files: covered, inCheckPass: true, read, stage },
  );
  events.push(...resolved.events);

  const ranTools = new Set(ToolsAtStage[stage]);
  const judged = (file: string): boolean =>
    covered === null || covered.has(file) || parsed.rewrote.some(entry => entry.file === file);
  const stillOpen: LedgerFinding[] = [];
  for (const finding of resolved.ledger.open) {
    if (current.has(finding.id) || !ranTools.has(finding.tool) || !judged(finding.file)) {
      stillOpen.push(finding);
      continue;
    }
    const fixedInjection = resolved.ledger.injections.find(
      injection => injection.findingId === finding.id && injection.status === 'fixed',
    );
    if (fixedInjection !== undefined) {
      continue;
    }
    events.push({
      agentId: finding.agentId,
      by: rewrote.has(finding.file) && finding.tool === 'prettier' ? 'formatter' : 'agent',
      id: finding.id,
      injected: finding.injected,
      kind: 'finding.fixed',
      stage: fixStageOf(finding.stage),
    });
  }
  const injectionsAfter = resolved.ledger.injections.map(injection =>
    injection.status === 'raised' &&
    injection.findingId !== null &&
    !stillOpen.some(finding => finding.id === injection.findingId) &&
    !current.has(injection.findingId)
      ? { ...injection, fixedBy: 'agent' as const, status: 'fixed' as const }
      : injection,
  );
  return { events, ledger: { ...resolved.ledger, injections: injectionsAfter, open: stillOpen } };
};

/**
 * Takes a write that landed: the event for the write, and the planted defects the agent's own edit
 * removed before any check ran.
 */
export const written = (
  ledger: Ledger,
  {
    agentId,
    file,
    lines,
    read,
    tool,
  }: {
    readonly agentId: null | string;
    readonly file: string;
    readonly lines: number;
    readonly read: ReadFile;
    readonly tool: 'Edit' | 'Write';
  },
): Derived => {
  const resolved = resolveInjections(ledger, {
    agentId,
    files: new Set([file]),
    inCheckPass: false,
    read,
    stage: 'after-write',
  });
  return {
    events: [
      { agentId, file, kind: 'code.written', lines, stage: 'written', tool },
      ...resolved.events,
    ],
    ledger: resolved.ledger,
  };
};

/**
 * Takes a write the write gate refused.
 */
export const held = ({
  agentId,
  file,
  lines,
  rules,
  tool,
}: {
  readonly agentId: null | string;
  readonly file: string;
  readonly lines: number;
  readonly rules: number;
  readonly tool: 'Edit' | 'Write';
}): readonly CodeEvent[] => [
  { agentId, file, kind: 'code.written', lines, stage: 'held', tool },
  {
    agentId,
    check: 'rules',
    detail: `write held until ${String(rules)} rule(s) are read`,
    file,
    kind: 'check.run',
    pullRequest: null,
    stage: 'write-gate',
    state: 'failed',
  },
];

/**
 * Takes a `git commit` or a `git push` the agent ran, from its output and whether it failed.
 */
export const gitPass = (
  ledger: Ledger,
  {
    agentId,
    committed,
    failed,
    read,
    stage,
    text,
  }: {
    readonly agentId: null | string;
    /**
     * The files the commit carried, where it landed.
     */
    readonly committed: null | readonly string[];
    readonly failed: boolean;
    readonly read: ReadFile;
    readonly stage: 'commit' | 'push';
    readonly text: string;
  },
): Derived => {
  const parsed = parseCheckOutput(text);
  const mentioned = [
    ...parsed.sections.flatMap(section => section.findings.map(finding => finding.file)),
    ...parsed.rewrote.map(entry => entry.file),
  ];
  const files = failed ? mentioned : committed;
  const pass = checkPass(ledger, { agentId, files, read, stage, text });
  const verdict: CodeEvent = {
    agentId,
    check: stage === 'push' ? 'types' : 'lint',
    detail: failed
      ? `${stage} refused${parsed.sections.length === 0 ? '' : ` on ${String(parsed.sections.reduce((total, section) => total + section.count, 0))} finding(s)`}`
      : `${stage} passed its checks`,
    kind: 'check.run',
    pullRequest: null,
    stage,
    state: failed ? 'failed' : 'passed',
  };
  const events = pass.events.filter(
    event => !(event.kind === 'check.run' && event.detail === `${stage} checks clean`),
  );
  return { events: [...events, verdict], ledger: pass.ledger };
};
