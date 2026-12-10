import { existsSync, readFileSync } from 'node:fs';

import type { GeneratedPageId } from '@tooling/monorepo/config/pages';
import { GeneratedPages } from '@tooling/monorepo/config/pages';
import type { IRepository } from '@tooling/monorepo/model';
import { GeneratedFiles, Repository } from '@tooling/monorepo/model';
import { formatMarkdown } from '@tooling/prettier/format-markdown';

import type { RegionQuery } from './markers.mts';

import { compareRows, findRegion, pageWithBody, replaceRegionBody } from './markers.mts';

interface SyncGeneratedPageOptions {
  readonly check: boolean;
  readonly page: GeneratedPageId;
  readonly rendered: string;
  readonly repository?: IRepository;
  readonly source: string;
}

interface GeneratedPageOutcome {
  /**
   * The code the command exits with.
   */
  readonly code: 0 | 1;
  /**
   * The one line the command prints.
   */
  readonly message: string;
}

interface PublishPageOptions {
  readonly check: boolean;
  readonly path: string;
  readonly rendered: string;
  readonly repository: IRepository;
  readonly runCommand: string;
  readonly source: string;
}

const publishPage = async ({
  check,
  path,
  rendered,
  repository,
  runCommand,
  source,
}: PublishPageOptions): Promise<GeneratedPageOutcome> => {
  const files = GeneratedFiles.of([{ content: await formatMarkdown(rendered), path }]);
  if (!check) {
    files.write(repository);
    return { code: 0, message: `✅ wrote ${path} from ${source}` };
  }
  return files.check(repository, { ignoresSurroundingWhitespace: true, runCommand, source });
};

interface MissingRegionMessageOptions {
  readonly name: string;
  readonly path: string;
}

const missingRegionMessage = ({ name, path }: MissingRegionMessageOptions): string =>
  `${path} has no generated region named "${name}": add its opening and closing markers.`;

/**
 * Writes a generated page laid out by the repository's Prettier, or under `--check` compares the
 * committed page with what the generator renders, ignoring surrounding whitespace.
 *
 * @param {SyncGeneratedPageOptions} options
 *   The page's id, its rendering, the mode and the repository it is written in.
 *
 * @returns {Promise<GeneratedPageOutcome>} The exit code and the line to print.
 */
export const syncGeneratedPage = async ({
  check,
  page,
  rendered,
  repository = Repository.current(),
  source,
}: SyncGeneratedPageOptions): Promise<GeneratedPageOutcome> => {
  const { command, path } = GeneratedPages.get(page);
  return publishPage({ check, path, rendered, repository, runCommand: command, source });
};

interface SyncPageRegionsOptions {
  readonly check: boolean;
  readonly path: string;
  readonly regions: readonly { readonly body: string; readonly name: string }[];
  readonly repository: IRepository;
  readonly runCommand: string;
  readonly source: string;
}

/**
 * Writes the body of each named region into a generated page that already holds its markers, or
 * under `--check` compares the committed page with the result, ignoring surrounding whitespace.
 * Nothing is written where the page lacks a region's markers, and the outcome names each region it
 * lacks.
 *
 * @param {SyncPageRegionsOptions} options
 *   The page's path, the regions' bodies, the mode, the repository it is written in, and the
 *   command and source the verdict names.
 *
 * @returns {Promise<GeneratedPageOutcome>} The exit code and the line to print.
 */
export const syncPageRegions = async ({
  check,
  path,
  regions,
  repository,
  runCommand,
  source,
}: SyncPageRegionsOptions): Promise<GeneratedPageOutcome> => {
  const absolute = repository.resolve(path);
  const committed = existsSync(absolute) ? readFileSync(absolute, 'utf8') : '';
  const { absent, page: rendered } = regions.reduce<{
    readonly absent: readonly string[];
    readonly page: string;
  }>(
    (state, { body, name }) => {
      const page = replaceRegionBody({ body, name, page: state.page });
      return page === null
        ? { absent: [...state.absent, name], page: state.page }
        : { absent: state.absent, page };
    },
    { absent: [], page: committed },
  );
  if (absent.length > 0) {
    return {
      code: 1,
      message: absent.map(name => missingRegionMessage({ name, path })).join('\n'),
    };
  }
  return publishPage({ check, path, rendered, repository, runCommand, source });
};

/**
 * Defines what a region's renderer returns to {@link syncRegion}.
 */
export interface RegionRendering {
  readonly body: string;
  readonly expectedKeys: readonly string[];
  readonly source: string;
}

interface SyncRegionOptions {
  readonly check: boolean;
  readonly page: GeneratedPageId;
  readonly region: RegionQuery['name'];
  readonly render: (currentBody: null | string) => RegionRendering;
  readonly repository?: IRepository;
}

export interface RegionSyncOutcome {
  /**
   * The code the command exits with.
   */
  readonly code: 0 | 1;
  /**
   * The lines the command prints, the first being the verdict.
   */
  readonly messages: readonly string[];
}

/**
 * Writes a generated region into its page, or under `--check` fails on a row the page lacks, a row
 * it holds in excess and any other difference from what the source renders. Nothing is written
 * where the page lacks the region's markers, and the outcome names the region.
 *
 * @param {SyncRegionOptions} options
 *   The page's id, the region, its renderer, the mode and the repository it is written in.
 *
 * @returns {Promise<RegionSyncOutcome>} The exit code and the lines to print.
 */
export const syncRegion = async ({
  check,
  page,
  region,
  render,
  repository = Repository.current(),
}: SyncRegionOptions): Promise<RegionSyncOutcome> => {
  const { path } = GeneratedPages.get(page);
  const absolute = repository.resolve(path);
  const parts = findRegion({
    name: region,
    page: existsSync(absolute) ? readFileSync(absolute, 'utf8') : '',
  });
  if (parts === null) {
    return { code: 1, messages: [missingRegionMessage({ name: region, path })] };
  }
  const { body, expectedKeys, source } = render(parts.body);
  const outcome = await syncGeneratedPage({
    check,
    page,
    rendered: pageWithBody({ body, name: region, parts }),
    repository,
    source,
  });
  if (outcome.code === 0) {
    return { code: 0, messages: [outcome.message] };
  }
  const { extra, missing } = compareRows({ body: parts.body, expected: expectedKeys });
  return {
    code: 1,
    messages: [
      outcome.message,
      ...missing.map(key => `  missing row: ${key}`),
      ...extra.map(key => `  extra row: ${key}`),
    ],
  };
};
