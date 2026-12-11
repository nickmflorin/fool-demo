/**
 * The trouble injector's and the code-event recorder's reach into a session's hooks. The recorder's
 * tap (`demo/recorder/activity-log/tap.mts`), which the hook runner hands every hook's answer to,
 * calls {@link observeHookRun} here; the activity-log hook calls {@link observeShell} for each Bash
 * call. Both return the dashboard events for the recorder to append.
 */
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';

import type { CodeEvent, ReadFile } from './codegen.mts';
import type { Ledger } from './ledger.mts';

import { isProductFile } from './catalogue.mts';
import { checkPass, gitPass, held, written } from './codegen.mts';
import { readLedger, writeLedger } from './ledger.mts';
import { decide } from './selection.mts';
import { DemoModeVariable, resolveSettings } from './settings.mts';

/**
 * Defines the hooks whose runs the tap reads.
 */
export const ObservedHooks = Object.freeze({
  CheckRunner: 'check-runner',
  /**
   * The first hook of the PostToolUse write dispatch, so the observer call after it runs before
   * `check-runner:after-edit`.
   */
  TouchedCheckout: 'record-touched-checkout',
  WriteGate: 'write-scope-reminder',
});

const WriteTools = new Set(['Edit', 'MultiEdit', 'Write']);

export interface ObservedRun {
  readonly checkoutRoot: string;
  readonly hook: string;
  readonly mainCheckoutRoot: string;
  readonly outcome: unknown;
  readonly payload: unknown;
}

export interface TapOptions {
  readonly env: Readonly<Partial<Record<string, string>>>;
  readonly now?: () => Date;
  readonly random?: () => number;
}

const fieldOf = (value: unknown, name: string): unknown =>
  typeof value === 'object' && value !== null && name in value
    ? (value as Record<string, unknown>)[name]
    : undefined;

const textOf = (value: unknown, name: string): string | undefined => {
  const found = fieldOf(value, name);
  return typeof found === 'string' ? found : undefined;
};

const lineCount = (text: string | undefined): number =>
  text === undefined || text === '' ? 0 : text.split('\n').length;

const writtenLinesOf = (input: unknown): number => {
  const content = textOf(input, 'content');
  if (content !== undefined) {
    return lineCount(content);
  }
  const edits = fieldOf(input, 'edits');
  if (Array.isArray(edits)) {
    return edits.reduce<number>((total, edit) => total + lineCount(textOf(edit, 'new_string')), 0);
  }
  return lineCount(textOf(input, 'new_string'));
};

const toolOf = (name: string | undefined): 'Edit' | 'Write' =>
  name === 'Write' ? 'Write' : 'Edit';

const relativeFileOf = (checkoutRoot: string, payload: unknown): null | string => {
  const path = textOf(fieldOf(payload, 'tool_input'), 'file_path');
  if (path === undefined || path === '') {
    return null;
  }
  const cwd = textOf(payload, 'cwd') ?? checkoutRoot;
  const absolute = isAbsolute(path) ? path : join(cwd, path);
  const inside = relative(checkoutRoot, absolute);
  return inside.startsWith('..') || isAbsolute(inside) ? null : inside;
};

const readerOf =
  (checkoutRoot: string): ReadFile =>
  file => {
    try {
      return readFileSync(join(checkoutRoot, file), 'utf8');
    } catch {
      return null;
    }
  };

const outcomeTextOf = (outcome: unknown): string =>
  textOf(outcome, 'reason') ??
  textOf(outcome, 'additionalContext') ??
  textOf(outcome, 'systemMessage') ??
  textOf(outcome, 'permissionDecisionReason') ??
  '';

/**
 * Finds the lines of the written file that an Edit or MultiEdit produced, by locating each
 * replacement text in the file; a Write produced the whole file, so it gives null.
 */
export const editedLinesOf = (payload: unknown, source: string): null | ReadonlySet<number> => {
  const input = fieldOf(payload, 'tool_input');
  const edits = fieldOf(input, 'edits');
  const replacements = [
    textOf(input, 'new_string'),
    ...(Array.isArray(edits) ? edits.map(edit => textOf(edit, 'new_string')) : []),
  ].filter((text): text is string => text !== undefined && text.trim() !== '');
  if (textOf(input, 'content') !== undefined && replacements.length === 0) {
    return null;
  }
  const lines = new Set<number>();
  for (const replacement of replacements) {
    const at = source.indexOf(replacement);
    if (at < 0) {
      continue;
    }
    const first = source.slice(0, at).split('\n').length;
    for (let offset = 0; offset < replacement.split('\n').length; offset += 1) {
      lines.add(first + offset);
    }
  }
  return lines;
};

