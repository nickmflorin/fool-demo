import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import type { PreToolUseOutput } from '@tooling/lib/claude-hooks';
import { denial, field, stringField } from '@tooling/lib/claude-hooks';
import { RuleCorpora } from '@tooling/monorepo/config/rules';
import { ExternalSourcesLedgerPath } from '@tooling/monorepo/config/wiki';
import { LibraryRule, RuleStem } from '@tooling/monorepo/model';

import { findStems } from '../../../rules/index.mts';

const LedgerLink = /(?<=\]\()https:\/\/[^\s)]+/g;

/**
 * Defines the hosts that serve many owners' content, where a source is scoped to the owner and
 * repository its link names rather than to the host.
 *
 * Anyone can publish under such a host, so a fetch of a path they own reaches them, query string
 * and all.
 */
const MultiTenantHosts: ReadonlySet<string> = new Set(['github.com']);

const FetchRoute =
  'A review agent fetches only the documentation the corpus names: a URL a lens lists under ' +
  `\`sources\`, or one on a site ${ExternalSourcesLedgerPath} links. The agent files are under ` +
  '.claude/agents/.';

/**
 * Defines one site a review agent may fetch from, as a lens source or the ledger names it.
 */
export interface AllowedSource {
  readonly hostname: string;
  /**
   * The path a fetched URL has to sit under, or empty where the whole host is allowed.
   */
  readonly pathPrefix: string;
}

const fetchRefusal = (what: string): string =>
  `review-agent-read-only: refused ${what}. ${FetchRoute}`;

const allowedSourceOf = (url: URL): AllowedSource => ({
  hostname: url.hostname,
  pathPrefix: MultiTenantHosts.has(url.hostname)
    ? url.pathname.split('/').slice(0, 3).join('/')
    : '',
});

/**
 * Reads the sites a review agent may fetch from: every URL a lens lists under `sources`, and every
 * site the ledger's table links.
 *
 * @param {string} repoRoot The checkout to read the corpus from.
 *
 * @returns {AllowedSource[]}
 *   One entry per https URL, scoped to its host or, on a multi-tenant host, to the owner and
 *   repository it names.
 */
export const readAllowedSources = (repoRoot: string): AllowedSource[] => {
  const ledgerUrls = readFileSync(join(repoRoot, ExternalSourcesLedgerPath), 'utf8')
    .split('\n')
    .filter(line => line.startsWith('|'))
    .flatMap(line => line.match(LedgerLink) ?? []);
  const lensUrls = RuleCorpora.flatMap(corpus =>
    findStems('rules', repoRoot, corpus)
      .stems.filter(stem => RuleStem.of(stem).isLens)
      .flatMap(stem => LibraryRule.at(repoRoot, { corpus, stem }).sources),
  );
  return [...ledgerUrls, ...lensUrls]
    .filter(url => URL.canParse(url))
    .map(url => new URL(url))
    .filter(url => url.protocol === 'https:')
    .map(allowedSourceOf);
};

const allowedSourcesOrNull = (repoRoot: string): null | readonly AllowedSource[] => {
  try {
    return readAllowedSources(repoRoot);
  } catch (error) {
    stdout.warn(`The review-agent-read-only hook read no allowed sources: ${messageOf(error)}`);
    return null;
  }
};

const allows =
  (target: URL) =>
  ({ hostname, pathPrefix }: AllowedSource): boolean =>
    hostname === target.hostname &&
    (pathPrefix === '' ||
      target.pathname === pathPrefix ||
      target.pathname.startsWith(`${pathPrefix}/`));

const reasonForFetch = (url: string, sources: readonly AllowedSource[]): null | string => {
  const target = URL.canParse(url) ? new URL(url) : null;
  if (target?.protocol !== 'https:') {
    return fetchRefusal(`a fetch of ${url}, which is not an https URL`);
  }
  return sources.some(allows(target))
    ? null
    : fetchRefusal(
        `a fetch of ${target.hostname}${target.pathname}, which no lens source or ledger entry ` +
          'names',
      );
};

/**
 * Decides a review agent's `WebFetch`: a denial for a URL that is not on a site the corpus names,
 * and nothing for a call that carries no URL.
 *
 * @param {unknown} payload The parsed payload of the call.
 * @param {string} repoRoot The checkout the allowed sources are read from.
 *
 * @returns {PreToolUseOutput | null} The denial, or null for none.
 */
export const decideFetch = (payload: unknown, repoRoot: string): null | PreToolUseOutput => {
  const url = stringField(field(payload, 'tool_input'), 'url');
  if (url === undefined) {
    return null;
  }
  const sources = allowedSourcesOrNull(repoRoot);
  if (sources === null) {
    return denial(fetchRefusal('a fetch, because the sites it may reach could not be read'));
  }
  const reason = reasonForFetch(url, sources);
  return reason === null ? null : denial(reason);
};
