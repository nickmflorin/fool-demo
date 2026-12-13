import { basename } from 'node:path';

import type { HeldWrite, ReportedFinding } from './hook-notices.mts';
import type { RunEventBody } from '../mission-control/src/events.ts';

import {
  adviceIn,
  commitOutcomeIn,
  deferredProseIn,
  dismissedIn,
  findingsIn,
  formattedIn,
  owedFilesIn,
  stopHoldIn,
} from './hook-notices.mts';

interface OpenFinding {
  agentId: string;
  /**
   * What it says and where, so one reported again is told once.
   */
  claim: string;
  file: string;
  /**
   * Whether the session set it aside as wrong, so it ends without being fixed.
   */
  isDismissed: boolean;
  /**
   * Whether the headless judge found it, which is what waits unseen until a stop or a commit.
   */
  isJudged: boolean;
  rule: string;
  stage: 'after-write' | 'commit' | 'stop';
}

type Body<K extends RunEventBody['kind']> = Extract<RunEventBody, { kind: K }>;

const ExcerptLines = 4;

/**
 * Checks whether a file is code, which is all the judge reads.
 */
const isCode = (file: string): boolean => /\.[cm]?[jt]sx?$/.test(file);

/**
 * Defines how many rules the judge holds a file to.
 */
const JudgedRules = 5;

/**
 * Defines which tool's findings are the headless judge's.
 */
const IsJudged = {
  cspell: false,
  eslint: false,
  jsdoc: false,
  prettier: false,
  rules: true,
  tests: false,
  typescript: false,
  validators: false,
} as const satisfies Record<ReportedFinding['tool'], boolean>;

/**
 * Defines when the judge looked at what a stop or a commit reports of it. A stop hands over what it
 * found after the writes.
 */
const JudgedStage = { commit: 'commit', stop: 'after-write' } as const;

/**
 * Returns what an edit changes: how many lines it adds and takes away, and the first few of them.
 */
export const changeOf = (
  before: string,
  after: string,
): Required<Pick<Body<'code.written'>, 'added' | 'excerpt' | 'removed'>> => {
  const old = before === '' ? [] : before.split('\n');
  const now = after === '' ? [] : after.split('\n');
  const gone = old.filter(line => !now.includes(line));
  const come = now.filter(line => !old.includes(line));
  return {
    added: come.length,
    excerpt: [
      ...gone.slice(0, ExcerptLines / 2).map(line => `-${line}`),
      ...come.map(line => `+${line}`),
    ].slice(0, ExcerptLines),
    removed: gone.length,
  };
};

/**
 * Tells what the repository's guardrails did around a live session's code, from the words its hooks
 * print: the writes they hold, what they find, the prose still owed, and the stops and commits that
 * settle it. The judge starts unseen, so only its verdicts are told.
 */
export class GuardrailView {
  #count = 0;
  readonly #developer: string;
  readonly #findings = new Map<string, OpenFinding>();
  /**
   * True where something was written since a turn's stop last passed.
   */
  #hasNewWrites = false;
  readonly #held = new Map<
    string,
    { agentId: string; file: string; id: string; write: HeldWrite }
  >();
  /**
   * How many declarations of each file owe their prose.
   */
  readonly #owed = new Map<string, number>();
  readonly #tell: (body: RunEventBody) => void;
  #validatorCount = 0;
  /**
   * The files written since the last commit, each with who wrote it last.
   */
  readonly #writers = new Map<string, string>();

  private constructor(developer: string, tell: (body: RunEventBody) => void) {
    this.#developer = developer;
    this.#tell = tell;
  }

  public static of(developer: string, tell: (body: RunEventBody) => void): GuardrailView {
    return new GuardrailView(developer, tell);
  }

