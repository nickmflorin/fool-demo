import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import type { CiStateFile } from './state.mts';
import type {
  CiEvent,
  Failure,
  ICiGitHub,
  IShell,
  OpenPullRequest,
  Override,
  Pace,
  ProductWorkspace,
  StatusState,
  StepResult,
  Workflow,
  WorkflowJob,
  WorkflowStep,
} from './types.mts';

import {
  describeStatus,
  failureLine,
  formatFailuresOf,
  lintFailuresOf,
  spellingFailuresOf,
  summaryOf,
  testFailuresOf,
  typeFailuresOf,
} from './outputs.mts';
import { PaceSchedule } from './pace.mts';
import { isJudged, isOwnedBy, parseWorkflow, readProductWorkspaces, selectWorkspaces, WorkflowPath } from './workflow.mts';

export const SetupScript = 'tooling/github/src/worktrees/scripts/setup-worktree/exec.mts';

const MaxOutputLines = 20;

const ErrorTailLines = 8;

export type StepKind = 'checkout' | 'cspell' | 'eslint' | 'install' | 'prettier' | 'require' | 'tests' | 'typecheck';

export interface RunEnvironment {
  readonly emit: (event: CiEvent) => void;
  readonly github: ICiGitHub;
  readonly now: () => number;
  readonly pullRequestUrl: (number: number) => null | string;
  readonly root: string;
  readonly shell: IShell;
  readonly sleep: (milliseconds: number, signal: AbortSignal) => Promise<void>;
  readonly state: CiStateFile;
  readonly temporaryDirectory: string;
}

export interface RunRequest {
  readonly attempt: number;
  readonly pace: Pace;
  readonly pullRequest: OpenPullRequest;
  readonly signal: AbortSignal;
}

export type RunOutcome =
  | { readonly kind: 'cancelled' }
  | { readonly kind: 'finished'; readonly description: string; readonly passed: boolean }
  | { readonly kind: 'skipped'; readonly reason: string };

export const stepKindOf = (step: WorkflowStep): StepKind => {
  const text = `${step.name} ${step.run ?? ''}`.toLowerCase();
  if (text.includes('check out') || text.includes('checkout')) {
    return 'checkout';
  }
  if (text.includes('install') || text.includes('set up')) {
    return 'install';
  }
  if (text.includes('prettier')) {
    return 'prettier';
  }
  if (text.includes('eslint')) {
    return 'eslint';
  }
  if (text.includes('cspell')) {
    return 'cspell';
  }
  if (text.includes('typecheck')) {
    return 'typecheck';
  }
  if (text.includes('test')) {
    return 'tests';
  }
  return 'require';
};

export const applyOverride = (
  results: readonly StepResult[],
  override: Override | null,
): readonly StepResult[] => {
  if (override === null) {
    return results;
  }
  if (override.outcome === 'pass') {
    return results.map(result => ({ failures: [], output: result.passed ? result.output : ['Passed.'], passed: true }));
  }
  const message = override.reason ?? 'Failed';
  const last = results.length - 1;
  return results.map((result, index) =>
    index === last
      ? { failures: [...result.failures, { kind: 'forced', message }], output: [...result.output, message], passed: false }
      : result,
  );
};

export const overrideForStep = (
  override: Override | null,
  { isLastStep, isRootJob }: { readonly isLastStep: boolean; readonly isRootJob: boolean },
): Override | null => {
  if (override === null) {
    return null;
  }
  if (override.outcome === 'pass') {
    return override;
  }
  return isLastStep && isRootJob ? override : null;
};

export const statusBodyOf =(failures: readonly Failure[], workspaces: readonly string[]): string => {
  if (failures.length > 0) {
    return summaryOf(failures);
  }
  return workspaces.length === 0
    ? 'All checks passed; no product workspace changed'
    : `All checks passed for ${workspaces.join(', ')}`;
};

const tailOf = (text: string): readonly string[] =>
  text.trim().split('\n').filter(line => line.trim() !== '').slice(-ErrorTailLines);

