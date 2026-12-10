import { posix } from 'node:path';

import { collapsed } from '@tooling/lib/markdown';

import type { PlanItem } from './plan-item.mts';
import type { PlanPageOptions, PlanPhaseRow, PlanSourceLine, PlanTable } from './types.mts';

import { PlanFolderDirectory } from '../../../config/journal.mts';
import {
  PlanPart,
  PlanParts,
  PlanPhaseStatus,
  PlanRecordDirectory,
  PlanRegisterPageName,
} from '../../../config/plans.mts';
import { Lazy } from '../../base/index.mts';

import {
  AmendmentLogHeading,
  CodeSpan,
  DependsOnHeading,
  IssueReference,
  LeadingNumberPrefix,
  MarkdownFileExtension,
  MarkdownLinkTarget,
  OwnIssueSentence,
  PhaseFileName,
  TodayHeading,
} from './constants.mts';
import { PlanPageReader } from './plan-page-reader.mts';
import { PlanPath } from './plan-path.mts';

/**
 * Reads one markdown page of a plan: its items, its phase rows, the pages it depends on, the issue
 * its work lands as, the amendments it logs, the paths it names outside fenced code and the status
 * its items derive.
 */
export class PlanPage {
  readonly #namedPaths = new Lazy((): string[] => {
    const fenced = new Set(this.fencedLines.map(fencedLine => fencedLine.line));
    return [
      ...new Set([
        ...this.items.flatMap(item => item.namedPaths),
        ...this.text
          .split('\n')
          .flatMap((line, index) => (fenced.has(index + 1) ? [] : this.#pathsNamedIn(line))),
      ]),
    ];
  });
  readonly #options: PlanPageOptions;
  readonly #reader = new Lazy((): PlanPageReader => PlanPageReader.of(this.#options));

  private constructor(options: PlanPageOptions) {
    this.#options = options;
  }

  public get amendmentLines(): readonly string[] {
    return this.relativePath === PlanParts[PlanPart.Amendments].file
      ? this.#reader.value.listLines
      : this.#reader.value.sectionListLines(AmendmentLogHeading);
  }

  public get dependsOn(): readonly string[] {
    const section = this.#reader.value.sectionText(DependsOnHeading);
    if (section === null) {
      return [];
    }
    return [
      ...new Set(
        [...section.matchAll(MarkdownLinkTarget)].flatMap(match =>
          match
            .slice(1, 2)
            .map(target => posix.normalize(posix.join(posix.dirname(this.relativePath), target))),
        ),
      ),
    ];
  }

  public get derivedStatus(): null | PlanPhaseStatus {
    if (this.items.length === 0) {
      return null;
    }
    if (this.items.every(item => item.isChecked || item.isSuperseded)) {
      return PlanPhaseStatus.Done;
    }
    if (this.items.some(item => item.isChecked || item.isPartlyLanded || item.isSuperseded)) {
      return PlanPhaseStatus.InProgress;
    }
    return PlanPhaseStatus.NotStarted;
  }

  public get fencedLines(): readonly PlanSourceLine[] {
    return this.#reader.value.fencedLines;
  }

  public get isRecord(): boolean {
    return posix
      .dirname(this.relativePath)
      .split('/')
      .some(segment => Object.values(PlanRecordDirectory).includes(segment as PlanRecordDirectory));
  }

  public get isRegister(): boolean {
    const stem = posix
      .basename(this.relativePath, MarkdownFileExtension)
      .replace(LeadingNumberPrefix, '');
    return Object.values(PlanRegisterPageName).includes(stem as PlanRegisterPageName);
  }

  public get issueNumbers(): readonly number[] {
    return [
      ...new Set(
        [...this.text.matchAll(IssueReference)].flatMap(match => match.slice(1, 2).map(Number)),
      ),
    ].toSorted((left, right) => left - right);
  }

  public get isWorkPage(): boolean {
    return this.items.length > 0 && !this.isRegister && !this.isRecord;
  }

  public get items(): readonly PlanItem[] {
    return this.#reader.value.items;
  }

  public get namedPaths(): string[] {
    return this.#namedPaths.value;
  }

  public get openItems(): readonly PlanItem[] {
    return this.items.filter(item => !item.isChecked);
  }

  public get ownIssue(): null | number {
    const number = OwnIssueSentence.exec(collapsed(this.text))?.at(1);
    return number === undefined ? null : Number(number);
  }

  public get path(): string {
    return this.#options.path;
  }

  public get phaseId(): null | string {
    if (posix.basename(posix.dirname(this.relativePath)) !== PlanFolderDirectory.Phases) {
      return null;
    }
    const phase = PhaseFileName.exec(posix.basename(this.relativePath));
    return phase === null ? null : PlanPage.phaseIdOf(phase);
  }

  public get phaseRows(): readonly PlanPhaseRow[] {
    return this.#reader.value.phaseRows;
  }

  public get relativePath(): string {
    return this.#options.relativePath;
  }

  public get tables(): readonly PlanTable[] {
    return this.#reader.value.tables;
  }

  public get text(): string {
    return this.#options.text;
  }

  public get tickedItems(): readonly PlanItem[] {
    return this.items.filter(item => item.isChecked);
  }

  public get title(): null | string {
    return this.#reader.value.title;
  }

  public get todayStatement(): null | string {
    return this.#reader.value.sectionText(TodayHeading);
  }

  #pathsNamedIn(line: string): string[] {
    return [
      ...[...line.matchAll(CodeSpan)].flatMap(match =>
        match.slice(1, 2).filter(span => PlanPath.isPathLike(span)),
      ),
      ...[...line.matchAll(MarkdownLinkTarget)].flatMap(match =>
        match
          .slice(1, 2)
          .map(target => posix.normalize(posix.join(posix.dirname(this.path), target))),
      ),
    ];
  }

  public static of(options: PlanPageOptions): PlanPage {
    return new PlanPage(options);
  }

  /**
   * Reads the phase id a match of {@link PhaseFileName} or {@link PhaseIdFilter} names, its major
   * number written without leading zeros.
   */
  public static phaseIdOf(phase: RegExpExecArray): string {
    const major = String(Number(phase.at(1)));
    const minor = phase.at(2);
    return minor === undefined ? major : `${major}.${minor}`;
  }

  public revised(text: string): PlanPage {
    return new PlanPage({ ...this.#options, text });
  }
}