  /**
   * Tells the rules a write was told of that hold nothing.
   */
  public advised(
    agentId: string,
    file: string,
    refusal: string,
    titleOf: (rule: string) => string,
  ): void {
    for (const { rules, text } of adviceIn(refusal)) {
      this.#tell({
        agentId,
        file,
        id: this.#nextId('advice'),
        kind: 'gate.advised',
        rules: rules.map(rule => ({ id: rule, title: titleOf(rule) })),
        text,
      });
    }
  }

  /**
   * Tells what an agent ended with: a stop that nothing holds any more.
   */
  public agentEnded(agentId: string, hasWritten: boolean): void {
    this.#letGo(held => held.agentId === agentId);
    if (hasWritten) {
      this.#passes(agentId, 'agent');
    }
  }

  /**
   * Tells what the hooks said to an agent as it stopped: what holds it, and the prose it owes.
   */
  public agentTold(agentId: string, text: string): void {
    this.#holds(agentId, 'agent', text);
    const owed = owedFilesIn(text);
    if (owed === null) {
      return;
    }
    for (const file of new Set(owed)) {
      this.#owed.set(file, owed.filter(entry => entry === file).length);
    }
    this.#tellOwed(agentId, 'doc-blocks');
  }

  /**
   * Tells that a commit has started, and returns what tells how it ended from what it printed.
   */
  public commits(agentId: string, isRoot: boolean): (text: string) => void {
    const files = [...this.#writers]
      .filter(([, writer]) => isRoot || writer === agentId)
      .map(([file]) => file);
    const id = this.#nextId('commit');

    const tell = (
      state: Body<'commit.run'>['state'],
      more: Partial<Pick<Body<'commit.run'>, 'findings' | 'restaged' | 'sha' | 'text'>> = {},
    ): void => {
      this.#tell({
        agentId,
        files,
        findings: 0,
        id,
        kind: 'commit.run',
        restaged: [],
        sha: null,
        state,
        ...more,
      });
    };

    tell('started');
    return text => {
      const { findings, refusal, restaged, sha } = commitOutcomeIn(text);
      if (restaged.length > 0) {
        tell('restaged', { restaged });
      }
      if (sha === null) {
        this.#raise(agentId, 'commit', findings);
        tell('refused', {
          findings: findings.length,
          ...(refusal === null ? {} : { text: refusal }),
        });
        return;
      }
      for (const file of /^rule-diff: /m.test(text) ? files.filter(isCode) : []) {
        this.#judged(agentId, file, 'commit', []);
      }
      this.#settle(isRoot ? null : agentId);
      for (const file of files) {
        this.#writers.delete(file);
        this.#owed.delete(file);
      }
      this.#tellOwed(agentId, 'doc-blocks');
      tell('committed', { sha });
    };
  }

  /**
   * Notes the findings a command dismissed. Each is told once its check lets the work through.
   */
  public dismissed(text: string): void {
    for (const { file, rule } of dismissedIn(text)) {
      for (const finding of this.#findings.values()) {
        if (finding.isJudged && finding.file === file && finding.rule === rule) {
          finding.isDismissed = true;
        }
      }
    }
  }

  /**
   * Tells what the formatter did after a write, which it says only where it changed the file.
   */
  public formatted(text: string): void {
    for (const file of formattedIn(text)) {
      this.#tell({
        agentId: this.#writers.get(file) ?? null,
        check: 'format',
        detail: 'rewritten',
        file,
        kind: 'check.run',
        pullRequest: null,
        stage: 'after-write',
        state: 'passed',
      });
    }
  }

  /**
   * Tells a write the gate holds, and returns how the conversation puts it.
   */
  public holdsWrite(
    agentId: string,
    file: string,
    write: HeldWrite,
    titleOf: (rule: string) => string,
  ): string {
    const id = this.#held.get(`${agentId}:${file}`)?.id ?? this.#nextId('hold');
    this.#held.set(`${agentId}:${file}`, { agentId, file, id, write });
    this.#tell({
      agentId,
      file,
      id,
      kind: 'gate.held',
      rules: write.rules.map(rule => ({ id: rule, title: titleOf(rule) })),
      text: write.text,
    });
    return `${String(write.count)} ${write.count === 1 ? 'rule' : 'rules'}`;
  }

  /**
   * Tells the end of a session's own turn: what holds it, or that nothing does.
   */
  public turnEnded(root: string, text: string): void {
    if (this.#holds(root, 'turn', text)) {
      return;
    }
    this.#letGo(held => held.agentId === root);
    if (this.#hasNewWrites) {
      this.#hasNewWrites = false;
      this.#passes(root, 'turn');
    }
  }

  /**
   * Tells a write refused for the prose in it, and returns whether it was.
   */
  public wasDeferred(agentId: string, file: string, refusal: string): boolean {
    const text = deferredProseIn(refusal);
    if (text === null) {
      return false;
    }
    this.#tell({ agentId, file, id: this.#nextId('prose'), kind: 'prose.deferred', text });
    return true;
  }

  /**
   * Tells a write that landed, which releases it where the gate had held it. Returns the name the
   * work tree gives the release, or null where nothing held it.
   */
  public wrote(agentId: string, file: string): null | string {
    this.#hasNewWrites = true;
    this.#writers.set(file, agentId);
    const held = this.#held.get(`${agentId}:${file}`);
    if (held !== undefined) {
      this.#held.delete(`${agentId}:${file}`);
      this.#tell({
        agentId,
        cards: held.write.cards,
        file,
        id: held.id,
        kind: 'gate.released',
        reads: held.write.reads,
      });
    }
    // Where somebody else wrote the file in the end, nobody waits on it any more.
    this.#letGo(entry => entry.file === file);
    return held === undefined ? null : `released: ${basename(file)}`;
  }

  /**
   * Returns the id of a new finding. A validator's are numbered apart, so that a session recorded
   * before they were told keeps every other id when it is told again.
   */
  #findingIdOf(tool: ReportedFinding['tool']): string {
    switch (tool) {
      case 'cspell':
      case 'eslint':
      case 'jsdoc':
      case 'prettier':
      case 'rules':
      case 'tests':
      case 'typescript':
        return this.#nextId('finding');
      case 'validators':
        this.#validatorCount += 1;
        return `${this.#developer}-validator-${String(this.#validatorCount)}`;
    }
  }

  #holds(agentId: string, scope: 'agent' | 'turn', text: string): boolean {
    const hold = stopHoldIn(text);
    if (hold === null) {
      return false;
    }
    const findings = findingsIn(text);
    this.#raise(agentId, 'stop', findings);
    this.#tell({
      agentId,
      findings: findings.length,
      id: `${agentId}-stop`,
      kind: 'stop.run',
      scope,
      state: 'held',
      text: hold,
    });
    return true;
  }

  #judged(
    agentId: string,
    file: string,
    stage: 'after-write' | 'commit',
    findings: string[],
  ): void {
    this.#tell({
      agentId,
      file,
      findings,
      id: this.#nextId('judge'),
      kind: 'judge.run',
      rules: JudgedRules,
      stage,
      state: findings.length === 0 ? 'passed' : 'failed',
    });
  }

  /**
   * Releases the writes that are still held and will not be made, by no card and no read.
   */
  #letGo(isOver: (held: { agentId: string; file: string }) => boolean): void {
    for (const [key, held] of [...this.#held].filter(([, entry]) => isOver(entry))) {
      this.#held.delete(key);
      this.#tell({
        agentId: held.agentId,
        cards: 0,
        file: held.file,
        id: held.id,
        kind: 'gate.released',
        reads: 0,
      });
    }
  }

  #nextId(of: string): string {
    this.#count += 1;
    return `${this.#developer}-${of}-${String(this.#count)}`;
  }

  #passes(agentId: string, scope: 'agent' | 'turn'): void {
    this.#settle({ agent: agentId, turn: null }[scope]);
    this.#tell({
      agentId,
      findings: 0,
      id: `${agentId}-stop`,
      kind: 'stop.run',
      scope,
      state: 'passed',
    });
  }

  #raise(agentId: string, at: 'commit' | 'stop', findings: readonly ReportedFinding[]): void {
    const judged = new Map<string, string[]>();
    for (const { file, line, message, rule, tool } of findings) {
      const isJudged = IsJudged[tool];
      const claim = [file, rule, message].join(' ');
      const [known] = [...this.#findings].find(([, finding]) => finding.claim === claim) ?? [];
      if (known !== undefined) {
        if (isJudged) {
          judged.set(file, [...(judged.get(file) ?? []), known]);
        }
        continue;
      }
      const id = this.#findingIdOf(tool);
      const stage = isJudged ? JudgedStage[at] : at;
      this.#findings.set(id, {
        agentId,
        claim,
        file,
        isDismissed: false,
        isJudged,
        rule,
        stage,
      });
      this.#tell({
        agentId,
        ...(isJudged ? { by: 'judge' as const } : {}),
        file,
        id,
        kind: 'finding.raised',
        line: line ?? 1,
        message,
        rule,
        severity: 'error',
        stage,
        tool,
      });
      if (isJudged) {
        judged.set(file, [...(judged.get(file) ?? []), id]);
      }
    }
    for (const [file, ids] of judged) {
      this.#judged(agentId, file, JudgedStage[at], ids);
    }
    if (judged.size > 0) {
      this.#tellOwed(agentId, 'findings');
    }
  }

  /**
   * Ends the findings of an agent, or every one where none is named: what held its stop or its
   * commit holds it no longer. One that was dismissed is told as that, and any other as fixed.
   */
  #settle(agentId: null | string): void {
    const ended = [...this.#findings].filter(
      ([, finding]) => agentId === null || finding.agentId === agentId,
    );
    for (const [id, finding] of ended) {
      this.#findings.delete(id);
      // The command that dismisses a finding takes no reason.
      this.#tell({
        agentId: finding.agentId,
        id,
        stage: finding.stage,
        ...(finding.isDismissed
          ? { kind: 'finding.dismissed', reason: null }
          : { by: 'agent', kind: 'finding.fixed' }),
      });
    }
    const [, judged] = ended.find(([, { isJudged }]) => isJudged) ?? [];
    if (judged !== undefined) {
      this.#tellOwed(judged.agentId, 'findings');
    }
  }

  #tellOwed(agentId: string, what: Body<'owed.changed'>['what']): void {
    const waiting = [...this.#findings.values()].filter(({ isJudged }) => isJudged);
    const { files, now } = {
      'doc-blocks': {
        files: this.#owed.size,
        now: [...this.#owed.values()].reduce((sum, count) => sum + count, 0),
      },
      findings: { files: waiting.length, now: waiting.length },
    }[what];
    this.#tell({ agentId, developer: this.#developer, files, kind: 'owed.changed', now, what });
  }
}
