import { Paths } from '../config/paths.mts';

/**
 * Defines the directories whose markdown is a design document: a decision record, a plan or a spec.
 *
 * A spike records an investigation and an import holds source material, so neither proposes code,
 * and `spikes/` and `imports/` are left out.
 */
export const DesignDocumentDirectories = [
  Paths.docs['engineering-journal'].adr.withTrailingSlash,
  Paths.docs['engineering-journal'].plans.withTrailingSlash,
  Paths.docs['engineering-journal'].specs.withTrailingSlash,
] as const;

/**
 * Defines the names, of a file or a folder, that mark a page under a design-document directory as a
 * record rather than a design document.
 *
 * An audit, a finding, a decision or a question list quotes the code it is about rather than
 * proposing code.
 */
const RecordNames: ReadonlySet<string> = new Set([
  'audit',
  'audits',
  'decision',
  'decisions',
  'finding',
  'findings',
  'open-decision',
  'open-decisions',
  'open-question',
  'open-questions',
  'question',
  'questions',
]);

const MarkdownExtension = /\.md$/;

const isRecordSegment = (segment: string): boolean =>
  RecordNames.has(segment.replace(MarkdownExtension, ''));

const isInDesignDocumentDirectory = (repoPath: string): boolean =>
  DesignDocumentDirectories.some(directory => repoPath.startsWith(directory));

const hasRecordSegment = (repoPath: string): boolean => repoPath.split('/').some(isRecordSegment);

/**
 * Reports whether a repository path is a design document: a page under one of the
 * {@link DesignDocumentDirectories} that no record name marks as a record.
 */
export const isDesignDocument = (repoPath: string): boolean =>
  isInDesignDocumentDirectory(repoPath) && !hasRecordSegment(repoPath);

/**
 * Reports whether a repository path is a design record: a page under one of the
 * {@link DesignDocumentDirectories} that a record name, of the file or a folder above it, marks.
 */
export const isDesignRecord = (repoPath: string): boolean =>
  isInDesignDocumentDirectory(repoPath) && hasRecordSegment(repoPath);
