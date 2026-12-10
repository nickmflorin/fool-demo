import { existsSync, readFileSync } from 'node:fs';
import { extname, join, posix } from 'node:path';

import { imageTargetsOf, linkTargetsOf } from '@tooling/lib/markdown';

import type {
  DocumentZonesOptions,
  ZoneDocument,
  ZoneLine,
  ZoneSeparationFinding,
  ZoneTarget,
} from './types.mts';

import {
  DiagramExtensions,
  JournalOperatingPaths,
  JournalPathExemptDirectories,
  JournalZoneNamingDirectories,
  JournalZoneShallowTail,
  ZoneSeparationFindingKind,
  ZoneSeparationFindingKinds,
  ZoneTextExtensions,
} from '../../../config/documentation/document-zones.mts';
import { JournalDirectory } from '../../../config/journal.mts';
import { Paths } from '../../../config/paths.mts';
import { Lazy } from '../../base/index.mts';

import {
  DocumentZone,
  HrefTarget,
  JournalPathTail,
  StructuredExtensions,
  StructuredValueTarget,
  TargetSuffix,
  TrailingProse,
  UrlScheme,
} from './constants.mts';

/**
 * Reports where a text file it is given, outside the journal and the
 * {@link JournalOperatingPaths}, references the journal, and which diagram under `docs/wiki` no
 * wiki page embeds.
 */
export class DocumentZones {
  readonly #options: DocumentZonesOptions;
  readonly #documents = new Lazy((): readonly ZoneDocument[] =>
    Object.freeze(
      this.#options.paths.flatMap(path => {
        const zone = DocumentZones.zoneOf(path);
        if (
          zone === null ||
          !ZoneTextExtensions.has(extname(path)) ||
          !existsSync(join(this.#options.root, path))
        ) {
          return [];
        }
        return [{ path, text: readFileSync(join(this.#options.root, path), 'utf8'), zone }];
      }),
    ),
  );
  readonly #embedded = new Lazy(
    (): ReadonlySet<string> =>
      new Set(
        this.#documents.value.flatMap(({ path, text, zone }): string[] => {
          switch (zone) {
            case DocumentZone.Elsewhere:
              return [];
            case DocumentZone.Wiki:
              return extname(path) === '.md'
                ? imageTargetsOf(text).flatMap(target => DocumentZones.resolve({ path, target }))
                : [];
          }
        }),
      ),
  );
  readonly #findings = new Lazy((): readonly ZoneSeparationFinding[] =>
    Object.freeze(
      [
        ...this.#documents.value.flatMap(({ path, text: document }) =>
          document.split('\n').flatMap((text, index) => {
            const kind = DocumentZones.kindOfLine({ path, text });
            return kind === null ? [] : [{ kind, line: index + 1, path, text }];
          }),
        ),
        ...this.#diagramsEmbeddedNowhere(),
      ].toSorted((left, right) => left.path.localeCompare(right.path) || left.line - right.line),
    ),
  );

  private constructor(options: DocumentZonesOptions) {
    this.#options = options;
  }

  public get defects(): readonly string[] {
    return Object.freeze(
      this.#findings.value.map(({ kind, line, path, text }) => {
        const finding = ZoneSeparationFindingKinds[kind];
        const where = `${path}:${String(line)}`;
        const rule = `zone rule "${finding.section}", ${finding.description}`;
        return `${where}: ${rule}: ${text.trim().slice(0, 120)}`;
      }),
    );
  }

  public get documentCount(): number {
    return this.#documents.value.length;
  }

  public get findings(): readonly ZoneSeparationFinding[] {
    return this.#findings.value;
  }

  private static kindOfLine(line: ZoneLine): null | ZoneSeparationFindingKind {
    if (
      DocumentZones.targetsOf(line).some(target => `${target}/`.startsWith(`${JournalDirectory}/`))
    ) {
      return ZoneSeparationFindingKind.LinksJournal;
    }
    return DocumentZones.namesDeepJournalPath(line)
      ? ZoneSeparationFindingKind.NamesJournalPath
      : null;
  }

  private static namesDeepJournalPath({ path, text }: ZoneLine): boolean {
    if (JournalPathExemptDirectories.some(directory => path.startsWith(directory))) {
      return false;
    }
    const mayNameKindFolder = JournalZoneNamingDirectories.some(directory =>
      path.startsWith(directory),
    );
    return [...text.matchAll(JournalPathTail)].some(
      ([, tail]) =>
        !mayNameKindFolder || !JournalZoneShallowTail.test(tail.replace(TrailingProse, '')),
    );
  }

  private static resolve({ path, target: rawTarget }: ZoneTarget): string[] {
    const target = rawTarget.replace(TargetSuffix, '');
    if (target === '' || UrlScheme.test(target)) {
      return [];
    }
    return [target.startsWith('/') ? target.slice(1) : posix.join(posix.dirname(path), target)];
  }

  private static targetsOf({ path, text }: ZoneLine): string[] {
    const patterns = StructuredExtensions.has(extname(path))
      ? [HrefTarget, StructuredValueTarget]
      : [HrefTarget];
    return [
      ...linkTargetsOf(text),
      ...imageTargetsOf(text),
      ...patterns.flatMap(pattern => [...text.matchAll(pattern)].map(([, target]) => target)),
    ].flatMap(target => [
      target.replace(TargetSuffix, ''),
      ...DocumentZones.resolve({ path, target }),
    ]);
  }

  private static zoneOf(path: string): DocumentZone | null {
    if (path.startsWith(`${JournalDirectory}/`)) {
      return null;
    }
    if (path.startsWith(`${Paths.docs.wiki.path}/`)) {
      return DocumentZone.Wiki;
    }
    return JournalOperatingPaths.some(operatingPath => path.startsWith(operatingPath))
      ? null
      : DocumentZone.Elsewhere;
  }

  #diagramsEmbeddedNowhere(): ZoneSeparationFinding[] {
    return this.#options.paths.flatMap(path =>
      path.startsWith(`${Paths.docs.wiki.path}/`) &&
      DiagramExtensions.has(extname(path).toLowerCase()) &&
      !this.#embedded.value.has(path) &&
      existsSync(join(this.#options.root, path))
        ? [{ kind: ZoneSeparationFindingKind.DiagramNotEmbedded, line: 1, path, text: path }]
        : [],
    );
  }

  public static at(options: DocumentZonesOptions): DocumentZones {
    return new DocumentZones(options);
  }
}
