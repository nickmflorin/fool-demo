import type { Rule } from './catalogue.mts';
import type { Process } from './scheduler.mts';
import type { Sim } from './state.mts';
import type { DeveloperId } from './types.mts';

import { RuleBook } from './catalogue.mts';
import { OtherExcerpts } from './excerpts.mts';
import { agent, baseName, counted, labelOf, progress } from './flows/common.mts';
import { Rng } from './rng.mts';
import { wait } from './scheduler.mts';

/**
 * Defines what the headless judge finds: the rules it holds a diff to, with a finding of each.
 */
const JudgeFindings = [
  {
    fix: 'returned the expression itself',
    message: '`const result` is read once, by the `return` below it: return the expression',
    rule: 'code-quality/variable-economy',
  },
  {
    fix: 'narrowed the return type',
    message: 'the return type `string[]` is wider than the tuple the body returns',
    rule: 'code-quality/typescript/type-widening',
  },
  {
    fix: 'read the member where it is used',
    message: '`const { unit } = stock` renames a member that is read once',
    rule: 'code-quality/style/destructuring/destructuring-member-reads',
  },
  {
    fix: 'renamed it for what it holds',
    message: '`data` does not say what it holds',
    rule: 'code-quality/style/variable-naming',
  },
] as const;

/**
 * Defines how many rules the judge holds a source file to, which is every rule it has.
 */
const JudgedRules = 5;

/**
 * Defines the skill that has the doc blocks written, which code agents leave owing.
 */
const SweepSkill = 'ai-sweeping-doc-debt';

/**
 * Defines what the check runner calls each stop.
 */
const StopTriggers = {
  agent: 'at-subagent-stop',
  turn: 'at-stop',
} as const satisfies Record<'agent' | 'turn', string>;

/**
 * Defines the rules that apply to only some writes, which the gate names and never holds one on.
 */
const AdvisoryRules = {
  source: [
    { id: 'code-quality/reuse-before-creating', title: 'Reuse Before Creating' },
    { id: 'workflow/docs-follow-the-change', title: 'Docs Follow the Change' },
  ],
  spec: [{ id: 'code-quality/personal-references', title: 'Personal References' }],
} as const satisfies Record<string, readonly { id: string; title: string }[]>;

const WorksByAgents = { agents: true, hand: false } as const;

interface JudgeRun {
  readonly agentId: string;
  readonly file: string;
  /**
   * The finding it left, until the agent has fixed it.
   */
  finding: null | { fix: string; id: string };
  readonly id: string;
  isDone: boolean;
}

/**
 * Describes one agent's work since its last commit: what judged it, and the prose it still owes.
 */
interface Work {
  readonly docs: Map<string, number>;
  readonly judged: JudgeRun[];
  sha: null | string;
}

const isSpec = (file: string): boolean => file.includes('/tests/');

const isPage = (file: string): boolean => file.endsWith('.md');

/**
 * Checks whether rules of a topic hold a write to a file, as its path selects them.
 */
const isGoverned = (file: string, topic: string): boolean => {
  if (isPage(file)) {
    return topic === 'Documentation';
  }
  return !['Documentation', 'Workflow'].includes(topic) && (topic === 'Testing') === isSpec(file);
};

/**
 * Tells what the repository's guardrails do around the code the simulated agents write: the
 * requirements cards that release a held write, the judge and the formatter after it, the findings
 * and the doc debt that gather meanwhile, and the stop and the commit that settle them.
 *
 * It draws from a sequence of its own and takes no time from the work, so a run reads the same
 * with it as without.
 */
export class Guardrails {
  #count = 0;
  readonly #rng: Rng;
  readonly #sim: Sim;
  readonly #work = new Map<string, Work>();

  private constructor(sim: Sim, rng: Rng) {
    this.#sim = sim;
    this.#rng = rng;
  }

  public static of(sim: Sim, seed: number): Guardrails {
    return new Guardrails(sim, Rng.of(seed + 1));
  }

