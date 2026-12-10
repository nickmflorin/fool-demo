import {
  JavaScriptExtensions,
  MarkdownExtensions,
  StylesheetExtensions,
  TypeScriptExtensions,
} from '../../../config/extensions.mts';
import { PlanFolderDirectory } from '../../../config/journal.mts';

/**
 * Defines a task-list line, the line a plan item opens on.
 */
export const CheckboxLine = /^( *)([-*+]) \[([ xX])\](?:\s+(.*))?$/;

/**
 * Defines the check mark that makes a task-list item ticked.
 */
export const TickedMark = /^[xX]$/;

/**
 * Defines a line that opens a bulleted or numbered list item.
 */
export const ListMarkerLine = /^( *)(?:[-*+]|\d{1,9}[.)])(?: +(.*))?$/;

/**
 * Defines an ATX heading line, capturing its level and its text.
 */
export const HeadingLine = /^ {0,3}(#{1,6})[ \t]+(.*?)[ \t]*$/;

/**
 * Defines the optional closing hashes of an ATX heading, which are no part of its text.
 */
export const HeadingClosingMarks = /[ \t]+#+$/;

/**
 * Defines the opening of a dated landing note, the note a sync appends to an item it ticks.
 */
export const LandingNoteOpening = /\(\d{4}-\d{2}-\d{2}: landed in/g;

/**
 * Defines an issue or pull request number referenced in prose.
 */
export const IssueReference = /(?<![\w&/#])#(\d+)\b/g;

/**
 * Defines an inline code span, the form in which an item names a path or a symbol.
 */
export const CodeSpan = /`([^`\n]+)`/g;

/**
 * Defines the dated sub-item that marks an item as landed in part.
 */
export const PartlyLandedSubItem = /^\(\d{4}-\d{2}-\d{2}\) Partly landed\b/;

/**
 * Defines the dated sub-item that marks an item as superseded.
 */
export const SupersededSubItem = /^\(\d{4}-\d{2}-\d{2}\) Superseded\b/;

/**
 * Defines the dated sub-item that marks a ticked item as no longer holding.
 */
export const NoLongerHoldsSubItem = /^\(\d{4}-\d{2}-\d{2}\) No longer holds\b/;

/**
 * Defines the phase number, with its optional minor number, that a phase page's file name opens
 * on.
 */
export const PhaseFileName = /^(\d+)(?:-(\d+))?-/;

/**
 * Defines a page filter that names a phase by its number, with its optional minor number.
 */
export const PhaseIdFilter = /^(\d+)(?:\.(\d+))?$/;

/**
 * Defines the ordering prefix a plan page's file name may open on.
 */
export const LeadingNumberPrefix = /^\d+(?:-\d+)*-/;

/**
 * Defines the sentence in which a page names the issue its work lands as.
 */
export const OwnIssueSentence = /\blands as\b[^.]*?#(\d+)/;

/**
 * Defines a relative link to a markdown page, capturing the page's path without its anchor.
 */
export const MarkdownLinkTarget = /\]\(([^)\s#:]+\.md)(?:#[^)\s]*)?\)/g;

/**
 * Defines a line of a markdown table.
 */
export const TableRowLine = /^ *\|/;

/**
 * Defines the delimiter row beneath a markdown table's header.
 */
export const TableSeparatorLine = /^ *\|? *:?-+:? *(?:\| *:?-+:? *)*\|? *$/;

/**
 * Defines a pipe that divides two table cells, an escaped pipe excepted.
 */
export const TableCellDivider = /(?<!\\)\|/;

/**
 * Defines a table cell holding nothing but a markdown link.
 */
export const LinkedCell = /^\[([^\]]+)\]\(([^)\s]+)\)$/;

export const MarkdownFileExtension = '.md';

/**
 * Defines the plan-relative path of the page holding the phase table.
 */
export const PhaseIndexPage = `${PlanFolderDirectory.Phases}/index.md` as const;

/**
 * Defines the header of the phase table column that states each phase's status.
 */
export const StatusHeader = 'Status';

/**
 * Defines the heading of the section in which a page links the pages it depends on.
 */
export const DependsOnHeading = 'Depends On';

/**
 * Defines the heading of the section stating where a page's work stands today.
 */
export const TodayHeading = 'Today';

/**
 * Defines how many hex digits of the hash of an item's key the item's id carries.
 */
export const PlanItemKeyHashLength = 8;

/**
 * Defines the lowercase hyphen-case slug a scaffolded document's name takes.
 */
export const PlanSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Defines the placeholders in a document template that a scaffold fills with the issue and the
 * title.
 */
export const PlanTemplatePlaceholders = { issue: '{{issue}}', title: '{{title}}' } as const;

/**
 * Defines the format of the day and year that end a scaffolded document's name.
 */
// cspell:disable-next-line
export const DayAndYearFormat = 'ddyyyy';

export const AmendmentLogHeading = 'Amendment Log';

export const IssueHeader = 'Issue';

/**
 * Defines the header of the roadmap table column that links each phase's page.
 */
export const RoadmapPhaseHeader = 'Phase page';

export const SequencingNode =
  /(?<=(?:^|\s{2}|[─-╿→▶▸►>|·"[])\s*)(?:Phase )?(\d+(?:\.\d+)?)(?: [\w&+][\w&+'’,./:-]*)* \((?:#(\d+)(?:, #\d+)*|not filed)\)/g;

/**
 * Defines a table cell holding nothing but an HTML comment.
 */
export const CommentOnlyCell = /^<!--(?:(?!-->).)*-->$/;

/**
 * Defines the pipes that open and close a markdown table row.
 */
export const TableEdgePipes = /^\||\|$/g;

/**
 * Defines the anchor that ends a link target.
 */
export const LinkAnchor = /#.*$/;

/**
 * Defines the line or anchor suffix a plan may append to a path it cites.
 */
export const PathLocationSuffix = /(?::\d+(?:[:-]\d+)?|#[^#/]*)$/;

/**
 * Defines the character that opens a scoped package specifier.
 */
export const ScopedPackageMark = '@';

/**
 * Defines the suffix that turns a page's relative path into the id of its Today statement.
 */
export const TodayStatementSuffix = ':today';

/**
 * Defines the characters that mark a named path as a pattern or a placeholder, which is never
 * checked against the base.
 */
export const PathPatternMarks = ['<', '>', '*', '{', '[', '…'] as const;

export const TrailingSlashes = /\/+$/;

export const PathFileExtension = /\.([A-Za-z0-9]+)$/;

/**
 * Defines the file extensions that make a name a plan carries read as a file path rather than a
 * symbol or a directory.
 */
export const PlanPathExtensions: ReadonlySet<string> = new Set([
  ...JavaScriptExtensions,
  ...MarkdownExtensions,
  ...StylesheetExtensions,
  ...TypeScriptExtensions,
  'go',
  'html',
  'json',
  'lock',
  'py',
  'rs',
  'sh',
  'sql',
  'toml',
  'txt',
  'yaml',
  'yml',
]);
