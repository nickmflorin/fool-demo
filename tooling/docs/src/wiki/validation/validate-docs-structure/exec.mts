/**
 * Checks the repository's own documentation against the repository, so a path that moves cannot
 * leave the docs describing a directory that no longer exists.
 *
 * The script runs one of six checks, each a script of its own, and fails on what that check finds:
 *
 * 1. `trees`: a path drawn in the Structure tree of a `CLAUDE.md`, a `SKILL.md` or a page under
 *    `docs/wiki/` that does not exist on disk, a row that names a file, and a tracked directory
 *    left out of a directory the tree expands unless a placeholder or `…` row marks the listing an
 *    excerpt.
 * 2. `paths`: a repository path named in the prose of a `CLAUDE.md`, a `SKILL.md` or a page under
 *    `docs/wiki/` or `.rule-library/` outside its code fences, or a `.claude/…` path in a
 *    skill's other pages, that does not exist. A path git ignores is exempt, since it names a file
 *    one machine holds, and so is a path under a workspace's declared target, which names where the
 *    workspace is moving. A wiki or rule page's code fences are left out because its examples
 *    invent paths on purpose.
 * 3. `symlinks`: a symlink in the working tree that resolves to nothing.
 * 4. `boundaries`: a directory under `docs/` whose `index.md` or `README.md` states no boundary.
 * 5. `axes`: an index parenting child modules that names no axis they are organized on.
 * 6. `links`: a relative markdown link that resolves to no file, or to no heading where it names
 *    one, unless a forward-ref marker in the page names its target.
 *
 * The local markdown a machine keeps, which is `CLAUDE.local.md`, `.claude/local/` and the local
 * skills, is held to `paths` and `links`, and what it fails is reported without failing the run.
 *
 * Arguments:
 * - `<check>`: the check to run, one of the six above.
 * - `--verbose`: also lists the notes the check made, such as the tree rows it could not check.
 *
 * @example
 * yarn docs:trees:check
 *
 * @example
 * yarn workspace @tooling/docs docs:trees:check --verbose
 */
import { main } from './main.mts';

main();
