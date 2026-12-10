import { UniversalGlob } from '@tooling/monorepo/config/rules';
import { RuleTrees } from '@tooling/monorepo/model';

import type { ParityContext } from './context.mts';

import { BuildCommand } from './constants.mts';

const firstDifferingLine = (left: string, right: string): null | number => {
  const a = left.split('\n');
  const b = right.split('\n');
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    if (a.at(index) !== b.at(index)) {
      return index + 1;
    }
  }
  return null;
};

const quotedOrNothing = (value: null | string): string =>
  value === null ? 'nothing' : `"${value}"`;

/**
 * Reports every way a library rule and its mirror disagree on shared text, frontmatter and glob
 * coverage.
 *
 * Only a stem both trees hold is compared, so a stem missing from one is left to
 * {@link treeMembershipErrors}.
 *
 * @param {ParityContext} context The corpus under check.
 *
 * @returns {string[]} One error per defect.
 */
export const mirrorPairErrors = ({
  allStems,
  found,
  parsedFor,
  ruleFor,
}: ParityContext): string[] => {
  const errors: string[] = [];

  // The library and the mirror agree on shared text, frontmatter and glob coverage.
  for (const stem of allStems) {
    if (!found.rules.has(stem) || !found.instructions.has(stem)) {
      continue;
    }

    const library = ruleFor(stem);
    const mirror = parsedFor('instructions', stem);
    if (!mirror.hasFrontMatter) {
      errors.push(`${library.mirrorPath}: has no YAML frontmatter, so it never attaches`);
    }

    /* A malformed region has already been reported above, and the split it leaves behind is not a
       body to compare: doing so would report a divergence that is really the marker defect. */
    if (library.hasCleanRegions && mirror.hasCleanRegions) {
      const line = firstDifferingLine(library.regions.shared, mirror.regions.shared);
      if (line !== null) {
        errors.push(
          `${stem}: the bodies of ${library.path} and ${library.mirrorPath} diverge outside the ` +
            `agent-only regions, first at line ${line} of the shared text — run ` +
            `\`${BuildCommand}\``,
        );
      }
    }

    /* A rule with no frontmatter declares nothing, and the loop above has already said so. Its
       globs are not compared: "no frontmatter" reads as "no `paths` key", the always-on tier, and
       the branch below would demand its Copilot twin widen to every file. */
    if (library.hasFrontMatter) {
      /* A rule with no `paths` key is always-on, the only tier present before any file is read.
         Copilot has no equivalent, so its counterpart declares every file, and the two are
         counterparts rather than a mismatch. */
      if (library.isAlwaysOn) {
        if (mirror.scopedGlobs.join(',') !== UniversalGlob) {
          errors.push(
            `${stem}: ${library.path} is always-on (no "paths"), so ${library.mirrorPath} must ` +
              `declare "applyTo: '${UniversalGlob}'" — Copilot has no always-on tier, and it ` +
              `declares [${mirror.scopedGlobs.join(', ')}]`,
          );
        }
      } else if (
        library.scopedGlobs.length > 0 &&
        library.scopedGlobs.join(',') !== mirror.scopedGlobs.join(',')
      ) {
        errors.push(
          `${stem}: attaches on different globs — ${RuleTrees.rules.dir} "paths" is ` +
            `[${library.scopedGlobs.join(', ')}] and ${RuleTrees.instructions.dir} "applyTo" is ` +
            `[${mirror.scopedGlobs.join(', ')}]`,
        );
      }

      if (library.attachment.excludeAgent !== mirror.declaredExcludeAgent) {
        errors.push(
          `${library.mirrorPath}: declares excludeAgent ` +
            `${quotedOrNothing(mirror.declaredExcludeAgent)}, but the library's operations and ` +
            `review map to ${quotedOrNothing(library.attachment.excludeAgent)} — run ` +
            `\`${BuildCommand}\``,
        );
      }
    }

    if (mirror.scopedGlobs.length === 0) {
      errors.push(`${library.mirrorPath}: declares no globs, so it never attaches to anything`);
    }

    if (library.description !== mirror.description) {
      errors.push(
        `${stem}: descriptions differ — ${RuleTrees.rules.dir} says "${library.description}" and ` +
          `${RuleTrees.instructions.dir} says "${mirror.description}"`,
      );
    }
    if (!mirror.hasDescription) {
      errors.push(`${library.mirrorPath}: has no description`);
    }
  }
  return errors;
};
