/**
 * Defines the codes that tell a markdown read failure apart: a construct the reader does not
 * support, and a document that is malformed.
 */
export const MarkdownParseCode = Object.freeze({
  Malformed: 'malformed',
  UnsupportedConstruct: 'unsupported-construct',
} as const);

export type MarkdownParseCode = (typeof MarkdownParseCode)[keyof typeof MarkdownParseCode];

export const EveryIndent = Number.NEGATIVE_INFINITY;

export const TrailingCarriageReturn = /\r$/;

export const LeadingTabs = /^\t+/;

export const CommentOpening = /^\s*<!--/;

export const HeadingPattern = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;

export const HeadingClosing = /[ \t]+#+$/;

export const ListMarkerPattern = /^( *)([-*+]|\d{1,9}[.)])(?:( +)(.*))?$/;

export const SetextUnderline = /^ {0,3}(?:=+|-+)[ \t]*$/;

export const ThematicBreak = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;

export const NonTextBlock = /^ *[|>]/;

export const StrongLead = /^\*\*.+?\*\*/;

export const StrongLeadEndsSentence = /[.!?:]\*\*$/;

export const FrontmatterFence = '---';

export const CommentOpeningMark = '<!--';

export const CommentClosingMark = '-->';

export const InlineComment = /<!--[\s\S]*?-->/g;

export const TableRow = /^ *\|/;

export const QuoteLine = /^ *>/;

export const HtmlBlock = /^ *<\/?[A-Za-z][\w-]*(?:[\s/>]|$)/;

export const CodeSpan = /(`+)[\s\S]*?\1/g;

/**
 * Defines the word that stands in for a code span while a text's sentences are counted.
 */
export const CodeSpanPlaceholder = 'code';

export const InlineLink = /!?\[([^\]]*)\](?:\((?:[^()]|\([^()]*\))*\)|\[[^\]]*\])/g;

export const Autolink = /<[A-Za-z][\w+.-]*:[^\s>]*>/g;

export const BareUrl = /\b[A-Za-z][\w+.-]*:\/\/[^\s<>()]*[^\s<>().,;:!?'"]/g;

export const EmphasisMarks = /[*_]+/g;

export const SentenceEnd = /[.!?]+["')\]’”]*(?=\s|$)/g;

/**
 * Defines the abbreviations whose closing period does not end a sentence.
 */
export const AbbreviationEnd = /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|dr|approx|no)$/i;

export const WordCharacter = /[\p{L}\p{N}]/u;