const resultOf = (failures: readonly Failure[], passedLines: readonly string[]): StepResult => ({
  failures,
  output: failures.length === 0 ? passedLines : failures.slice(0, MaxOutputLines).map(failureLine),
  passed: failures.length === 0,
});

class CancelledError extends Error {}

export class SimulatedRun {
  private worktree: null | string = null;
  private changedPaths: readonly string[] = [];
  private workspaces: readonly ProductWorkspace[] = [];

  private readonly environment: RunEnvironment;
  private readonly request: RunRequest;

  private constructor(environment: RunEnvironment, request: RunRequest) {
    this.environment = environment;
    this.request = request;
  }

  public static of(environment: RunEnvironment, request: RunRequest): SimulatedRun {
    return new SimulatedRun(environment, request);
  }

  private get pullRequest(): OpenPullRequest {
    return this.request.pullRequest;
  }

  private get sha(): string {
    return this.pullRequest.headSha;
  }

  private get runId(): string {
    return `${this.pullRequest.number}-${this.sha.slice(0, 7)}-${this.request.attempt}`;
  }

  public async execute(): Promise<RunOutcome> {
    const { root, shell } = this.environment;
    await shell.run('git', ['fetch', '--quiet', 'origin', 'main', `pull/${this.pullRequest.number}/head`], { cwd: root });
    if (await this.isOnMain()) {
      return { kind: 'skipped', reason: `${this.sha.slice(0, 7)} is already on main` };
    }
    const workflowText = await shell.run('git', ['show', `${this.sha}:${WorkflowPath}`], { cwd: root });
    if (workflowText.code !== 0) {
      return { kind: 'skipped', reason: `the head commit has no ${WorkflowPath}` };
    }
    const workflow = parseWorkflow(workflowText.stdout);
    if (!isJudged(this.pullRequest, workflow)) {
      return {
        kind: 'skipped',
        reason: this.pullRequest.isDraft ? 'a draft pull request' : `its base ${this.pullRequest.baseRef} is not one CI judges`,
      };
    }
    const override = this.environment.state.takeOverride(this.pullRequest.number);
    try {
      return await this.runWorkflow(workflow, override);
    } finally {
      await this.removeWorktree();
    }
  }

