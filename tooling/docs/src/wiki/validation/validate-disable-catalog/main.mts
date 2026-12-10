import { messageOf } from '@larder/node-lib/errors';
import { DisableCatalog, DisableCategory } from '@tooling/eslint/disable-catalog';
import { runValidator } from '@tooling/lib/validator';
import { CatalogCopies } from '@tooling/monorepo/config/wiki';
import type { IRepository, IRuleFile, RuleTreeKey } from '@tooling/monorepo/model';
import { Repository } from '@tooling/monorepo/model';

/**
 * Defines one prose copy that renders the catalog.
 */
export interface CatalogCopy {
  readonly file: IRuleFile;
  /**
   * The repository-relative path the copy is reported under.
   */
  readonly path: string;
}

/**
 * Reads the prose copies that render the catalog in a checkout, in the order {@link CatalogCopies}
 * lists their trees.
 *
 * @returns {CatalogCopy[]} One copy per tree.
 */
export const catalogCopiesOf = (repository: IRepository): CatalogCopy[] => {
  const rule = repository.rule(CatalogCopies.rule);
  const copies = {
    ['instructions']: {
      file: rule.mirrorFile,
      path: rule.mirrorPath,
    },
    ['rules']: { file: rule, path: rule.path },
    ['wiki']: {
      file: rule.wikiFile,
      path: rule.wikiPath,
    },
  } satisfies Record<RuleTreeKey, CatalogCopy>;
  return CatalogCopies.trees.map(tree => copies[tree]);
};

const BeginMarker = '<!-- disable-catalog:begin -->';
const EndMarker = '<!-- disable-catalog:end -->';

/**
 * Defines a catalog as this check reads it.
 *
 * The category is a string rather than a member of {@link DisableCategory}, so a catalog holding an
 * entry the published one is not allowed to can still be handed to {@link catalogSets}.
 */
export type CatalogShape = Readonly<Record<string, { readonly category: string }>>;

/**
 * Defines a catalog partitioned into the two categories the prose renders.
 */
export interface CatalogSets {
  readonly limited: readonly string[];
  readonly limitedTestOnly: readonly string[];
}

/**
 * Extracts the marked catalog region from a prose body.
 *
 * @throws {Error}
 *   If the region is absent or malformed, because a missing marker must fail rather than skip.
 */
export const extractCatalogRegion = (body: string): string => {
  const begin = body.indexOf(BeginMarker);
  const end = body.indexOf(EndMarker);
  if (begin === -1 || end === -1 || end < begin) {
    throw new Error('no complete disable-catalog marker region');
  }
  return body.slice(begin + BeginMarker.length, end);
};

/**
 * Parses the two category lists out of a marked region.
 *
 * @throws {Error} If a list item appears before any category heading, or a category is empty.
 */
export const parseCatalogLists = (region: string): CatalogSets => {
  const limited: string[] = [];
  const limitedTestOnly: string[] = [];
  let current: null | string[] = null;
  for (const line of region.split('\n')) {
    if (line.trim().startsWith('**Limited (test only)**')) {
      current = limitedTestOnly;
      continue;
    }
    if (line.trim().startsWith('**Limited**')) {
      current = limited;
      continue;
    }
    const ruleId = /^\s*-\s*`([^`]+)`\s*$/.exec(line)?.at(1);
    if (ruleId !== undefined) {
      if (current === null) {
        throw new Error(`list item \`${ruleId}\` appears before any category heading`);
      }
      current.push(ruleId);
      continue;
    }
    /* Prose closes the list it follows, so a backticked rule named in a paragraph below the lists
       is rejected rather than absorbed into the last category. A blank line is not prose: markdown
       separates loose list items with them. */
    if (line.trim() !== '') {
      current = null;
    }
  }
  if (limited.length === 0 || limitedTestOnly.length === 0) {
    throw new Error('a category list is empty or missing');
  }
  return { limited, limitedTestOnly };
};

/**
 * Partitions a catalog's rule ids by the two rendered categories, for comparison against the prose.
 *
 * An entry carrying neither rendered category is not skipped. The `Never` category is the one with
 * nothing to render, because it is what an uncatalogued rule already answers, so an entry declaring
 * it explicitly is dropped deliberately. Anything else is a category no prose list renders and no
 * consumer understands, and dropping it silently would leave the closed catalog holding an entry
 * this check reports as agreeing with prose that never mentions it. Such a silent drop is a
 * fail-open in the one file whose header forbids exactly that.
 *
 * @throws {Error} If an entry carries a category outside {@link DisableCategory}.
 */
