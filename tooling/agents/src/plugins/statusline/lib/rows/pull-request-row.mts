import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import type { CommandOptions } from '@tooling/github/git/runner';

import type { Palette } from '../render/palette.mts';

const CacheMaxAgeMs = 60_000;
const LookupTimeoutMs = 3000;
export const DefaultGutter = 7;
const MinNumberWidth = 5;
const LineWidth = 100;
const MinTextWidth = 20;
const TitlePattern = /^([a-z]+)(\([^)]*\))?!?: (.*)$/;
const NumberPattern = /^\d+$/;
const LookupFormat = '"\\(.number)\\t\\(.title)\\t\\(.url)"';

interface PullRequestLookup {
  readonly number: string;
  readonly title: string;
  readonly url: string;
}

interface PullRequestRowOptions {
  readonly branch: string;
  readonly directory: string;
  readonly now: () => number;
  readonly runGh: (args: readonly string[], options: CommandOptions) => null | string;
  readonly temporaryDirectory: string;
}

const parseLookup = (text: string): null | PullRequestLookup => {
  const fields = text.trim().split('\t');
  const number = fields.at(0);
  const url = fields.at(-1);
  if (fields.length < 3 || number === undefined || url === undefined) {
    return null;
  }
  if (!NumberPattern.test(number)) {
    return null;
  }
  return { number, title: fields.slice(1, -1).join('\t'), url };
};

/**
 * Renders the pull request of the session's branch for the status line, as a linked number beside
 * its title.
 */
export class PullRequestRow {
  get gutter(): number {
    const lookup = this.lookup();
    if (lookup === null) {
      return DefaultGutter;
    }
    return Math.max(lookup.number.length + 1, MinNumberWidth) + 2;
  }
  private readonly options: PullRequestRowOptions;
  private resolved: null | { readonly value: null | PullRequestLookup } = null;

  constructor(options: PullRequestRowOptions) {
    this.options = options;
  }

  private static wrap(text: string, width: number): readonly string[] {
    const lines: string[] = [];
    let current = '';
    for (const word of text.split(' ')) {
      if (current !== '' && current.length + 1 + word.length > width) {
        lines.push(current);
        current = word;
      } else {
        current = current === '' ? word : `${current} ${word}`;
      }
    }
    lines.push(current);
    return lines;
  }

  render(palette: Palette): null | string {
    const lookup = this.lookup();
    if (lookup === null) {
      return null;
    }
    const match = TitlePattern.exec(lookup.title);
    const type = match?.at(1) ?? '';
    const text = match?.at(3) ?? lookup.title;
    const indent = this.gutter + (type === '' ? 0 : type.length + 1);
    const lines = PullRequestRow.wrap(text, Math.max(LineWidth - indent, MinTextWidth));
    const head =
      palette.pullRequest(palette.link(lookup.url, `#${lookup.number}`)) +
      ' '.repeat(Math.max(this.gutter - lookup.number.length - 1, 0)) +
      (type === '' ? '' : `${palette.separator(type)} `) +
      palette.text(lines.slice(0, 1).join(''));
    return [head, ...lines.slice(1).map(line => ' '.repeat(indent) + palette.text(line))].join(
      '\n',
    );
  }

  private load(): null | PullRequestLookup {
    if (this.options.branch === '') {
      return null;
    }
    const key = crypto
      .createHash('sha1')
      .update(`${this.options.directory}:${this.options.branch}`)
      .digest('hex')
      .slice(0, 12);
    const cache = path.join(this.options.temporaryDirectory, `claude-statusline-pr-${key}`);
    const stats = fs.statSync(cache, { throwIfNoEntry: false });
    if (stats === undefined || this.options.now() - stats.mtimeMs > CacheMaxAgeMs) {
      return parseLookup(this.refresh(cache));
    }
    return parseLookup(this.readCache(cache));
  }

  private lookup(): null | PullRequestLookup {
    this.resolved ??= { value: this.load() };
    return this.resolved.value;
  }

  private readCache(cache: string): string {
    try {
      return fs.readFileSync(cache, 'utf8');
    } catch (error) {
      stdout.warn('The status line could not read its pull request cache', { cause: error });
      return '';
    }
  }

  private refresh(cache: string): string {
    const args = ['pr', 'view', '--json', 'number,title,url', '--jq', LookupFormat];
    const output = this.options.runGh(args, {
      cwd: this.options.directory,
      timeout: LookupTimeoutMs,
    });
    const contents = output !== null && parseLookup(output) !== null ? output.trim() : '';
    this.writeCache(cache, contents);
    return contents;
  }

  private writeCache(cache: string, contents: string): void {
    try {
      fs.writeFileSync(cache, contents);
    } catch (error) {
      stdout.warn('The status line could not write its pull request cache', { cause: error });
    }
  }
}
