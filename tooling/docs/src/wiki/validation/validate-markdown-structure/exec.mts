import { GitClient } from '@tooling/github/client';
import { baseOf } from '@tooling/github/git';
import { runValidator } from '@tooling/lib/validator';
import { Repository } from '@tooling/monorepo/model';

const repository = Repository.current();
const { commit, ref } = baseOf(repository.root);
const pages = commit === null ? null : repository.sectionStructurePages(commit);
const hasOrigin = GitClient.at({ cwd: repository.root }).getOriginUrl() !== null;

/* A checkout with no `origin` has never been pushed, so its branch has no base to have changed
   against, and the check passes over nothing. With an `origin`, a base that cannot be read stays a
   failure, since the check would otherwise pass without having read a file. */
const unmeasured = hasOrigin
  ? [
      `no base to measure the branch against: ${ref} shares no history with HEAD or does not ` +
        'resolve, so no file was checked',
    ]
  : [];

process.exitCode = runValidator({
  errors: pages === null ? unmeasured : pages.defectLines,
  success:
    pages === null
      ? 'no section was checked: the checkout has no origin, so the branch has no base'
      : 'no changed section adds or worsens a structure finding ' +
        `(${pages.members.length} file(s) against ${ref})`,
  summary: count =>
    `\n${count} structure finding(s). Restructure the section (a subsection for a subject of its ` +
    'own, a list for parallel items, a table for a comparison) and never delete content it needs ' +
    'to pass. The convention is docs/wiki/practices/documentation/section-structure.md.',
});