  private async runWorkflow(workflow: Workflow, override: Override | null): Promise<RunOutcome> {
    const { emit, now, state } = this.environment;
    const startedAt = now();
    const allSteps = workflow.jobs.flatMap(job => job.steps.map(step => step.name));
    const schedule = PaceSchedule.of(this.request.pace, allSteps, startedAt);
    const base = { attempt: this.request.attempt, pullRequest: this.pullRequest.number, runId: this.runId, sha: this.sha };
    emit({ agentId: null, check: 'ci', detail: `Running CI on ${this.sha.slice(0, 7)}`, kind: 'check.run', pullRequest: this.pullRequest.number, state: 'started' });
    emit({
      ...base,
      at: new Date(startedAt).toISOString(),
      jobs: workflow.jobs.map(job => ({ id: job.id, name: job.name, needs: job.needs, steps: job.steps.map(step => step.name) })),
      kind: 'ci.run',
      state: 'started',
      workspaces: [],
    });
    state.recordRun({ ...base, description: 'Running', endedAt: null, headSha: this.sha, startedAt: new Date(startedAt).toISOString(), state: 'pending' });
    const jobPassed = new Map<string, boolean>();
    const failures: Failure[] = [];
    let stepIndex = 0;
    try {
      for (const job of workflow.jobs) {
        emit({ ...base, at: new Date(now()).toISOString(), durationMs: null, job: job.name, kind: 'ci.job', needs: job.needs, state: 'queued' });
        await this.post(job.name, 'pending', job.needs.length === 0 ? 'Running the checks' : `Waiting for ${job.needs.join(', ')}`);
      }
      for (const job of workflow.jobs) {
        const jobStart = now();
        emit({ ...base, at: new Date(jobStart).toISOString(), durationMs: null, job: job.name, kind: 'ci.job', needs: job.needs, state: 'started' });
        let passed = true;
        let setupFailed = false;
        const last = job.steps.length - 1;
        for (const [index, step] of job.steps.entries()) {
          const kind = stepKindOf(step);
          if (setupFailed) {
            emit({ ...base, at: new Date(now()).toISOString(), durationMs: 0, failures: [], index, job: job.name, kind: 'ci.step', output: [], state: 'skipped', step: step.name });
            stepIndex += 1;
            continue;
          }
          const stepStart = now();
          emit({ ...base, at: new Date(stepStart).toISOString(), durationMs: null, failures: [], index, job: job.name, kind: 'ci.step', output: [], state: 'started', step: step.name });
          const real = await this.runStep(kind, job, jobPassed);
          const stepOverride = overrideForStep(override, { isLastStep: index === last, isRootJob: job.needs.length === 0 });
          const effective = applyOverride([real], stepOverride)[0] ?? real;
          setupFailed = !effective.passed && (kind === 'checkout' || kind === 'install');
          await this.hold(schedule.holdFor(stepIndex, now()));
          stepIndex += 1;
          const stepEnd = now();
          emit({
            ...base,
            at: new Date(stepEnd).toISOString(),
            durationMs: stepEnd - stepStart,
            failures: effective.failures,
            index,
            job: job.name,
            kind: 'ci.step',
            output: effective.output,
            state: effective.passed ? 'passed' : 'failed',
            step: step.name,
          });
          failures.push(...effective.failures);
          passed &&= effective.passed;
        }
        jobPassed.set(job.id, passed);
        const jobEnd = now();
        emit({ ...base, at: new Date(jobEnd).toISOString(), durationMs: jobEnd - jobStart, job: job.name, kind: 'ci.job', needs: job.needs, state: passed ? 'passed' : 'failed' });
      }
    } catch (error) {
      if (error instanceof CancelledError || this.request.signal.aborted) {
        return this.cancel(workflow, base);
      }
      throw error;
    }
    const passed = [...jobPassed.values()].every(Boolean);
    const body =
      override?.outcome === 'fail' && override.reason !== null
        ? override.reason
        : statusBodyOf(failures, this.workspaces.map(({ name }) => name));
    const description = describeStatus(body);
    for (const job of workflow.jobs) {
      const state: StatusState = jobPassed.get(job.id) === true ? 'success' : 'failure';
      await this.post(job.name, state, body);
    }
    const endedAt = now();
    emit({ agentId: null, check: 'ci', detail: body, kind: 'check.run', pullRequest: this.pullRequest.number, state: passed ? 'passed' : 'failed' });
    emit({ ...base, at: new Date(endedAt).toISOString(), jobs: [], kind: 'ci.run', state: passed ? 'passed' : 'failed', workspaces: this.workspaces.map(({ name }) => name) });
    state.recordRun({ ...base, description, endedAt: new Date(endedAt).toISOString(), headSha: this.sha, startedAt: new Date(startedAt).toISOString(), state: passed ? 'success' : 'failure' });
    return { description, kind: 'finished', passed };
  }

  private async cancel(workflow: Workflow, base: { attempt: number; pullRequest: number; runId: string; sha: string }): Promise<RunOutcome> {
    const { emit, now, state } = this.environment;
    const reason: unknown = this.request.signal.reason;
    const body = `Cancelled: ${typeof reason === 'string' ? reason : 'the simulated CI stopped'}`;
    for (const job of workflow.jobs) {
      emit({ ...base, at: new Date(now()).toISOString(), durationMs: null, job: job.name, kind: 'ci.job', needs: job.needs, state: 'cancelled' });
      await this.post(job.name, 'error', body);
    }
    emit({ ...base, at: new Date(now()).toISOString(), jobs: [], kind: 'ci.run', state: 'cancelled', workspaces: [] });
    const last = state.lastRun(this.pullRequest.number);
    if (last?.headSha === this.sha) {
      state.recordRun({ ...last, description: describeStatus(body), endedAt: new Date(now()).toISOString(), state: 'error' });
    }
    return { kind: 'cancelled' };
  }

