import { appendFileSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';

import { toPosixPath } from '@tooling/lib/fs';
import type { ILintReport } from '@tooling/monorepo/model';

import type { FormatterSettings } from './options.mts';

import { renderConsole } from './console.mts';
import { renderMarkdown } from './markdown.mts';

/**
 * Defines one rendering of a lint report.
 */
export interface RenderRequest {
  /**
   * Whether the console text is coloured.
   */
  readonly color: boolean;
  /**
   * The directory ESLint ran in, which the console's paths are shown from and the summary is
   * labelled by.
   */
  readonly cwd: string;
  readonly report: ILintReport;
  /**
   * The repository root the report's paths are relative to.
   */
  readonly root: string;
  readonly settings: FormatterSettings;
}

const isOutside = (path: string): boolean =>
  path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path);

/**
 * Decides whether output is coloured: never where `NO_COLOR` is set to a non-empty value, and
 * otherwise where `FORCE_COLOR` is set to anything but `0` or the output is a terminal.
 *
 * GitHub Actions runs a step with no terminal attached, so a CI log is coloured only through
 * `FORCE_COLOR`.
 */
export const isColorEnabled = (environment: NodeJS.ProcessEnv, isTerminal: boolean): boolean => {
  if (environment.NO_COLOR !== undefined && environment.NO_COLOR !== '') {
    return false;
  }
  return (environment.FORCE_COLOR !== undefined && environment.FORCE_COLOR !== '0') || isTerminal;
};

const markdownNoticeOf = (file: string, markdown: string): null | string => {
  if (markdown === '') {
    return null;
  }
  try {
    appendFileSync(file, markdown);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return `The markdown summary could not be written to ${file}: ${reason}`;
  }
  return null;
};

/**
 * Renders a lint report as console text, and appends its markdown summary to the file the settings
 * name, where they name one.
 */
export const renderReport = ({ color, cwd, report, root, settings }: RenderRequest): string => {
  const digest = report.digest(settings.digest);
  const tracksChangedLines = settings.digest.changedLines !== null;
  const markdownNotice =
    settings.markdownFile === null
      ? null
      : markdownNoticeOf(
          settings.markdownFile,
          renderMarkdown(digest, {
            label: toPosixPath(relative(root, cwd)) || '.',
            tracksChangedLines,
          }),
        );
  const notices = [settings.notice, markdownNotice].filter(notice => notice !== null);
  return renderConsole(digest, {
    color,
    displayPathOf: file => {
      const fromCwd = relative(cwd, join(root, file));
      return isOutside(fromCwd) ? file : toPosixPath(fromCwd);
    },
    notice: notices.length === 0 ? null : notices.join('\n'),
    tracksChangedLines,
  });
};