const isDemoSession = (env: TapOptions['env']): boolean => env[DemoModeVariable] === '1';

/**
 * Plants a defect in the file a write just produced, where the session is a demo session, the
 * injector is on and the settings pick this write. It changes the file before the after-write
 * checks run, so the real machinery catches it.
 */
export const injectAfterWrite = (
  ledger: Ledger,
  run: ObservedRun & { readonly file: string },
  { env, now = () => new Date(), random = Math.random }: TapOptions,
): Ledger => {
  if (!isDemoSession(env) || !isProductFile(run.file)) {
    return ledger;
  }
  const toolUseId = textOf(run.payload, 'tool_use_id') ?? null;
  if (toolUseId !== null && ledger.fired.includes(toolUseId)) {
    return ledger;
  }
  const settings = resolveSettings(run.mainCheckoutRoot);
  if (!settings.enabled) {
    return ledger;
  }
  const agentId = textOf(run.payload, 'agent_id') ?? null;
  const agentKey = agentId ?? 'lead';
  const write = ledger.writes[agentKey] ?? 1;
  const counted: Ledger = {
    ...ledger,
    fired: toolUseId === null ? ledger.fired : [...ledger.fired, toolUseId],
  };
  const path = join(run.checkoutRoot, run.file);
  let source: string;
  try {
    source = readFileSync(path, 'utf8');
  } catch {
    return counted;
  }
  const decision = decide(
    source,
    {
      agentKey,
      agentType: textOf(run.payload, 'agent_type') ?? 'lead',
      file: run.file,
      lines: editedLinesOf(run.payload, source),
      write,
    },
    { ledger: counted, random, settings },
  );
  if (decision === null) {
    return counted;
  }
  writeFileSync(path, decision.injection.source);
  const { defect, injection } = decision;
  return {
    ...counted,
    injections: [
      ...counted.injections,
      {
        agentId,
        at: now().toISOString(),
        by: defect.by,
        defect: defect.id,
        file: run.file,
        findingId: null,
        fixedBy: null,
        id: randomUUID().slice(0, 8),
        line: injection.line,
        marker: injection.marker,
        rule: defect.rule,
        stage: defect.stage,
        status: 'planted',
        tool: defect.tool,
        toolUseId,
      },
    ],
  };
};

/**
 * Reads one hook's run: plants a defect after a write where the injector is on, and returns the
 * code-generation events the run stands for.
 */
