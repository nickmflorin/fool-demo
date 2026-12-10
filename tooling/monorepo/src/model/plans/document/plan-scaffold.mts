import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { readText } from '@tooling/lib/files';
import { filesUnder, toPosixPath } from '@tooling/lib/fs';

import type { PlanScaffoldPage, PlanScaffoldRequest } from './types.mts';
import type { DateTime } from 'luxon';

import { JournalMonths, JournalZone } from '../../../config/journal.mts';
import { Paths } from '../../../config/paths.mts';
import {
  PlanParts,
  PlanPartTemplatesDirectory,
  PlanScaffoldKind,
  PlanScaffoldKinds,
  PlanScaffoldNotFiledIssue,
} from '../../../config/plans.mts';
import { JournalPath } from '../../journal/journal-path.mts';

import { DayAndYearFormat, PlanSlugPattern, PlanTemplatePlaceholders } from './constants.mts';
import { PlanScaffoldError } from './errors.mts';

/**
 * Scaffolds an engineering-journal document of any kind from its template, named for its slug and
 * the date it is created on, with each optional part a plan request names.
 */
export class PlanScaffold {
  readonly #checkoutRoot: string;

  private constructor(checkoutRoot: string) {
    this.#checkoutRoot = checkoutRoot;
  }

  static #destinationOf({ kind }: PlanScaffoldRequest, name: string): string {
    const journal = Paths.docs['engineering-journal'];
    switch (kind) {
      case PlanScaffoldKind.Adr:
        return journal.adr.join(`${name}.md`);
      case PlanScaffoldKind.Plan:
        return journal.plans.join(name);
      case PlanScaffoldKind.Spec:
        return journal.specs.join(`${name}.md`);
      case PlanScaffoldKind.Spike:
        return journal.join(`${JournalZone.Spikes}/${name}.md`);
    }
  }

  static #failure(detail: string): { readonly error: PlanScaffoldError } {
    return { error: new PlanScaffoldError({ detail }) };
  }

  static #filled(template: string, { issue, title }: PlanScaffoldRequest): string {
    return template
      .split(PlanTemplatePlaceholders.issue)
      .map(part => part.replaceAll(PlanTemplatePlaceholders.title, () => title))
      .join(issue === null ? PlanScaffoldNotFiledIssue : `#${issue}`);
  }

  static #nameOf(slug: string, now: DateTime): null | string {
    const month = now.isValid ? JournalMonths.at(now.month - 1) : undefined;
    return month === undefined ? null : `${slug}-${month}${now.toFormat(DayAndYearFormat)}`;
  }

  #pagesOf(
    request: PlanScaffoldRequest,
    destination: string,
  ): Result<PlanScaffoldPage[], PlanScaffoldError> {
    const { template } = PlanScaffoldKinds[request.kind];
    switch (request.kind) {
      case PlanScaffoldKind.Adr:
      case PlanScaffoldKind.Spec:
      case PlanScaffoldKind.Spike:
        return request.parts.length === 0
          ? { data: [{ path: destination, template }] }
          : PlanScaffold.#failure(`a document of the kind ${request.kind} takes no plan parts`);
      case PlanScaffoldKind.Plan: {
        const directory = join(this.#checkoutRoot, template);
        const pages = [
          ...filesUnder(directory)
            .map(file => toPosixPath(relative(directory, file)))
            .toSorted()
            .map(page => ({
              path: posix.join(destination, page),
              template: posix.join(template, page),
            })),
          ...request.parts.map(part => ({
            path: posix.join(destination, PlanParts[part].file),
            template: posix.join(PlanPartTemplatesDirectory, PlanParts[part].file),
          })),
        ];
        return { data: [...new Map(pages.map(page => [page.path, page])).values()] };
      }
    }
  }

  public static at(checkoutRoot: string): PlanScaffold {
    return new PlanScaffold(checkoutRoot);
  }

  public create(request: PlanScaffoldRequest): Result<string[], PlanScaffoldError> {
    if (!PlanSlugPattern.test(request.slug)) {
      return PlanScaffold.#failure(`the slug "${request.slug}" is not lowercase hyphen-case`);
    }
    const name = PlanScaffold.#nameOf(request.slug, request.now);
    if (name === null) {
      return PlanScaffold.#failure('the time the document is created at is not a valid date');
    }
    const destination = PlanScaffold.#destinationOf(request, name);
    if (existsSync(join(this.#checkoutRoot, destination))) {
      return PlanScaffold.#failure(`${destination} already exists`);
    }
    const planned = this.#pagesOf(request, destination);
    if (planned.error !== undefined) {
      return planned;
    }
    const violation = planned.data.flatMap(page => JournalPath.of(page.path).violations).at(0);
    if (violation !== undefined) {
      return PlanScaffold.#failure(JournalPath.lineOf(violation));
    }
    const pages = planned.data.flatMap(({ path, template }) => {
      const text = readText(join(this.#checkoutRoot, template));
      return text === null ? [] : [{ path, text }];
    });
    const readPaths = new Set(pages.map(page => page.path));
    const unread = planned.data.find(page => !readPaths.has(page.path));
    if (planned.data.length === 0 || unread !== undefined) {
      const template = unread?.template ?? PlanScaffoldKinds[request.kind].template;
      return PlanScaffold.#failure(`no template could be read at ${template}`);
    }
    for (const { path, text } of pages) {
      const file = join(this.#checkoutRoot, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, PlanScaffold.#filled(text, request), { flag: 'wx' });
    }
    return { data: pages.map(page => page.path) };
  }
}
