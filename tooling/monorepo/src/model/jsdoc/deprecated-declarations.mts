import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { RunCommand } from '@tooling/lib/processes';
import { runToEnd } from '@tooling/lib/processes';

import type { JsdocBlock } from './blocks.mts';

import { GitGrepError } from '../../errors/index.mts';
import { Lazy } from '../base/index.mts';

import { parseJsdocBlocks } from './blocks.mts';

/**
 * Defines what {@link DeprecatedDeclarations} is built over: the checkout root it searches and the
 * runner of its `git grep`.
 */
export interface DeprecatedDeclarationsOptions {
  readonly root: string;
  readonly run: RunCommand;
}

const DeprecatedTag = 'deprecated';

const DeprecatedTagText = `@${DeprecatedTag}`;

const SourcePathspecs = Object.freeze([
  '*.cjs',
  '*.cts',
  '*.js',
  '*.jsx',
  '*.mjs',
  '*.mts',
  '*.ts',
  '*.tsx',
] as const);

const GitGrepNoMatchStatus = 1;

const DeclaredName =
  /^(?:(?:export|default|declare|abstract|async|const)\s+)*(?:class|interface|enum|type|namespace|function\s*\*?|const|let|var)\s+([\w$]+)/;

const MemberName =
  /^(?:(?:public|private|protected|static|readonly|override|abstract|declare|accessor|async|get|set)\s+)*#?([\w$]+)\s*(?:[?!]?\s*[:(<=;,]|$)/;

const deprecatedNameOf = ({ declaration, owner }: JsdocBlock): string[] => {
  const declared = DeclaredName.exec(declaration)?.at(1);
  if (declared !== undefined) {
    return [declared];
  }
  const member = MemberName.exec(declaration)?.at(1);
  if (member === undefined) {
    return [];
  }
  return [owner === null ? member : `${owner}.${member}`];
};

/**
 * Lists the names of the declarations whose JSDoc block carries `@deprecated`, across the tracked
 * source files of a checkout. A member is named `Owner.member`.
 */
export class DeprecatedDeclarations {
  readonly #names = new Lazy((): string[] =>
    [...new Set(this.#paths().flatMap(path => this.#namesIn(path)))].toSorted(),
  );
  readonly #root: string;
  readonly #run: RunCommand;

  private constructor({ root, run }: DeprecatedDeclarationsOptions) {
    this.#root = root;
    this.#run = run;
  }

  public get names(): string[] {
    return this.#names.value;
  }

  #namesIn(path: string): string[] {
    return parseJsdocBlocks(readFileSync(join(this.#root, path), 'utf8'), {
      isTsx: path.endsWith('.tsx'),
    }).flatMap(block => (block.tags.includes(DeprecatedTag) ? deprecatedNameOf(block) : []));
  }

  #paths(): string[] {
    const result = runToEnd(
      this.#run,
      ['git', 'grep', '-l', '-z', '-F', DeprecatedTagText, '--', ...SourcePathspecs],
      { cwd: this.#root },
    );
    if (result.status === GitGrepNoMatchStatus) {
      return [];
    }
    if (result.status !== 0) {
      throw new GitGrepError({ pattern: DeprecatedTagText, result });
    }
    return result.stdout.split('\0').filter(path => path !== '');
  }

  public static at(options: DeprecatedDeclarationsOptions): DeprecatedDeclarations {
    return new DeprecatedDeclarations(options);
  }
}
