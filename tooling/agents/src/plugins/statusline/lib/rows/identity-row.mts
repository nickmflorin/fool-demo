import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';

import type { StatuslineConfig } from '../config.mts';
import type { GitRunner, UnsavedWork } from '../indicators/unsaved-work.mts';
import type { Palette } from '../render/palette.mts';
import type { StatusInputReader } from '../status-input.mts';

interface IdentityRowOptions {
  readonly branch: string;
  readonly config: StatuslineConfig;
  readonly input: StatusInputReader;
  readonly runGit: GitRunner;
  readonly temporaryDirectory: string;
  readonly topLevel: null | string;
  readonly unsavedWork: UnsavedWork;
}

const DiffLineLimit = 1500;
const ReportKeyLength = 12;
const ReportFileMode = 0o600;
const GitStateSeparator = '   ';

const isString = (value: null | string): value is string => value !== null;

/**
 * Renders the first row of the status line, which names the session's model, checkout and branch
 * and shows the state of its git work.
 */
export class IdentityRow {
  private readonly branch: string;
  private readonly config: StatuslineConfig;
  private readonly input: StatusInputReader;
  private readonly runGit: GitRunner;
  private readonly temporaryDirectory: string;
  private readonly topLevel: null | string;
  private readonly unsavedWork: UnsavedWork;

  constructor({
    branch,
    config,
    input,
    runGit,
    temporaryDirectory,
    topLevel,
    unsavedWork,
  }: IdentityRowOptions) {
    this.branch = branch;
    this.config = config;
    this.input = input;
    this.runGit = runGit;
    this.temporaryDirectory = temporaryDirectory;
    this.topLevel = topLevel;
    this.unsavedWork = unsavedWork;
  }

  public render(palette: Palette): string {
    const identity = [
      this.config.shows('model') ? palette.model(this.input.model) : null,
      this.config.shows('checkout') ? this.checkoutSegment(palette) : null,
      this.config.shows('branch') && this.branch !== '' ? palette.git(`⎇ ${this.branch}`) : null,
    ]
      .filter(isString)
      .join(palette.bar);
    const gitState =
      this.config.shows('git') && this.branch !== '' ? this.gitState(palette, this.branch) : '';
    if (gitState === '') {
      return identity;
    }
    return identity === '' ? gitState : `${identity}${GitStateSeparator}${gitState}`;
  }

  private changedSegment(palette: Palette, key: string): string {
    const count = this.unsavedWork.changedFiles;
    return this.reportSegment(
      palette,
      `${count} ${count === 1 ? 'changed file' : 'changed files'}`,
      this.writeReportOnChange(
        `claude-uncommitted-${key}.md`,
        this.git(['status', '--porcelain']) ?? '',
        () => this.uncommittedReport(),
      ),
    );
  }

  private checkoutSegment(palette: Palette): null | string {
    if (this.topLevel === null || this.topLevel === '') {
      return null;
    }
    const kind =
      fs.lstatSync(path.join(this.topLevel, '.git'), { throwIfNoEntry: false })?.isFile() === true
        ? `worktree ${path.basename(this.topLevel)}`
        : 'main checkout';
    const subdirectory = path.relative(this.topLevel, this.input.directory);
    return palette.dim(
      subdirectory === '' || subdirectory.startsWith('..') ? kind : `${kind}/${subdirectory}`,
    );
  }

  private diffAgainstHead(): string {
    return (this.git(['diff', 'HEAD']) ?? '').split('\n').slice(0, DiffLineLimit).join('\n');
  }

  private git(args: readonly string[]): null | string {
    return this.runGit(args, { cwd: this.input.directory })?.trim() ?? null;
  }

  private gitState(palette: Palette, branch: string): string {
    const key = crypto
      .createHash('sha1')
      .update(`${this.input.directory}:${branch}`)
      .digest('hex')
      .slice(0, ReportKeyLength);
    const parts = [
      this.unsavedWork.changedFiles > 0 ? this.changedSegment(palette, key) : null,
      this.unsavedWork.unpushedCommits > 0 ? this.unpushedSegment(palette, key) : null,
      this.unsavedWork.hasUpstream ? null : palette.dim('no upstream'),
    ].filter(isString);
    if (parts.length > 0) {
      return parts.join(' ');
    }
    if (!this.unsavedWork.isKnown) {
      return palette.dirty('?');
    }
    return palette.dim('✓');
  }

  private lastStamp(stampPath: string): null | string {
    if (fs.statSync(stampPath, { throwIfNoEntry: false }) === undefined) {
      return null;
    }
    try {
      return fs.readFileSync(stampPath, 'utf8');
    } catch (error) {
      stdout.warn(`The status line could not read ${stampPath}`, { cause: error });
      return null;
    }
  }

  private reportSegment(palette: Palette, text: string, reportPath: null | string): string {
    return palette.dirty(reportPath === null ? text : palette.link(`file://${reportPath}`, text));
  }

  private uncommittedReport(): string {
    const sections = [
      '# Uncommitted changes',
      `\n## Files\n\n\`\`\`\n${this.git(['status', '--short']) ?? ''}\n\`\`\``,
      `\n## Summary against HEAD\n\n\`\`\`\n${this.git(['diff', 'HEAD', '--stat']) ?? ''}\n\`\`\``,
      '\n## Diff against HEAD (untracked files are listed above, not shown here)\n\n' +
        `\`\`\`diff\n${this.diffAgainstHead()}\n\`\`\``,
    ];
    return `${sections.join('\n')}\n`;
  }

  private unpushedSegment(palette: Palette, key: string): string {
    const count = this.unsavedWork.unpushedCommits;
    const range = this.unsavedWork.hasUpstream ? ['@{u}..HEAD'] : ['HEAD', '--not', '--remotes'];
    const log = this.git(['log', '--stat', '--format=%n%h %s', ...range]) ?? '';
    return this.reportSegment(
      palette,
      `${count} ${count === 1 ? 'commit' : 'commits'}`,
      this.writeReport(
        `claude-unpushed-${key}.md`,
        `# Unpushed commits\n\n\`\`\`\n${log}\n\`\`\`\n`,
      ),
    );
  }

  private writeReport(fileName: string, content: string): null | string {
    const reportPath = path.join(this.temporaryDirectory, fileName);
    try {
      fs.writeFileSync(reportPath, content, { mode: ReportFileMode });
    } catch (error) {
      stdout.warn(`The status line could not write ${reportPath}`, { cause: error });
      return null;
    }
    return reportPath;
  }

  private writeReportOnChange(
    fileName: string,
    stamp: string,
    buildReport: () => string,
  ): null | string {
    const reportPath = path.join(this.temporaryDirectory, fileName);
    const stampPath = `${reportPath}.stamp`;
    const digest = crypto.createHash('sha1').update(stamp).digest('hex');
    if (this.lastStamp(stampPath) === digest && fs.existsSync(reportPath)) {
      return reportPath;
    }
    const written = this.writeReport(fileName, buildReport());
    if (written !== null) {
      this.writeReport(`${fileName}.stamp`, digest);
    }
    return written;
  }
}