export const observeHookRun = (run: ObservedRun, options: TapOptions): readonly CodeEvent[] => {
  const { checkoutRoot, hook, mainCheckoutRoot, outcome, payload } = run;
  const session = textOf(payload, 'session_id');
  const event = textOf(payload, 'hook_event_name');
  const toolName = textOf(payload, 'tool_name');
  if (session === undefined || session === '') {
    return [];
  }
  const agentId = textOf(payload, 'agent_id') ?? null;
  const read = readerOf(checkoutRoot);

  if (hook === ObservedHooks.WriteGate && event === 'PreToolUse') {
    const file = relativeFileOf(checkoutRoot, payload);
    if (file === null || textOf(outcome, 'permissionDecision') !== 'deny') {
      return [];
    }
    const reason = outcomeTextOf(outcome);
    const rules = new Set(reason.match(/\.rule-library\/[\w./-]+\.md/g) ?? []).size;
    return held({
      agentId,
      file,
      lines: writtenLinesOf(fieldOf(payload, 'tool_input')),
      rules: Math.max(rules, 1),
      tool: toolOf(toolName),
    });
  }

  if (hook === ObservedHooks.TouchedCheckout && event === 'PostToolUse') {
    const file = relativeFileOf(checkoutRoot, payload);
    if (file === null || toolName === undefined || !WriteTools.has(toolName)) {
      return [];
    }
    const stored = readLedger(mainCheckoutRoot, session);
    const agentKey = agentId ?? 'lead';
    const before: Ledger = isProductFile(file)
      ? { ...stored, writes: { ...stored.writes, [agentKey]: (stored.writes[agentKey] ?? 0) + 1 } }
      : stored;
    const derived = written(before, {
      agentId,
      file,
      lines: writtenLinesOf(fieldOf(payload, 'tool_input')),
      read,
      tool: toolOf(toolName),
    });
    const after = injectAfterWrite(derived.ledger, { ...run, file }, options);
    writeLedger(mainCheckoutRoot, after);
    return derived.events;
  }

  if (hook === ObservedHooks.CheckRunner) {
    const ledger = readLedger(mainCheckoutRoot, session);
    if (event === 'PostToolUse') {
      const file = relativeFileOf(checkoutRoot, payload);
      if (file === null) {
        return [];
      }
      const derived = checkPass(ledger, {
        agentId,
        files: [file],
        read,
        stage: 'after-write',
        text: outcomeTextOf(outcome),
      });
      writeLedger(mainCheckoutRoot, derived.ledger);
      return derived.events;
    }
    if (event === 'Stop' || event === 'SubagentStop') {
      const text = outcomeTextOf(outcome);
      const quiet =
        text === '' &&
        derived0(ledger) === 0 &&
        Object.values(ledger.writes).every(count => count === 0);
      if (quiet) {
        return [];
      }
      const derived = checkPass(ledger, { agentId, files: null, read, stage: 'stop', text });
      writeLedger(mainCheckoutRoot, derived.ledger);
      return derived.events;
    }
  }
  return [];
};

const derived0 = (ledger: Ledger): number =>
  ledger.open.length +
  ledger.injections.filter(
    injection => injection.status === 'planted' || injection.status === 'raised',
  ).length;

const CommitCommand = /(^|[;&|(]\s*|\s)git\s+(?:-[Cc]\s+\S+\s+)*commit\b/;
const PushCommand = /(^|[;&|(]\s*|\s)git\s+(?:-[Cc]\s+\S+\s+)*push\b/;

const committedFilesOf = (cwd: string): null | string[] => {
  const shown = spawnSync('git', ['show', '--name-only', '--format=', 'HEAD'], {
    cwd,
    encoding: 'utf8',
  });
  return shown.status === 0 ? shown.stdout.split('\n').filter(line => line !== '') : null;
};

/**
 * Reads one Bash call's payload: a `git commit` or a `git push` and what its hooks said.
 */
export const observeShell = (
  payload: unknown,
  {
    checkoutRoot,
    mainCheckoutRoot,
  }: { readonly checkoutRoot: string; readonly mainCheckoutRoot: string },
): readonly CodeEvent[] => {
  const event = textOf(payload, 'hook_event_name');
  const session = textOf(payload, 'session_id');
  if (
    textOf(payload, 'tool_name') !== 'Bash' ||
    (event !== 'PostToolUse' && event !== 'PostToolUseFailure') ||
    session === undefined ||
    session === ''
  ) {
    return [];
  }
  const command = textOf(fieldOf(payload, 'tool_input'), 'command') ?? '';
  const stage = CommitCommand.test(command) ? 'commit' : PushCommand.test(command) ? 'push' : null;
  if (stage === null) {
    return [];
  }
  const response = fieldOf(payload, 'tool_response');
  const text = [
    typeof response === 'string' ? response : undefined,
    textOf(response, 'stdout'),
    textOf(response, 'stderr'),
    textOf(payload, 'error'),
  ]
    .filter((part): part is string => part !== undefined)
    .join('\n');
  const failed =
    event === 'PostToolUseFailure' || /refuses the (commit|push)|^error: |fatal: /m.test(text);
  const cwd = textOf(payload, 'cwd') ?? checkoutRoot;
  const ledger = readLedger(mainCheckoutRoot, session);
  const derived = gitPass(ledger, {
    agentId: textOf(payload, 'agent_id') ?? null,
    committed: stage === 'commit' && !failed ? committedFilesOf(cwd) : null,
    failed,
    read: readerOf(checkoutRoot),
    stage,
    text,
  });
  writeLedger(mainCheckoutRoot, derived.ledger);
  return derived.events;
};
