import type { CiOutput } from '../../config/affected.mts';

/**
 * Defines the changed composite actions and the output-name check a workflow reach is computed
 * against.
 */
export interface WorkflowReachOptions {
  readonly actions: readonly string[];
  readonly isOutput: (name: string) => name is CiOutput;
}

/**
 * Defines the text of ci.yml on each side of the change whose reach is computed.
 */
export interface WorkflowTexts {
  readonly after: string;
  readonly before: string;
}

/**
 * Defines a reach bounded to the jobs gated on a set of `changes` job outputs.
 */
export interface WorkflowReachedOutputs {
  readonly kind: 'outputs';
  readonly outputs: ReadonlySet<CiOutput>;
  readonly reason?: never;
}

/**
 * Defines a reach that selects every job, with the reason the change could not be bounded.
 *
 * A change that cannot be bounded fails open, because missing a job that should have run is worse
 * than running an extra one.
 */
export interface WorkflowFailOpen {
  readonly kind: 'every';
  readonly outputs?: never;
  readonly reason: string;
}

/**
 * Defines which jobs an edit to ci.yml or a composite action reaches: every job, or only those
 * gated on a set of outputs.
 */
export type WorkflowReach = WorkflowFailOpen | WorkflowReachedOutputs;

const ChangesJob = 'changes';

const JobsKey = 'jobs';

const MergedTypecheckJob = 'merged-typecheck';

const UngatedJobs = new Set(['ci-success', 'main-is-red', 'static']);

const ChangesJobReason =
  'the `changes` job, which decides what every other job runs, changed or uses a changed ' +
  'composite action';

const MergedTypecheckJobReason =
  'the `merged-typecheck` job, whose output is decided by the event policy and not by the files, ' +
  'changed or uses a changed composite action, so its edit cannot be bounded';

const UnknownGateReason =
  'changed or uses a changed composite action, and its `if:` names no `changes` output';

const UnrecognizedShapeReason = 'has a shape the splitter does not recognize';

const JobIndent = 2;

const JobBodyIndent = 4;

const LineBreak = /\r?\n/;