  /**
   * Tells the rules a write is told of that hold nothing, as a writer is left to judge whether they
   * apply.
   */
  public advises(agentId: string, file: string): void {
    const rules = AdvisoryRules[isSpec(file) ? 'spec' : 'source'];
    if (isPage(file)) {
      return;
    }
    this.#sim.emit('hook', {
      agentId,
      file,
      id: this.#nextId('advice'),
      kind: 'gate.advised',
      rules: [...rules],
      text: `WRITE ADVISORY: ${String(rules.length)} rule(s) attach on write for ${file}`,
    });
  }

  /**
   * Commits an agent's work, after what refuses it where that is given. The checks fix and
   * re-stage, the judge's verdict on what changed since it last looked comes in, and nothing that
   * owes prose goes through.
   */
  public *commit(
    agentId: string,
    pullRequest: null | number,
    files: readonly string[],
    refusal: (() => Process) | null,
  ): Process {
    const work = this.#workOf(agentId);
    const id = this.#nextId('commit');

    const tell = (
      state: 'committed' | 'refused' | 'restaged' | 'started',
      more: { findings?: number; restaged?: string[]; sha?: string; text?: string } = {},
    ): void => {
      this.#sim.emit('hook', {
        agentId,
        files: [...new Set(files)],
        findings: more.findings ?? 0,
        id,
        kind: 'commit.run',
        restaged: more.restaged ?? [],
        sha: more.sha ?? null,
        state,
        ...(more.text === undefined ? {} : { text: more.text }),
      });
    };

    tell('started');
    if (refusal !== null) {
      tell('refused', {
        findings: 1,
        text: 'check-runner (at-commit) refuses the commit on 1 finding(s).',
      });
      yield* refusal();
    }
    const span = this.#sim.rng.around(this.#sim.pace.gitOp);
    this.#checks(agentId, pullRequest, 'started');
    const judging = this.#judgeAgain(agentId, work, files);
    yield wait(span * 0.35);
    this.#settle(work.judged);
    this.#fixJudged(agentId, work.judged);
    judging();
    this.#checks(agentId, pullRequest, 'passed');
    const restaged = files.filter(() => this.#rng.chance(0.35));
    if (restaged.length > 0) {
      tell('restaged', {
        restaged,
        text: `check-runner rewrote and re-staged ${String(restaged.length)} file(s):`,
      });
    }
    const owing = files.filter(file => work.docs.has(file));
    if (owing.length > 0) {
      const finding = this.#nextId('owed');
      tell('refused', {
        findings: owing.length,
        text:
          `DOC DEBT: this commit carries ${String(owing.length)} file(s) that code agents left ` +
          `owing prose: ${owing.join(', ')}.`,
      });
      this.#sim.emit('hook', {
        agentId,
        file: owing[0] ?? '',
        id: finding,
        kind: 'finding.raised',
        line: this.#rng.int(4, 40),
        message: 'a new declaration still owes its doc block',
        rule: 'code-quality/style/commenting/jsdoc/content',
        severity: 'error',
        stage: 'commit',
        tool: 'jsdoc',
      });
      yield* this.#prose(agentId, agentId, owing);
      this.#sim.emit('hook', {
        agentId,
        by: 'agent',
        fix: 'the prose writer wrote the doc block',
        id: finding,
        kind: 'finding.fixed',
        stage: 'commit',
      });
    }
    yield wait(span * 0.65);
    tell('committed', { sha: this.#close(work) });
  }

  /**
   * Refuses the doc blocks a code agent writes with a source file, and notes them as owed.
   */
  public defersProse(agentId: string, file: string): void {
    if (isPage(file) || isSpec(file) || !this.#rng.chance(0.75)) {
      return;
    }
    const work = this.#workOf(agentId);
    this.#sim.emit('hook', {
      agentId,
      file,
      id: this.#nextId('prose'),
      kind: 'prose.deferred',
      text: `PROSE DEFERRED: this write to ${file} adds a comment or a JSDoc block`,
    });
    work.docs.set(file, (work.docs.get(file) ?? 0) + this.#rng.int(2, 3));
    this.#tellDocs(agentId);
  }

  /**
   * Returns what a held write is told: the rules it waits on, of which the first are read in full
   * and the cards of the rest come with the denial.
   */
  public hold(
    file: string,
    read: readonly Rule[],
  ): { cards: number; id: string; rules: { id: string; title: string }[]; text: string } {
    const known = new Set(read.map(({ id }) => id));
    const others = Object.entries(RuleBook)
      .filter(([topic]) => isGoverned(file, topic))
      .flatMap(([, rules]) => rules)
      .filter(({ id }) => !known.has(id));
    const carded = this.#rng.shuffled(others).slice(0, this.#rng.int(2, 4));
    const rules = [...read, ...carded].map(({ id, title }) => ({ id, title }));
    return {
      cards: carded.length,
      id: this.#nextId('hold'),
      rules,
      text:
        `WRITE GATE: this write to ${file} is held on ${String(rules.length)} rule(s) whose ` +
        'requirements cards follow.',
    };
  }

  /**
   * Has an agent's writes counted with its session's, which sweeps and commits them.
   */
  public join(agentId: string, session: string): void {
    this.#work.set(agentId, this.#workOf(session));
  }

  /**
   * Holds a stop on what its checks left and on what the judge found, where there is any.
   */
  public stopHeld(agentId: string, problems: number, scope: 'agent' | 'turn' = 'agent'): void {
    const findings =
      problems + this.#stoppedRuns(agentId, scope).filter(({ finding }) => finding !== null).length;
    if (findings > 0) {
      this.#sim.emit('hook', {
        agentId,
        findings,
        id: `${agentId}-stop`,
        kind: 'stop.run',
        scope,
        state: 'held',
        text:
          `check-runner (${StopTriggers[scope]}) holds the turn on ` +
          `${String(findings)} finding(s).`,
      });
      this.#sim.nodeState(agentId, 'held', `at stop · ${counted(findings, 'finding')}`);
    }
  }

  /**
   * Ends a stop: what held it is fixed. A turn's stop covers what every agent of the session wrote.
   */
  public stopped(agentId: string, scope: 'agent' | 'turn' = 'agent'): void {
    const judged = this.#stoppedRuns(agentId, scope);
    this.#settle(judged);
    this.#fixJudged(agentId, judged);
    this.#sim.nodeState(agentId, 'running');
    this.#sim.emit('hook', {
      agentId,
      findings: 0,
      id: `${agentId}-stop`,
      kind: 'stop.run',
      scope,
      state: 'passed',
    });
  }

  public stopping(agentId: string, scope: 'agent' | 'turn' = 'agent'): void {
    this.#sim.emit('hook', {
      agentId,
      findings: 0,
      id: `${agentId}-stop`,
      kind: 'stop.run',
      scope,
      state: 'started',
    });
  }

  /**
   * Sweeps the doc blocks a session's agents left owing: a prose writer writes them, a file at a
   * time. It misses one, once in a run, so a commit is seen to be refused for it.
   */
  public *sweep(session: string): Process {
    const files = [...this.#workOf(session).docs.keys()];
    if (files.length === 0) {
      return;
    }
    const skill = this.#sim.startNode({
      developer: this.#sim.developerOf(session),
      kind: 'skill',
      label: `${counted(files.length, 'file')} owing doc blocks`,
      name: SweepSkill,
      parent: session,
    });
    this.#sim.nodeState(skill, 'running');
    const isMissing =
      this.#mayMiss(this.#sim.developerOf(session)) && this.#sim.once('missed-doc-block');
    yield* this.#prose(skill, session, files, isMissing);
    this.#sim.endNode(skill, 'done', 'doc debt swept');
  }

  /**
   * Returns the commit a push carries, where the agent has made one since its last.
   */
  public takeCommit(agentId: string): null | string {
    const work = this.#work.get(agentId);
    const sha = work?.sha ?? null;
    if (work !== undefined) {
      work.sha = null;
    }
    return sha;
  }

  /**
   * Takes in a write that landed: what it changed, and the formatter and the judge it starts.
   */
  public written(
    agentId: string,
    pullRequest: null | number,
    file: string,
    {
      change = OtherExcerpts[isPage(file) ? 'page' : isSpec(file) ? 'spec' : 'source'],
      lines,
      tool,
    }: { change?: readonly string[] | undefined; lines: number; tool: 'Edit' | 'Write' },
  ): { added: number; excerpt: string[]; removed: number } {
    const work = this.#workOf(agentId);
    // Markdown is formatted at the commit alone, and the judge reads code.
    if (!isPage(file)) {
      const run: JudgeRun = {
        agentId,
        file,
        finding: null,
        id: this.#nextId('judge'),
        isDone: false,
      };
      work.judged.push(run);
      this.#sim.spawn(this.#format(agentId, pullRequest, file));
      this.#sim.spawn(this.#judge(run));
    }
    const removed = { Edit: this.#rng.int(1, Math.max(1, Math.floor(lines / 4))), Write: 0 }[tool];
    return {
      added: lines - removed,
      excerpt: [...change],
      removed,
    };
  }

  #checks(agentId: string, pullRequest: null | number, state: 'passed' | 'started'): void {
    for (const check of ['format', 'lint', 'spelling', 'rules'] as const) {
      this.#sim.emit('hook', {
        agentId,
        check,
        kind: 'check.run',
        pullRequest,
        stage: 'commit',
        state,
      });
    }
  }

  /**
   * Closes an agent's work at a commit, and returns the commit.
   */
  #close(work: Work): string {
    const sha = this.#rng.sha();
    work.judged.length = 0;
    work.sha = sha;
    return sha;
  }

  #fixJudged(agentId: string, judged: readonly JudgeRun[]): void {
    for (const run of judged) {
      if (run.finding !== null) {
        this.#sim.emit('hook', {
          agentId,
          by: 'agent',
          fix: run.finding.fix,
          id: run.finding.id,
          kind: 'finding.fixed',
          stage: 'after-write',
        });
        run.finding = null;
        this.#tellFindings(agentId);
      }
    }
  }

  *#format(agentId: string, pullRequest: null | number, file: string): Process {
    const tell = (state: 'passed' | 'started'): void => {
      this.#sim.emit('hook', {
        agentId,
        check: 'format',
        file,
        kind: 'check.run',
        pullRequest,
        stage: 'after-write',
        state,
      });
    };

    tell('started');
    yield wait(this.#rng.around(this.#sim.pace.check / 4));
    tell('passed');
  }

  *#judge(run: JudgeRun): Process {
    this.#tellJudge(run, 'after-write', 'started');
    const shape = this.#rng.chance(0.4) ? this.#rng.pick(JudgeFindings) : null;
    yield wait(this.#rng.around(this.#sim.pace.fix));
    if (run.isDone) {
      return;
    }
    run.isDone = true;
    if (shape === null) {
      this.#tellJudge(run, 'after-write', 'passed');
      return;
    }
    run.finding = { fix: shape.fix, id: this.#nextId('judged') };
    this.#sim.emit('hook', {
      agentId: run.agentId,
      by: 'judge',
      file: run.file,
      id: run.finding.id,
      kind: 'finding.raised',
      line: this.#rng.int(4, 60),
      message: shape.message,
      rule: shape.rule,
      severity: 'error',
      stage: 'after-write',
      tool: 'rules',
    });
    this.#tellJudge(run, 'after-write', 'failed', [run.finding.id]);
    this.#tellFindings(run.agentId);
  }

  /**
   * Starts the judge on the files of a commit, and returns what tells its verdict on them.
   */
  #judgeAgain(agentId: string, work: Work, files: readonly string[]): () => void {
    const runs = files
      .filter(file => work.judged.some(run => run.file === file))
      .map(file => ({
        agentId,
        file,
        finding: null,
        id: this.#nextId('judge'),
        isDone: true,
      }));
    for (const run of runs) {
      this.#tellJudge(run, 'commit', 'started');
    }
    return () => {
      for (const run of runs) {
        this.#tellJudge(run, 'commit', 'passed');
      }
    };
  }

  /**
   * Returns an agent's own judged writes among those of the session it works for.
   */
  #judgedOf(agentId: string): JudgeRun[] {
    return this.#workOf(agentId).judged.filter(run => run.agentId === agentId);
  }

  /**
   * Checks whether a doc block may be missed in a developer's work: a colleague's, or the
   * presenter's own where nobody else works through agents.
   */
  #mayMiss(developer: DeveloperId): boolean {
    const colleagues = [...this.#sim.developers.values()].filter(
      state => state.developer.id !== this.#sim.presenter && WorksByAgents[state.developer.works],
    );
    return developer !== this.#sim.presenter || colleagues.length === 0;
  }

  #nextId(of: string): string {
    this.#count += 1;
    return `${of}-${String(this.#count)}`;
  }

  #pay(agentId: string, work: Work, file: string, left: number): void {
    if (left > 0) {
      work.docs.set(file, left);
    } else {
      work.docs.delete(file);
    }
    this.#tellDocs(agentId);
  }

  /**
   * Has a prose writer write the doc blocks of some files, all or all but one.
   */
  *#prose(parent: string, session: string, files: readonly string[], missesOne = false): Process {
    const rng = this.#rng;
    const sim = this.#sim;

    const pay = (id: string, file: string, left: number): void => {
      this.#pay(id, this.#workOf(session), file, left);
    };

    yield* agent(
      sim,
      {
        description: `Write the doc blocks of ${files.map(baseName).join(' and ') || 'no file'}`,
        developer: sim.developerOf(session),
        issue: null,
        label: labelOf(sim.labelOf(session), files),
        model: 'opus',
        parent,
        pr: null,
        skill: SweepSkill,
        station: 'implement',
        type: 'prose-writer',
      },
      function* body(id) {
        for (const [index, file] of files.entries()) {
          progress(sim, id, `writing the blocks of ${baseName(file)}`, index + 1, files.length + 1);
          yield wait(rng.around(sim.pace.fix / 2));
          pay(id, file, missesOne && index === files.length - 1 ? 1 : 0);
        }
        progress(sim, id, 'doc blocks written', files.length + 1, files.length + 1);
        return `${counted(files.length, 'file')} written`;
      },
    );
  }

  /**
   * Has the judges still at work on an agent's files answer now: the stop and the commit wait for
   * them.
   */
  #settle(judged: readonly JudgeRun[]): void {
    for (const run of judged) {
      if (!run.isDone) {
        run.isDone = true;
        this.#tellJudge(run, 'after-write', 'passed');
      }
    }
  }

  #stoppedRuns(agentId: string, scope: 'agent' | 'turn'): JudgeRun[] {
    switch (scope) {
      case 'agent':
        return this.#judgedOf(agentId);
      case 'turn':
        return this.#workOf(agentId).judged;
    }
  }

  #tellDocs(agentId: string): void {
    const owed = this.#worksOf(this.#sim.developerOf(agentId)).map(({ docs }) => docs);
    this.#tellOwed(agentId, 'doc-blocks', {
      files: owed.reduce((sum, docs) => sum + docs.size, 0),
      now: owed.flatMap(docs => [...docs.values()]).reduce((sum, count) => sum + count, 0),
    });
  }

  #tellFindings(agentId: string): void {
    const found = this.#worksOf(this.#sim.developerOf(agentId))
      .flatMap(({ judged }) => judged)
      .filter(({ finding }) => finding !== null);
    this.#tellOwed(agentId, 'findings', {
      files: new Set(found.map(({ file }) => file)).size,
      now: found.length,
    });
  }

  #tellJudge(
    { agentId, file, id }: Pick<JudgeRun, 'agentId' | 'file' | 'id'>,
    stage: 'after-write' | 'commit',
    state: 'failed' | 'passed' | 'started',
    findings: string[] = [],
  ): void {
    this.#sim.emit('hook', {
      agentId,
      file,
      findings,
      id,
      kind: 'judge.run',
      rules: JudgedRules,
      stage,
      state,
    });
  }

  #tellOwed(
    agentId: string,
    what: 'doc-blocks' | 'findings',
    { files, now }: { files: number; now: number },
  ): void {
    this.#sim.emit('hook', {
      agentId,
      developer: this.#sim.developerOf(agentId),
      files,
      kind: 'owed.changed',
      now,
      what,
    });
  }

  #workOf(agentId: string): Work {
    const known = this.#work.get(agentId);
    if (known !== undefined) {
      return known;
    }
    const work: Work = {
      docs: new Map(),
      judged: [],
      sha: null,
    };
    this.#work.set(agentId, work);
    return work;
  }

  #worksOf(developer: DeveloperId): Work[] {
    return [
      ...new Set(
        [...this.#work]
          .filter(([agentId]) => this.#sim.developerOf(agentId) === developer)
          .map(([, work]) => work),
      ),
    ];
  }
}