  private async hold(milliseconds: number): Promise<void> {
    if (milliseconds > 0) {
      await this.environment.sleep(milliseconds, this.request.signal);
    }
    this.throwIfCancelled();
  }

  private throwIfCancelled(): void {
    if (this.request.signal.aborted) {
      throw new CancelledError('cancelled');
    }
  }

  private async isOnMain(): Promise<boolean> {
    const result = await this.environment.shell.run('git', ['merge-base', '--is-ancestor', this.sha, 'origin/main'], { cwd: this.environment.root });
    return result.code === 0;
  }

  private async post(context: string, state: StatusState, body: string): Promise<void> {
    this.throwIfCancelledUnless(state === 'error');
    if (await this.isOnMain()) {
      return;
    }
    await this.environment.github.setStatus({
      context,
      description: describeStatus(body),
      sha: this.sha,
      state,
      targetUrl: this.environment.pullRequestUrl(this.pullRequest.number),
    });
  }

  private throwIfCancelledUnless(allowed: boolean): void {
    if (!allowed) {
      this.throwIfCancelled();
    }
  }

  private async exec(command: string, args: readonly string[], cwd: string) {
    const result = await this.environment.shell.run(command, args, { cwd, signal: this.request.signal });
    this.throwIfCancelled();
    return result;
  }

  private async runStep(kind: StepKind, job: WorkflowJob, jobPassed: ReadonlyMap<string, boolean>): Promise<StepResult> {
    switch (kind) {
      case 'checkout':
        return this.checkout();
      case 'install':
        return this.install();
      case 'prettier':
        return this.prettier();
      case 'eslint':
        return this.perWorkspace(async workspace => {
          const result = await this.exec('yarn', ['exec', 'eslint', '--format', 'json', '.'], this.workspacePath(workspace));
          return this.parsed(result, () => lintFailuresOf(result.stdout, this.worktreePath), `${workspace.name}: no lint errors`);
        });
      case 'cspell':
        return this.cspell();
      case 'typecheck':
        return this.perWorkspace(async workspace => {
          const result = await this.exec('yarn', ['run', 'typecheck'], this.workspacePath(workspace));
          return this.parsed(result, () => typeFailuresOf(`${result.stdout}\n${result.stderr}`, workspace.directory), `${workspace.name}: no type errors`);
        });
      case 'tests':
        return this.perWorkspace(async workspace => {
          const report = join(this.worktreePath, `.ci-vitest-${workspace.name.replace(/\W/g, '-')}.json`);
          const result = await this.exec('yarn', ['exec', 'vitest', 'run', '--reporter=json', `--outputFile=${report}`], this.workspacePath(workspace));
          const text = existsSync(report) ? readFileSync(report, 'utf8') : '';
          return this.parsed(result, () => (text === '' ? [] : testFailuresOf(text, this.worktreePath)), `${workspace.name}: tests passed`);
        });
      case 'require': {
        const failed = job.needs.filter(need => jobPassed.get(need) !== true);
        return failed.length === 0
          ? { failures: [], output: ['Every needed job passed.'], passed: true }
          : { failures: [], output: [`A needed job concluded as 'failure': ${failed.join(', ')}.`], passed: false };
      }
    }
  }

  private get worktreePath(): string {
    if (this.worktree === null) {
      throw new Error('the run has no worktree yet');
    }
    return this.worktree;
  }

  private workspacePath(workspace: ProductWorkspace): string {
    return join(this.worktreePath, workspace.directory);
  }

  private parsed(result: { code: number; stderr: string; stdout: string }, failuresOf: () => readonly Failure[], passedLine: string): StepResult {
    let failures: readonly Failure[] = [];
    try {
      failures = failuresOf();
    } catch {
      failures = [];
    }
    if (result.code !== 0 && failures.length === 0) {
      return resultOf([{ kind: 'error', message: tailOf(`${result.stdout}\n${result.stderr}`).join(' | ').slice(0, 300) || `exited ${result.code}` }], []);
    }
    return resultOf(failures, [passedLine]);
  }