const BlockScalarHeader = /^( *)((?:- +)*)(?:([^\s#-][^#]*?):\s+)?[>|][1-9+-]{0,2}(?:\s+#.*)?$/;

const SequencePrefix = /^ *(?:- +)*/;

const TopLevelKey = /^([A-Z_a-z][\w-]*):(?:\s.*)?$/;

const JobHeader = /^ {2}([A-Z_a-z][\w-]*):(?:\s+#.*)?$/;

const JobCondition = /^ {4}if:/;

const OutputReference = /needs\.changes\.outputs\.([\w-]+)/g;

const LocalActionUse = /^\s*(?:-\s+)?uses:\s*["']?\.\/\.github\/actions\/([^\s"'/]+)/;

const indentOf = (line: string): number => line.length - line.trimStart().length;

const blockIndentOf = (line: string): number | undefined => {
  const header = BlockScalarHeader.exec(line);
  if (header === null) {
    return undefined;
  }
  const prefix = line.length - line.replace(SequencePrefix, '').length;
  return header.at(3) === undefined ? indentOf(line) : prefix;
};

const normalizedLinesOf = (text: string): string[] => {
  const kept: string[] = [];
  let blockIndent: number | undefined;
  let blanks = 0;
  for (const raw of text.split(LineBreak)) {
    const line = raw.trimEnd();
    if (blockIndent !== undefined) {
      if (line === '') {
        blanks += 1;
        continue;
      }
      if (indentOf(line) > blockIndent) {
        kept.push(...Array.from({ length: blanks }, () => ''), line);
        blanks = 0;
        continue;
      }
      blockIndent = undefined;
      blanks = 0;
    }
    if (line === '' || line.trimStart().startsWith('#')) {
      continue;
    }
    kept.push(line);
    blockIndent = blockIndentOf(line);
  }
  return kept;
};

const every = (reason: string): WorkflowFailOpen => ({ kind: 'every', reason });

const gateOf = (
  lines: readonly string[],
  isOutput: WorkflowReachOptions['isOutput'],
): CiOutput[] => {
  const start = lines.findIndex(line => JobCondition.test(line));
  if (start === -1) {
    return [];
  }
  const end = lines.findIndex(
    (line, index) => index > start && line !== '' && indentOf(line) <= JobBodyIndent,
  );
  const condition = lines.slice(start, end === -1 ? undefined : end).join('\n');
  return [...condition.matchAll(OutputReference)].flatMap(match => {
    const name = match[1];
    return isOutput(name) ? [name] : [];
  });
};

const reachOfJob = (
  name: string,
  lines: readonly string[],
  isOutput: WorkflowReachOptions['isOutput'],
): WorkflowReach => {
  if (name === ChangesJob) {
    return every(ChangesJobReason);
  }
  if (name === MergedTypecheckJob) {
    return every(MergedTypecheckJobReason);
  }
  if (UngatedJobs.has(name)) {
    return { kind: 'outputs', outputs: new Set() };
  }
  const gate = gateOf(lines, isOutput);
  return gate.length === 0
    ? every(`the \`${name}\` job ${UnknownGateReason}`)
    : { kind: 'outputs', outputs: new Set(gate) };
};

/**
 * Splits ci.yml into its top-level sections and jobs, so two revisions can be compared for the jobs
 * a change reaches.
 */
export class CiWorkflow {
  private readonly jobs: ReadonlyMap<string, readonly string[]>;
  private readonly sections: ReadonlyMap<string, string>;

  private constructor(
    sections: ReadonlyMap<string, string>,
    jobs: ReadonlyMap<string, readonly string[]>,
  ) {
    this.sections = sections;
    this.jobs = jobs;
  }

  public static parse(text: string): CiWorkflow | undefined {
    const sections = new Map<string, string[]>();
    const jobs = new Map<string, string[]>();
    let section: string[] | undefined;
    let job: string[] | undefined;
    let inJobs = false;
    for (const line of normalizedLinesOf(text)) {
      const indent = indentOf(line);
      if (line !== '' && indent === 0) {
        const key = TopLevelKey.exec(line)?.at(1);
        if (key === undefined || sections.has(key)) {
          return undefined;
        }
        inJobs = key === JobsKey;
        if (inJobs && line !== `${JobsKey}:`) {
          return undefined;
        }
        section = [line];
        sections.set(key, section);
        job = undefined;
        continue;
      }
      if (!inJobs) {
        if (section === undefined) {
          return undefined;
        }
        section.push(line);
        continue;
      }
      if (line !== '' && indent < JobBodyIndent) {
        const name = indent === JobIndent ? JobHeader.exec(line)?.at(1) : undefined;
        if (name === undefined || jobs.has(name)) {
          return undefined;
        }
        job = [line];
        jobs.set(name, job);
        continue;
      }
      if (job === undefined) {
        return undefined;
      }
      job.push(line);
    }
    return new CiWorkflow(
      new Map([...sections].map(([key, lines]) => [key, lines.join('\n')])),
      jobs,
    );
  }

  public static reachBetween(
    { after, before }: WorkflowTexts,
    options: WorkflowReachOptions,
  ): WorkflowReach {
    const base = CiWorkflow.parse(before);
    const head = CiWorkflow.parse(after);
    if (base === undefined) {
      return every(`ci.yml at the merge base ${UnrecognizedShapeReason}`);
    }
    if (head === undefined) {
      return every(`ci.yml at HEAD ${UnrecognizedShapeReason}`);
    }
    return head.reachSince(base, options);
  }

  public reachSince(base: CiWorkflow, { actions, isOutput }: WorkflowReachOptions): WorkflowReach {
    const section = [...new Set([...base.sections.keys(), ...this.sections.keys()])].find(
      key => base.sections.get(key) !== this.sections.get(key),
    );
    if (section !== undefined) {
      return every(`the top-level \`${section}\` key changed`);
    }
    const moved = [...new Set([...base.jobs.keys(), ...this.jobs.keys()])].find(
      name => !base.jobs.has(name) || !this.jobs.has(name),
    );
    if (moved !== undefined) {
      return every(`the \`${moved}\` job was ${this.jobs.has(moved) ? 'added' : 'removed'}`);
    }
    const changedActions = new Set(actions);

    const usesChangedAction = (line: string): boolean => {
      const used = LocalActionUse.exec(line);
      return used !== null && changedActions.has(used[1]);
    };

    const outputs = new Set<CiOutput>();
    for (const [name, lines] of this.jobs) {
      if (base.jobs.get(name)?.join('\n') !== lines.join('\n') || lines.some(usesChangedAction)) {
        const reach = reachOfJob(name, lines, isOutput);
        if (reach.kind === 'every') {
          return reach;
        }
        for (const output of reach.outputs) {
          outputs.add(output);
        }
      }
    }
    return { kind: 'outputs', outputs };
  }
}
