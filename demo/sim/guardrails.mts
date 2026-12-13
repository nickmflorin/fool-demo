import type { Rule } from './catalogue.mts';
import type { Process } from './scheduler.mts';
import type { Sim } from './state.mts';
import type { DeveloperId } from './types.mts';

import { RuleBook } from './catalogue.mts';
import { Excerpts, OtherExcerpts } from './excerpts.mts';
import { agent, counted, progress } from './flows/common.mts';
import { Rng } from './rng.mts';
import { until, wait } from './scheduler.mts';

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
  isSwept: boolean;
  readonly judged: JudgeRun[];
  sha: null | string;
}

const isSpec = (file: string): boolean => file.includes('/tests/');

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
   * Commits an agent's work over a span of time: the checks fix and re-stage, the judge's verdict
   * on what changed since it last looked comes in, and nothing that owes prose goes through.
   */
  public *commit(
    agentId: string,
    pullRequest: null | number,
    files: readonly string[],
    span: number,
  ): Generator<ReturnType<typeof wait>, void, void> {
    const end = this.#sim.now + span;
    const work = this.#workOf(agentId);
    const id = this.#nextId('commit');

    const tell = (
      state: 'committed' | 'refused' | 'restaged' | 'started',
      more: { findings?: number; restaged?: string[]; sha?: string; text?: string } = {},
    ): void => {
      this.#sim.emit('hook', {
        agentId,
        files: [...files],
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
    this.#checks(agentId, pullRequest, 'started');
    const judging = this.#judgeAgain(agentId, work, files);
    yield wait(span * 0.35);
    this.#settle(work);
    this.#fixJudged(agentId, work);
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
      this.#sweep(agentId, work);
      yield wait(span * 0.35);
      this.#endSweep(agentId, work, owing);
      this.#sim.emit('hook', {
        agentId,
        by: 'agent',
        fix: 'the prose writer wrote the doc block',
        id: finding,
        kind: 'finding.fixed',
        stage: 'commit',
      });
    }
    yield wait(end - this.#sim.now);
    tell('committed', { sha: this.#close(work) });
  }

  /**
   * Refuses the doc blocks a code agent writes with a source file, and notes them as owed.
   */
  public defersProse(agentId: string, file: string): void {
    if (isSpec(file) || !this.#rng.chance(0.75)) {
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
    work.docs.set(file, (work.docs.get(file) ?? 0) + this.#rng.int(1, 3));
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
      .filter(([topic]) => topic !== 'Workflow' && (topic === 'Testing') === isSpec(file))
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
   * Ends an agent's stop: what held it is fixed, and the prose its writes owe is written.
   */
  public stopped(agentId: string): void {
    const work = this.#workOf(agentId);
    this.#settle(work);
    this.#fixJudged(agentId, work);
    // One declaration is missed, once in a run, so a commit is seen to be refused for it.
    const missed =
      this.#sim.developerOf(agentId) !== this.#sim.presenter &&
      work.docs.size > 0 &&
      this.#sim.once('missed-doc-block')
        ? [...work.docs.keys()].at(-1)
        : undefined;
    this.#endSweep(
      agentId,
      work,
      [...work.docs.keys()].filter(file => file !== missed),
    );
    this.#sim.emit('hook', {
      agentId,
      findings: 0,
      id: `${agentId}-stop`,
      kind: 'stop.run',
      scope: 'agent',
      state: 'passed',
    });
  }

  /**
   * Starts an agent's stop, which the problems of its checks and the judge's findings hold. The
   * prose it owes is handed to a prose writer meanwhile.
   */
  public stopping(agentId: string, problems: number): void {
    const work = this.#workOf(agentId);
    const id = `${agentId}-stop`;

    const tell = (state: 'held' | 'started', findings: number, text?: string): void => {
      this.#sim.emit('hook', {
        agentId,
        findings,
        id,
        kind: 'stop.run',
        scope: 'agent',
        state,
        ...(text === undefined ? {} : { text }),
      });
    };

    tell('started', 0);
    const findings = problems + work.judged.filter(({ finding }) => finding !== null).length;
    if (findings > 0) {
      tell(
        'held',
        findings,
        `check-runner (at-subagent-stop) holds the turn on ${String(findings)} finding(s).`,
      );
    }
    if (work.docs.size > 0) {
      this.#sweep(agentId, work);
    }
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
   * Tells the checks at the end of a session's own turn, which its agents' stops have left nothing
   * for.
   */
  public turnEnds(session: string): void {
    this.#sim.spawn(this.#turn(session));
  }

  /**
   * Takes in a write that landed: what it changed, and the formatter and the judge it starts.
   */
  public written(
    agentId: string,
    pullRequest: null | number,
    file: string,
    { lines, tool }: { lines: number; tool: 'Edit' | 'Write' },
  ): { added: number; excerpt: string[]; removed: number } {
    const work = this.#workOf(agentId);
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
    const removed = { Edit: this.#rng.int(1, Math.max(1, Math.floor(lines / 4))), Write: 0 }[tool];
    return {
      added: lines - removed,
      excerpt: [...(Excerpts[file] ?? OtherExcerpts[isSpec(file) ? 'spec' : 'source'])],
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

  #endSweep(agentId: string, work: Work, files: readonly string[]): void {
    for (const file of files) {
      this.#pay(agentId, work, file);
    }
    work.isSwept = true;
  }

  #fixJudged(agentId: string, work: Work): void {
    for (const run of work.judged) {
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

  #nextId(of: string): string {
    this.#count += 1;
    return `${of}-${String(this.#count)}`;
  }

  #pay(agentId: string, work: Work, file: string): void {
    if (work.docs.delete(file)) {
      this.#tellDocs(agentId);
    }
  }

  /**
   * Has the judges still at work on an agent's files answer now: the stop and the commit wait for
   * them.
   */
  #settle(work: Work): void {
    for (const run of work.judged) {
      if (!run.isDone) {
        run.isDone = true;
        this.#tellJudge(run, 'after-write', 'passed');
      }
    }
  }

  /**
   * Has a prose writer write the blocks an agent's code owes, file by file, until it is told that
   * the rest is done.
   */
  #sweep(agentId: string, work: Work): void {
    const files = [...work.docs.keys()];
    const sim = this.#sim;
    work.isSwept = false;
    this.#sim.spawn(
      agent(
        this.#sim,
        {
          description: `Write the doc blocks of ${counted(files.length, 'file')}`,
          developer: this.#sim.developerOf(agentId),
          issue: null,
          model: 'sonnet',
          parent: this.#sim.parentOf(agentId) ?? agentId,
          pr: null,
          skill: 'ai-sweeping-doc-debt',
          station: 'implement',
          type: 'prose-writer',
        },
        function* body(id) {
          progress(sim, id, 'writing the doc blocks', 1, 2);
          yield until(() => work.isSwept);
          progress(sim, id, 'doc blocks written', 2, 2);
          return `${counted(files.length, 'file')} written`;
        },
      ),
    );
    this.#sim.spawn(this.#write(agentId, work, files.slice(0, -1)));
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

  *#turn(session: string): Process {
    const tell = (state: 'passed' | 'started'): void => {
      this.#sim.emit('hook', {
        agentId: session,
        findings: 0,
        id: `${session}-turn`,
        kind: 'stop.run',
        scope: 'turn',
        state,
      });
    };

    tell('started');
    yield wait(this.#rng.around(this.#sim.pace.check));
    tell('passed');
  }

  #workOf(agentId: string): Work {
    const known = this.#work.get(agentId);
    if (known !== undefined) {
      return known;
    }
    const work: Work = {
      docs: new Map(),
      isSwept: false,
      judged: [],
      sha: null,
    };
    this.#work.set(agentId, work);
    return work;
  }

  #worksOf(developer: DeveloperId): Work[] {
    return [...this.#work]
      .filter(([agentId]) => this.#sim.developerOf(agentId) === developer)
      .map(([, work]) => work);
  }

  *#write(agentId: string, work: Work, files: readonly string[]): Process {
    for (const file of files) {
      yield wait(this.#rng.around(this.#sim.pace.fix / 3));
      if (work.isSwept) {
        return;
      }
      this.#pay(agentId, work, file);
    }
  }
}
