import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { headingAnchorsOf, withoutFencedLines } from '@tooling/lib/markdown';
import type { IRepository } from '@tooling/monorepo/model';

import type { CheckInput, ValidationResult } from './types.mts';

import { captured } from './captured.mts';
import { SkillPage } from './constants.mts';

/**
 * Defines one relative markdown link.
 */
export interface RelativeLink {
  /**
   * The heading anchor the link names, or an empty string where it names none.
   */
  readonly fragment: string;
  /**
   * The link's path, or an empty string for a same-page anchor.
   */
  readonly path: string;
}

const MarkdownLink = /\[[^\]]*\]\(([^()\s]+)\)/g;

/**
 * Defines the pattern that collects a page's `[id]: target` reference-style definitions, which
 * carry the destination for every `[text][id]` the page writes.
 *
 * A page collecting its links at the foot would otherwise have none of them checked. CommonMark
 * allows three spaces of indent, reserves an id opening on `^` for a footnote, and admits a title
 * in quotes or parentheses after the destination, so without the last two, `[^1]: Deprecated.`
 * reads as a target and a titled definition matches nothing, leaving a dangling one unchecked.
 */
const LinkDefinition =
  /^ {0,3}\[[^\]^][^\]]*\]:[ \t]*(\S+)(?:[ \t]+(?:'[^']*'|"[^"]*"|\([^)]*\)))?[ \t]*$/gm;

const ForwardRefMarker = /<!--\s*forward-ref:([^>]*?)-->/g;

/**
 * Strips fenced blocks and inline code spans, so a link written inside an example is not validated
 * as a real one.
 */
const stripCode = (markdown: string): string =>
  withoutFencedLines(markdown, { fill: 'empty' }).replace(/`[^`\n]*`/g, '');

const byKey = (
  [left]: readonly [string, RelativeLink],
  [right]: readonly [string, RelativeLink],
) => (left < right ? -1 : Number(left > right));

/**
 * Lists every relative markdown link in a page, from both the inline `[text](target)` form and the
 * `[id]: target` definitions a reference-style page collects.
 *
 * A same-page `#anchor` is kept, with an empty path, because a renamed heading breaks it exactly as
 * it breaks a cross-file one.
 */
export const parseRelativeLinks = (markdown: string): RelativeLink[] => {
  const prose = stripCode(markdown);
  const found = new Map<string, RelativeLink>();
  const targets = [
    ...[...prose.matchAll(MarkdownLink)].map(match => captured(match, 1)),
    ...[...prose.matchAll(LinkDefinition)].map(match => captured(match, 1)),
  ];
  for (const target of targets) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('/')) {
      continue;
    }
    const hash = target.indexOf('#');
    const path = hash === -1 ? target : target.slice(0, hash);
    const fragment = hash === -1 ? '' : target.slice(hash + 1);
    if (path === '' && fragment === '') {
      continue;
    }
    found.set(`${path}#${fragment}`, { fragment, path });
  }
  return [...found.entries()].sort(byKey).map(([, link]) => link);
};

/**
 * Lists the slugs of the anchors {@link headingAnchorsOf} derives from a page's headings.
 */
export const headingSlugs = (markdown: string): Set<string> =>
  new Set(headingAnchorsOf(markdown).map(anchor => anchor.slug));

/**
 * Lists the forward-ref marker texts in a page.
 */
export const parseForwardRefs = (markdown: string): string[] =>
  [...markdown.matchAll(ForwardRefMarker)].map(match => captured(match, 1).trim());

/**
 * Returns why a page's broken links are reported as notes rather than errors, or null where they
 * are errors.
 *
 * A vendored skill records its upstream in a `metadata.json` beside its SKILL.md and is kept
 * verbatim against that pin, so a link upstream wrote wrong is upstream's to fix: an edit here is
 * overwritten by the next re-sync, and it turns the re-sync diff into a mix of upstream's changes
 * and this repository's.
 */
const linkExemption = (repository: IRepository, page: string): null | string => {
  const skill = SkillPage.exec(page);
  if (skill === null) {
    return null;
  }
  return repository.skill(captured(skill, 1))?.isVendored === true
    ? 'vendored skill, kept verbatim against its pinned upstream'
    : null;
};

/* A dangling link whose target a forward-ref marker names is the sanctioned cite-before-landing
   case and is a note rather than an error. The anchor half is checked because a reworded heading
   leaves every link to it resolving to the top of the right page, which reads as a working link.
   Only markdown targets are slugged, since a link into a source file has no headings. */
export const linkFindings = ({ repository, walk }: CheckInput): ValidationResult => {
  const errors: string[] = [];
  const notes: string[] = [];
  const slugsByPath = new Map<string, Set<string>>();

  const slugsOf = (path: string): Set<string> => {
    const known =
      slugsByPath.get(path) ?? headingSlugs(readFileSync(join(repository.root, path), 'utf8'));
    slugsByPath.set(path, known);
    return known;
  };

  for (const page of walk.pages) {
    const markdown = readFileSync(join(repository.root, page), 'utf8');
    const forwardRefs = parseForwardRefs(markdown);
    const exemption = linkExemption(repository, page);
    for (const { fragment, path } of parseRelativeLinks(markdown)) {
      const resolved = path === '' ? page : join(dirname(page), path);
      const label = `${path}${fragment === '' ? '' : `#${fragment}`}`;
      if (!existsSync(join(repository.root, resolved))) {
        const stem = basename(path).replace(/\.md$/, '');
        if (forwardRefs.some(ref => ref.includes(stem))) {
          notes.push(`${page}: link to "${label}" awaits its page (forward-ref: ${stem})`);
        } else if (exemption === null) {
          errors.push(`${page}: links to "${label}", which does not exist`);
        } else {
          notes.push(`${page}: links to "${label}", which does not exist (${exemption})`);
        }
        continue;
      }
      if (fragment === '' || !resolved.endsWith('.md')) {
        continue;
      }
      if (!slugsOf(resolved).has(fragment.toLowerCase())) {
        const message = `${page}: links to "${label}", whose target has no such heading`;
        if (exemption === null) {
          errors.push(message);
        } else {
          notes.push(`${message} (${exemption})`);
        }
      }
    }
  }
  return { errors, notes };
};
