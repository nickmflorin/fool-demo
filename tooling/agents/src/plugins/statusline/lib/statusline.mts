import { stdout } from '@larder/node-lib/output/stdout';
import type { ghOrNull, gitOrNull } from '@tooling/github/git/runner';

import type { StatuslineConfig } from './config.mts';
import type { StatusInputReader } from './status-input.mts';

import { PendingDecisions } from './indicators/pending-decisions.mts';
import { UnsavedWork } from './indicators/unsaved-work.mts';
import { Palette } from './render/palette.mts';
import { ActivityRecord, ActivityRow } from './rows/activity-row.mts';
import { IdentityRow } from './rows/identity-row.mts';
import { IndicatorsRow } from './rows/indicators-row.mts';
import { DefaultGutter, PullRequestRow } from './rows/pull-request-row.mts';
import { RulesRow } from './rows/rules-row.mts';
import { RulesUsage } from './rules-usage.mts';

interface StatuslineOptions {
  readonly branch: string;
  readonly clock: () => number;
  readonly config: StatuslineConfig;
  readonly dataDirectory: string;
  readonly input: StatusInputReader;
  readonly runGh: typeof ghOrNull;
  readonly runGit: typeof gitOrNull;
  readonly temporaryDirectory: string;
  readonly topLevel: null | string;
}

interface ResolvedPullRequest {
  readonly gutter: number;
  readonly row: PullRequestRow;
}

const RowSeparator = '\n';

const attempt = <Rendered,>(label: string, render: () => Rendered): null | Rendered => {
  try {
    return render();
  } catch (error) {
    stdout.warn(`The status line dropped its ${label}`, { cause: error });
    return null;
  }
};

/**
 * Renders the status line for a session as its rows joined by newlines, or as an empty string when
 * the status line is turned off.
 */
export class Statusline {
  private readonly options: StatuslineOptions;

  constructor(options: StatuslineOptions) {
    this.options = options;
  }

  public render(): string {
    if (!this.options.config.isEnabled()) {
      return '';
    }
    const palette = new Palette(this.options.config.theme);
    const unsavedWork = attempt(
      'unsaved-work reading',
      () => new UnsavedWork(this.options.input.directory, this.options.runGit),
    );
    const pullRequest = attempt('pull request lookup', () => this.pullRequestRow());
    return [
      unsavedWork === null ? '' : this.identity(palette, unsavedWork),
      this.activity(palette, pullRequest),
      ...this.rules(palette, pullRequest),
      unsavedWork === null ? '' : this.indicators(palette, unsavedWork, pullRequest),
    ]
      .filter(row => row !== '')
      .join(RowSeparator);
  }

  private activity(palette: Palette, pullRequest: null | ResolvedPullRequest): string {
    if (pullRequest === null || !this.options.config.shows('activity')) {
      return '';
    }
    return (
      attempt('activity row', () =>
        new ActivityRow({
          pullRequest: pullRequest.row,
          record: new ActivityRecord({
            sessionId: this.options.input.sessionId,
            temporaryDirectory: this.options.temporaryDirectory,
          }),
        }).render(palette),
      ) ?? ''
    );
  }

  private identity(palette: Palette, unsavedWork: UnsavedWork): string {
    return (
      attempt('identity row', () =>
        new IdentityRow({
          branch: this.options.branch,
          config: this.options.config,
          input: this.options.input,
          runGit: this.options.runGit,
          temporaryDirectory: this.options.temporaryDirectory,
          topLevel: this.options.topLevel,
          unsavedWork,
        }).render(palette),
      ) ?? ''
    );
  }

  private indicators(
    palette: Palette,
    unsavedWork: UnsavedWork,
    pullRequest: null | ResolvedPullRequest,
  ): string {
    return (
      attempt('indicators row', () =>
        new IndicatorsRow({
          config: this.options.config,
          decisions: new PendingDecisions(this.options.input.sessionId, this.options.dataDirectory),
          gutter: pullRequest?.gutter ?? DefaultGutter,
          unsavedWork,
        }).render(palette),
      ) ?? ''
    );
  }

  private pullRequestRow(): ResolvedPullRequest {
    const row = new PullRequestRow({
      branch: this.options.config.shows('pr') ? this.options.branch : '',
      directory: this.options.input.directory,
      now: this.options.clock,
      runGh: this.options.runGh,
      temporaryDirectory: this.options.temporaryDirectory,
    });
    return { gutter: row.gutter, row };
  }

  private rules(palette: Palette, pullRequest: null | ResolvedPullRequest): readonly string[] {
    if (pullRequest === null || !this.options.config.shows('rules')) {
      return [];
    }
    return (
      attempt('rules rows', () => {
        const usage = new RulesUsage({
          sessionId: this.options.input.sessionId,
          temporaryDirectory: this.options.temporaryDirectory,
          transcriptPath: this.options.input.transcriptPath,
        });
        const totals = usage.load();
        if (totals === null) {
          return [];
        }
        const { distinct, primary, subagents } = new RulesRow({
          gutter: pullRequest.gutter,
          reportPath: usage.reportPath,
          usage: totals,
        }).render(palette);
        return [primary, distinct, subagents];
      }) ?? []
    );
  }
}