export const catalogSets = (catalog: CatalogShape = DisableCatalog): CatalogSets => {
  const limited: string[] = [];
  const limitedTestOnly: string[] = [];
  for (const [ruleId, entry] of Object.entries(catalog)) {
    if (entry.category === DisableCategory.Limited) {
      limited.push(ruleId);
    } else if (entry.category === DisableCategory.LimitedTestOnly) {
      limitedTestOnly.push(ruleId);
    } else if (entry.category !== DisableCategory.Never) {
      throw new Error(
        `catalog entry \`${ruleId}\` carries category "${entry.category}", which is not one of ` +
          `${Object.values(DisableCategory)
            .map(category => `"${category}"`)
            .join(', ')}`,
      );
    }
  }
  return { limited, limitedTestOnly };
};

/**
 * Compares two id sets and reports each direction of drift.
 *
 * Mutual containment is not set equality, and the difference is reachable here: a rule id the prose
 * lists twice is contained by the module and contains it right back, so a duplicate would compare
 * clean. The duplicate check is what closes that, and it reports the id rather than a size
 * mismatch, because a count nobody can act on is not an error message.
 */
export const compareSets = (
  label: string,
  category: string,
  prose: readonly string[],
  module: readonly string[],
): string[] => {
  const errors: string[] = [];
  const proseSet = new Set(prose);
  const moduleSet = new Set(module);

  const duplicated = [...new Set(prose.filter((id, index) => prose.indexOf(id) !== index))];
  for (const ruleId of duplicated) {
    errors.push(`${label}: prose lists \`${ruleId}\` (${category}) more than once`);
  }

  for (const ruleId of moduleSet) {
    if (!proseSet.has(ruleId)) {
      errors.push(
        `${label}: catalog module holds \`${ruleId}\` (${category}) but the prose list omits it`,
      );
    }
  }
  for (const ruleId of proseSet) {
    if (!moduleSet.has(ruleId)) {
      errors.push(
        `${label}: prose lists \`${ruleId}\` (${category}) but the catalog module does not hold it`,
      );
    }
  }
  return errors;
};

/**
 * Reads one prose copy's two lists.
 *
 * @throws {Error} If the copy cannot be read, or its region is absent or malformed.
 */
const readCopy = (copy: CatalogCopy): CatalogSets =>
  parseCatalogLists(extractCatalogRegion(copy.file.raw));

/**
 * Validates every prose copy against a catalog, the published one unless another is given.
 *
 * @returns {string[]} Every drift found; empty when the prose and the module agree.
 */
export const validate = (
  repository: IRepository = Repository.current(),
  catalog: CatalogShape = DisableCatalog,
): string[] => {
  let module: CatalogSets;
  try {
    module = catalogSets(catalog);
  } catch (error) {
    /* A catalog nobody can partition leaves nothing to compare the prose against, so this is the
       only finding worth making. */
    return [messageOf(error)];
  }
  const errors: string[] = [];
  for (const copy of catalogCopiesOf(repository)) {
    let sets: CatalogSets;
    try {
      sets = readCopy(copy);
    } catch (error) {
      errors.push(`${copy.path}: ${messageOf(error)}`);
      continue;
    }
    errors.push(...compareSets(copy.path, 'Limited', sets.limited, module.limited));
    errors.push(
      ...compareSets(copy.path, 'Limited test-only', sets.limitedTestOnly, module.limitedTestOnly),
    );
  }
  return errors;
};

/* istanbul ignore next -- the CLI shell: it validates the real repository and sets the process's
   exit code, and what it reports is `validate` above and `runValidator`, each covered directly.
   Remove this when the shell grows logic of its own rather than reporting what is tested. */
export const main = (): void => {
  process.exitCode = runValidator({
    errors: validate(),
    success: 'the disable catalog and its prose renderings agree',
    summary: count =>
      `${count} disable-catalog error(s). Bring the prose and the module back in step.`,
  });
};
