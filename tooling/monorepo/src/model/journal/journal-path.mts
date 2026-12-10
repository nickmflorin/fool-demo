import { posix } from 'node:path';

import { DateTime } from 'luxon';

import type {
  JournalFileEntryViolation,
  JournalNameMismatch,
  JournalNamingFinding,
  JournalPlanPageViolation,
  JournalResearchPageViolation,
  JournalSubjectViolation,
} from './types.mts';

import {
  JournalDirectory,
  JournalEntryName,
  JournalExemptDirectories,
  JournalExemptNames,
  JournalMonths,
  JournalNamingFindingKind,
  JournalNamingFindingKinds,
  JournalSubjectOpening,
  JournalSubjectSuffixes,
  JournalZone,
  JournalZones,
  PlanArchitecturePageName,
  PlanFolderDirectory,
  PlanFolderFiles,
  PlanPhasePageName,
} from '../../config/journal.mts';
import { isDesignRecord } from '../../journal/design-documents.mts';
import { Lazy } from '../base/index.mts';

/**
 * Resolves one path under the engineering journal to its zone and its entry, and to the breaches of
 * the naming convention it carries.
 */
export class JournalPath {
  readonly #path: string;
  readonly #segments = new Lazy((): string[] =>
    this.#path.startsWith(`${JournalDirectory}/`)
      ? this.#path.slice(JournalDirectory.length + 1).split('/')
      : [],
  );
  readonly #violations = new Lazy((): JournalNamingFinding[] => this.#violationsOf());

  private constructor(path: string) {
    this.#path = path;
  }

  public get entry(): null | string {
    const name = this.#segments.value.at(1);
    return this.zone === null ||
      name === undefined ||
      JournalExemptDirectories.has(name) ||
      (this.#segments.value.length === 2 && JournalExemptNames.has(name))
      ? null
      : `${JournalDirectory}/${this.zone}/${name}`;
  }

  public get path(): string {
    return this.#path;
  }

  public get planFolder(): null | string {
    if (this.zone === null || this.#segments.value.length < 3) {
      return null;
    }
    switch (this.zone) {
      case JournalZone.Adr:
      case JournalZone.Specs:
      case JournalZone.Spikes:
        return null;
      case JournalZone.Plans:
        return this.entry;
    }
  }

  public get takesTemplate(): boolean {
    return (
      this.entry !== null &&
      !this.#segments.value.some(segment => JournalExemptDirectories.has(segment)) &&
      !isDesignRecord(this.#path)
    );
  }

  public get uniquenessKey(): null | string {
    if (this.entry === null) {
      return null;
    }
    const { dir, name } = posix.parse(this.entry);
    return (this.#segments.value.length === 2 ? posix.join(dir, name) : this.entry).toLowerCase();
  }

  public get violations(): JournalNamingFinding[] {
    return this.#violations.value;
  }

  public get zone(): JournalZone | null {
    if (this.#segments.value.length < 2) {
      return null;
    }
    return Object.values(JournalZone).find(zone => zone === this.#segments.value.at(0)) ?? null;
  }

  static #fileEntryViolationOf(name: string, zone: JournalZone): JournalFileEntryViolation | null {
    const extension = posix.extname(name);
    if (!JournalZones[zone].extensions.some(allowed => allowed === extension)) {
      return JournalNamingFindingKind.EntryExtension;
    }
    return JournalPath.#nameViolationOf(
      name.slice(0, -extension.length),
      JournalNamingFindingKind.EntryName,
    );
  }

  static #folderViolationOf(
    zone: JournalZone,
    inside: readonly string[],
  ): JournalPlanPageViolation | null {
    switch (zone) {
      case JournalZone.Adr:
      case JournalZone.Specs:
      case JournalZone.Spikes:
        return null;
      case JournalZone.Plans:
        return JournalPath.#planPageViolationOf(inside);
    }
  }

  static #nameViolationOf<Mismatch extends JournalNameMismatch>(
    stem: string,
    mismatch: Mismatch,
  ): JournalSubjectViolation | Mismatch | null {
    const match = JournalEntryName.exec(stem);
    if (match === null) {
      return mismatch;
    }
    const [, subject] = match;
    if (!JournalSubjectOpening.test(subject)) {
      return JournalNamingFindingKind.EntrySubjectOpening;
    }
    if (JournalSubjectSuffixes.some(suffix => subject.endsWith(`-${suffix}`))) {
      return JournalNamingFindingKind.EntrySubjectSuffix;
    }
    const date = DateTime.fromObject(
      {
        day: Number(match.at(3)),
        month: JournalMonths.findIndex(month => month === match.at(2)) + 1,
        year: Number(match.at(4)),
      },
      { zone: 'utc' },
    );
    return date.isValid ? null : JournalNamingFindingKind.EntryDate;
  }

  static #planPageViolationOf(inside: readonly string[]): JournalPlanPageViolation | null {
    const name = inside[inside.length - 1];
    if (JournalExemptNames.has(name)) {
      return null;
    }
    if (inside.length === 1) {
      return PlanFolderFiles.has(name) ? null : JournalNamingFindingKind.PlanPart;
    }
    const directory = Object.values(PlanFolderDirectory).find(
      candidate => candidate === inside.at(0),
    );
    if (directory === undefined || inside.length > 2) {
      return JournalNamingFindingKind.PlanPart;
    }
    switch (directory) {
      case PlanFolderDirectory.Architecture:
        return PlanArchitecturePageName.test(name) ? null : JournalNamingFindingKind.PlanPart;
      case PlanFolderDirectory.Phases:
        return PlanPhasePageName.test(name) ? null : JournalNamingFindingKind.PhasePageName;
      case PlanFolderDirectory.Research:
        return JournalPath.#researchPageViolationOf(name);
    }
  }

  static #researchPageViolationOf(name: string): JournalResearchPageViolation | null {
    const extension = posix.extname(name);
    if (extension !== '.md') {
      return JournalNamingFindingKind.ResearchPageName;
    }
    return JournalPath.#nameViolationOf(
      name.slice(0, -extension.length),
      JournalNamingFindingKind.ResearchPageName,
    );
  }

  #violationsOf(): JournalNamingFinding[] {
    const segments = this.#segments.value;
    const name = segments.at(1);
    if (
      this.zone === null ||
      this.entry === null ||
      name === undefined ||
      segments.some(segment => JournalExemptDirectories.has(segment))
    ) {
      return [];
    }
    const inside = segments.slice(2);
    if (inside.length === 0) {
      const kind = JournalPath.#fileEntryViolationOf(name, this.zone);
      return kind === null ? [] : [{ kind, path: this.entry }];
    }
    const entryKind = JournalPath.#nameViolationOf(name, JournalNamingFindingKind.EntryName);
    const insideKind = JournalPath.#folderViolationOf(this.zone, inside);
    return [
      ...(entryKind === null ? [] : [{ kind: entryKind, path: this.entry }]),
      ...(insideKind === null ? [] : [{ kind: insideKind, path: this.#path }]),
    ];
  }

  public static lineOf({ kind, path }: JournalNamingFinding): string {
    return `${path}: ${JournalNamingFindingKinds[kind].description}`;
  }

  public static of(path: string): JournalPath {
    return new JournalPath(path);
  }

  public creationDefects(exists: (path: string) => boolean): string[] {
    return this.#violations.value.flatMap(violation =>
      exists(violation.path) ? [] : [JournalPath.lineOf(violation)],
    );
  }
}