  private async perWorkspace(check: (workspace: ProductWorkspace) => Promise<StepResult>): Promise<StepResult> {
    if (this.workspaces.length === 0) {
      return { failures: [], output: ['No product workspace changed; nothing to check.'], passed: true };
    }
    const results = await Promise.all(this.workspaces.map(check));
    return {
      failures: results.flatMap(({ failures }) => failures),
      output: results.flatMap(({ output }) => output).slice(0, MaxOutputLines),
      passed: results.every(({ passed }) => passed),
    };
  }

  private async checkout(): Promise<StepResult> {
    const directory = mkdtempSync(join(this.environment.temporaryDirectory, `pr-${this.pullRequest.number}-`));
    rmSync(directory, { force: true, recursive: true });
    const added = await this.exec('git', ['-c', 'core.hooksPath=/dev/null', 'worktree', 'add', '--detach', directory, this.sha], this.environment.root);
    if (added.code !== 0) {
      return resultOf([{ kind: 'error', message: tailOf(added.stderr).join(' | ') }], []);
    }
    this.worktree = realpathSync(directory);
    const diff = await this.exec('git', ['diff', '--name-only', `origin/main...${this.sha}`], this.environment.root);
    this.changedPaths = diff.stdout.split('\n').filter(path => path !== '');
    const all = readProductWorkspaces(directory, parseWorkflow(readFileSync(join(directory, WorkflowPath), 'utf8')).workspaces);
    this.workspaces = selectWorkspaces(all, this.changedPaths);
    return {
      failures: [],
      output: [
        `HEAD is now at ${this.sha.slice(0, 7)}`,
        `${this.changedPaths.length} changed file(s); checking ${this.workspaces.map(({ name }) => name).join(', ') || 'no product workspace'}`,
      ],
      passed: true,
    };
  }

  private async install(): Promise<StepResult> {
    const result = await this.exec('node', [SetupScript, '--install'], this.worktreePath);
    return existsSync(join(this.worktreePath, 'node_modules'))
      ? { failures: [], output: ['Dependencies installed.'], passed: true }
      : resultOf([{ kind: 'error', message: tailOf(`${result.stdout}\n${result.stderr}`).join(' | ') || 'install failed' }], []);
  }

  private get changedInWorkspaces(): readonly string[] {
    return this.changedPaths.filter(
      path => this.workspaces.some(workspace => isOwnedBy(path, workspace)) && existsSync(join(this.worktreePath, path)),
    );
  }

  private async prettier(): Promise<StepResult> {
    const files = this.changedInWorkspaces;
    if (files.length === 0) {
      return { failures: [], output: ['No changed file to check.'], passed: true };
    }
    const result = await this.exec('yarn', ['exec', 'prettier', '--check', '--ignore-unknown', ...files], this.worktreePath);
    return this.parsed(result, () => formatFailuresOf(`${result.stdout}\n${result.stderr}`), `${files.length} file(s) formatted`);
  }

  private async cspell(): Promise<StepResult> {
    const files = this.changedInWorkspaces;
    if (files.length === 0) {
      return { failures: [], output: ['No changed file to check.'], passed: true };
    }
    const result = await this.exec('yarn', ['exec', 'cspell', 'lint', '--no-progress', '--no-summary', ...files], this.worktreePath);
    return this.parsed(result, () => spellingFailuresOf(`${result.stdout}\n${result.stderr}`, this.worktreePath), `${files.length} file(s) spelled correctly`);
  }

  private async removeWorktree(): Promise<void> {
    if (this.worktree === null) {
      return;
    }
    await this.environment.shell.run('git', ['worktree', 'remove', '--force', this.worktree], { cwd: this.environment.root });
    rmSync(this.worktree, { force: true, recursive: true });
    await this.environment.shell.run('git', ['worktree', 'prune'], { cwd: this.environment.root });
    this.worktree = null;
  }
}
