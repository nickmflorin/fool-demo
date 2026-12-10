import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Paths } from '@tooling/monorepo/config/paths';

import type { CheckInput, ValidationResult } from './types.mts';

import { SkipDirs } from './constants.mts';
import { findDocDirs, isDirectory } from './walk.mts';

/* An index declares its axis under a second-level `## Structure`, and only there. This is
   deliberately narrower than StructureHeading, which also admits `## Directory Structure` and
   deeper levels because it looks for the filesystem tree a package doc draws. */
const AxisHeading = /^##[ \t]+Structure[ \t]*$/m;

/* The axis itself, as a backticked placeholder naming the slot: `[domain]/`, `[workspace]/`. The
   backticks are required because bare `[domain]` renders as a broken markdown link reference, and
   the trailing slash says the children are modules. */
const AxisPlaceholder = /`\[[a-z][a-z0-9-]*\]\//;

/**
 * Reads the child-module axis an index declares.
 *
 * The two flags are reported separately because "there is no Structure section" and "there is one
 * and it names no axis" are different defects with different fixes, and collapsing them to a
 * boolean hands the author the wrong instruction half the time.
 */
export const parseAxisDeclaration = (
  markdown: string,
): { readonly hasAxis: boolean; readonly hasSection: boolean } => {
  const heading = AxisHeading.exec(markdown);
  if (heading === null) {
    return { hasAxis: false, hasSection: false };
  }

  /* The section runs to the next second-level heading, so a placeholder further down the page
     cannot stand in for one the Structure section never made. */
  const rest = markdown.slice(heading.index + heading[0].length);
  const end = rest.search(/^##[ \t]+/m);
  const body = end === -1 ? rest : rest.slice(0, end);
  return { hasAxis: AxisPlaceholder.test(body), hasSection: true };
};

/**
 * Returns why a directory under `docs/` needs no boundary statement, or null where it does.
 *
 * An exemption is a reason rather than a boolean, on the same principle as {@link skipReason}: an
 * unchecked directory should be a visible decision, not a silent hole.
 */
const boundaryExemption = (dir: string): null | string =>
  dir.startsWith(Paths.docs.assets.design.withTrailingSlash)
    ? 'exported brand assets, not documentation'
    : null;

/* Subtrees whose indexes do not declare an axis hold at a note instead of an error. Each is a
   prefix rather than an exact path because a directory added under one inherits the same state, and
   an empty array means every subtree complies. */
const AxisRolloutPending = [Paths.docs.practices['code-quality'].path];

/**
 * Returns why a directory declares no child-module axis, or null where it must, on the same
 * principle as {@link boundaryExemption}.
 */
const axisExemption = (dir: string): null | string => {
  if (
    dir === Paths.docs['engineering-journal'].path ||
    dir.startsWith(Paths.docs['engineering-journal'].withTrailingSlash)
  ) {
    return 'dated artifacts, superseded rather than updated';
  }
  const pending = AxisRolloutPending.find(prefix => dir === prefix || dir.startsWith(`${prefix}/`));
  return pending === undefined ? null : `axis declaration pending across ${pending}/`;
};

const hasChildModules = (path: string): boolean =>
  readdirSync(path, { withFileTypes: true }).some(
    entry => entry.isDirectory() && !SkipDirs.has(entry.name),
  );

/* The zoning is only navigable if a reader holding a new document can place it from the statements
   alone, which fails the moment one directory has no statement to read. */
export const boundaryFindings = ({ repository }: CheckInput): ValidationResult => {
  const errors: string[] = [];
  const notes: string[] = [];
  for (const dir of findDocDirs(repository.root)) {
    const exemption = boundaryExemption(dir);
    if (exemption !== null) {
      notes.push(`${dir}: no boundary statement required (${exemption})`);
      continue;
    }
    if (
      !existsSync(join(repository.root, dir, 'index.md')) &&
      !existsSync(join(repository.root, dir, 'README.md'))
    ) {
      errors.push(`${dir}: has no index.md or README.md stating what belongs in it`);
    }
  }
  return { errors, notes };
};

/* The entry `docs` leads the list because findDocDirs walks what is under docs/ rather than docs/
   itself, and the zone taxonomy the root index carries is the axis declaration every deeper one is
   modeled on. */
export const axisFindings = ({ repository }: CheckInput): ValidationResult => {
  const errors: string[] = [];
  const notes: string[] = [];
  for (const dir of ['docs', ...findDocDirs(repository.root)]) {
    const absolute = join(repository.root, dir);
    if (!isDirectory(absolute) || !hasChildModules(absolute)) {
      continue;
    }

    const exemption = boundaryExemption(dir) ?? axisExemption(dir);
    if (exemption !== null) {
      notes.push(`${dir}: no axis declaration required (${exemption})`);
      continue;
    }

    /* A directory with no index at all is the boundaries check's finding, so it is not reported
       twice. */
    const index = ['index.md', 'README.md']
      .map(name => join(absolute, name))
      .find(path => existsSync(path));
    if (index === undefined) {
      continue;
    }

    const { hasAxis, hasSection } = parseAxisDeclaration(readFileSync(index, 'utf8'));
    if (!hasSection) {
      errors.push(
        `${dir}: parents child modules but has no "## Structure" section naming their axis`,
      );
    } else if (!hasAxis) {
      errors.push(
        `${dir}: its "## Structure" section names no \`[placeholder]/\` axis — state what the ` +
          'slot is, not what has filled it',
      );
    }
  }
  return { errors, notes };
};
