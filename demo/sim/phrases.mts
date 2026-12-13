import { z } from 'zod';

import type { Option, SayAction, WorkOption } from './types.mts';

/**
 * Describes what a typed prompt asks for: the actions read from it and the parts that name
 * nothing the engine does, or why nothing could be read.
 */
export type Reading =
  | { actions: SayAction[]; kind: 'read'; missed: string[] }
  | { kind: 'unread'; why: string };

/**
 * Describes the open pull requests a prompt can mean without naming a number.
 */
export interface OpenPullRequests {
  /**
   * The numbers of those by the developer a name or "teammate" stands for.
   */
  openOf: (name: string) => number[];
  own: number[];
}

export type IssueOption = Exclude<Option, 'refuteFindings'> | WorkOption;

type PrAction = Exclude<SayAction['kind'], 'review-when-opened' | 'work-on-issues'>;

/**
 * Defines the words that ask for each way of working on an issue.
 */
const OptionPhrases = {
  addressFeedback:
    /\b(?:address|answer|respond to)\b.*?\b(?:review comments?|feedback|comments?|reviews?|them|it)\b|\b(?:fix|resolve|handle|deal with)\s+(?:(?:the|all|all the|my|his|her|their|every)\s+)?(?:review\s+)?(?:comments?|feedback)\b/gi,
  draft: /\b(?:as )?(?:an? )?drafts?\b/gi,
  fixCi: /\bfix\b.*?\bci\b(?: failures?)?|\bget (?:it|them|ci) green\b/gi,
  mergeWhenReady:
    /\b(?:merge|merging|land|landing|(?<!\b(?:is|are|was|were|been|gets?|already)\s+)(?:merged|landed))\b/gi,
  planFirst:
    /\b(?:(?:come up with|write|make|create|draw up)\s+(?:me\s+)?(?:a|the)\s+)?(?:plan|planning)\b(?:\s+(?:the\s+(?:implementation|work|change)|(?:how\s+)?to\s+(?:implement|build|do|make)\s+(?:it|them|this|that)|it))?/gi,
  planOnPr:
    /\b(?:drafts?\s+)?(?:prs?|pull\s+requests?)\s+(?:with|holding|containing|for)\s+(?:(?:just|only)\s+)?(?:a|the|your)\s+plan\b/gi,
  selfReview: /\bself[- ]?review(?:s|ed|ing)?\b/gi,
  stack: /\bstack(?:ed|ing)?\b/gi,
} as const satisfies Record<IssueOption, RegExp>;

/**
 * Defines the requests about a pull request that is already open.
 */
const PrPhrases = [
  ['fix-ci', OptionPhrases.fixCi],
  ['address-feedback', OptionPhrases.addressFeedback],
  ['mark-ready', /\bmark\b.*?\bready\b(?: for review)?/gi],
  ['rebase', /\brebase\b/gi],
  ['review-pr', /\b(?:self[- ]?)?review(?:ed)?\b/gi],
  ['merge', OptionPhrases.mergeWhenReady],
] as const satisfies readonly (readonly [PrAction, RegExp])[];

/**
 * Defines the option a request about a pull request becomes while its pull request is still to be
 * written, or null where there is none.
 */
const OptionOfPrAction = {
  'address-feedback': 'addressFeedback',
  'fix-ci': 'fixCi',
  'mark-ready': null,
  merge: 'mergeWhenReady',
  rebase: null,
  'review-pr': 'selfReview',
} as const satisfies Record<PrAction, IssueOption | null>;

const WorkVerbs = new RegExp(
  '\\b(?:pick(?:ing)? up|work(?:ing)? on|take(?: on)?|grab|implement|do|build|' +
    'start(?: on)?|handle|tackle|solve|get|read|look at|(?:create|make|write)(?: me)?(?: an?)?|' +
    'open(?: up)?\\s+an?(?:\\s+draft)?\\s+(?:pr|pull request))\\b',
  'gi',
);

/**
 * Defines the words that turn down what follows them.
 */
const Negative =
  '(?:without|no|not|never|nobody|neither|nor|none|skip|except(?:ing)?|avoid|leave|hold|stop|' +
  'cancel|forget|' +
  "ignore|drop|(?:instead|rather|other|apart)\\s+(?:of|than|from)|besides|do\\s+not|\\w+n['’]t|" +
  '(?:do|did|does|should|wo|would|could|is|are|must|need)nt)';

/**
 * Defines where one part of a prompt ends and the next begins. A refusal starts a part of its own.
 */
const Joints = new RegExp(
  `[,.;!?]+|\\b(?:and|but|then|also|plus|so)\\b|(?<!\\bon )(?=\\b${Negative}(?!\\w))`,
  'gi',
);
const Refusing = new RegExp(`^\\s*${Negative}(?!\\w)`, 'i');

/**
 * Defines how the words before a request turn it down, anywhere in the part they share with it.
 */
const NotBefore = new RegExp(
  `\\b${Negative}(?!\\w)(?:(?!\\b(?:and|but|then|also|plus|so)\\b)[^,.;!?])*$`,
  'i',
);

/**
 * Defines the words that keep the request right after them for the developer, or call it a mistake.
 */
const NotAsked =
  /\b(?:let me|i['’]?ll|i will|(?:bad|wrong|unwise|a mistake|(?:bad|terrible|poor) idea) to)\s+(?:\w+\s+)?$/i;

/**
 * Defines phrases that sound like a refusal and are none.
 */
const Idioms = new RegExp(
  "\\b(?:why\\s+(?:don['’]?t\\s+(?:you|we)|not)|(?:can|could|would|wo)n?['’]t\\s+you|" +
    "don['’]?t\\s+forget\\s+to|no\\s+(?:problem|worries|rush)|not\\s+a\\s+problem|" +
    "(?:let\\s+me|i['’]?ll|i\\s+(?:will|can|want\\s+to))\\s+" +
    '(?:see|review|approve|read|check|look\\s+at)(?=\\s+(?:(?:the|a|your)\\s+)?plan))\\b',
  'gi',
);

/**
 * Defines how an exception to a request is put, which holds the whole request back.
 */
const ExceptIf = /\b(?:but\s+)?(?:except|not)\s+(?:if|when|where|unless)\b/gi;

/**
 * Defines what a developer says before they change what they asked for.
 */
const SecondThoughts =
  /\b(?:actually|on second thoughts?|i(?:['’]ve)? changed my mind|scratch that)\b|^\s*(?:wait|hold on|hmm+|sorry)\b(?=\s*[,.!])/gi;

/**
 * Defines the conditions put to be polite, which ask for nothing to be waited for.
 */
const Polite =
  /\b(?:when(?:ever)?|if|as soon as)\s+(?:you\s+(?:can|could|have\s+(?:time|a\s+(?:moment|minute|second))|get\s+(?:a\s+chance|to\s+it)|are\s+(?:ready|free)|do\s*n['’]?t\s+mind)|possible)\b/gi;
const AllBut =
  /\b((?:everything|anything|every\s+issue|any\s+issue|all(?:\s+(?:of\s+them|(?:the\s+)?issues))?)\s+)but\b/gi;

/**
 * Defines how a sentence that asks about the work, rather than for it, begins.
 */
const Asking =
  /^\s*(?:is|are|was|were|did|does|do\s+(?:you|we|i)|has|have|what(?:['’]?s)?|who|why|how|where|which|should)\b(?!\s+(?:about|if)\b)/i;
const AskingWhen = /^\s*when\b/i;

/**
 * Defines a condition no part of a run waits for, so a part that sets one is not acted on.
 */
const Conditional =
  /\b(?:unless|until|later|tomorrow|maybe|perhaps|might|someday|if|when|once|after|as\s+soon\s+as)\b/i;

/**
 * Defines how a sentence that puts its condition first begins, which holds for all of it.
 */
const ConditionFirst =
  /^\s*(?:(?:and|but|then|also|so|please)\s+)*(?:unless|until|if|once|when|after|before|as soon as)\b/i;

/**
 * Defines the words that set work aside, wherever in a part they stand.
 */
const SetAside =
  /\b(?:on (?:hold|ice)|(?:bad|terrible|wrong|poor) idea|be (?:bad|wrong|a mistake|unwise)|no one)\b/i;

/**
 * Defines the words that limit a merge in a way the engine does not follow.
 */
const MergeLimits = /\b(?:only|just|after|before|once|if|when)\b/i;

const Whose = '(?:(?:the|all|all the|my|your)\\s+)?';
const Waited =
  `(?:(?:it|they|that|ci|${Whose}(?:checks?|tests?|prs?|pull\\s+requests?|teammate|colleague))` +
  "(?:['’]s)?\\s+)?(?:(?:is|are|has|have|been|all|gets?|goes|turns?)\\s+)*" +
  '(?:green|approved|approves?(?:\\s+it)?|ready|reviewed|pass(?:es|ed|ing)?)\\b';
const When = '(?:once|when(?:ever)?|if|after|as\\s+soon\\s+as)\\s+';

/**
 * Defines the waits a merge makes by itself: for the approval, for CI and for its readiness.
 */
const MergeWaits = new RegExp(`\\b(?:only\\s+)?${When}${Waited}(?:\\s+and\\s+${Waited})*`, 'gi');

/**
 * Defines the conditions put before a request that a run waits for by itself.
 */
const WaitsFirst = new RegExp(
  `\\b${When}(?:(?:pr|pull\\s+request)?\\s*#?\\d+(?:['’]s)?\\s+)?` +
    `(?:${Waited}(?:\\s+and\\s+${Waited})*|` +
    "there(?:\\s+(?:is|are)|['’]s)\\s+(?:(?:any|new|some)\\s+)?" +
    '(?:review\\s+)?(?:comments?|feedback)|' +
    "(?:it|you)(?:['’](?:s|re)|\\s+(?:is|are))\\s+(?:done|finished|open)" +
    ')\\s*,',
  'gi',
);
const FixWhenRed = /\bif\s+ci\s+(?:fails|breaks|is\s+red|goes\s+red)\s*,?\s*fix\s+(?:it|that)\b/gi;
const NamedPr = /(?:(?:pr|pull\s+request)\s*)?#?\d+/gi;

/**
 * Defines what is said of an issue or a pull request rather than asked for it.
 */
const Statement = /^\s*(?:is|are|was|were|has|have)\b/i;
const Finished = /\b(?:done|closed|finished|merged)\b/i;

/**
 * Defines the words with which a developer keeps a merge for themselves.
 */
const ByMe = /\b(?:me|myself|i(?!\s+(?:want|need|would\s+like)\s+(?:you|it|them|this|that)\b))\b/i;

/**
 * Defines who else a part can give the work to, where they are named before it.
 */
const SomeoneElse =
  /\b(?:teammate|colleague|nick|he|she|they|someone|somebody|let me|i['’]?ll|i will|i['’]d (?:like|prefer) to)\b/i;
const Myself = /\bmyself\b/i;

/**
 * Defines how a part stacks the issue it names first on the one it names second.
 */
const StackedOn = /\bstack(?:ed)?\b.*\bon\b/i;
const OnMine =
  /\bon(?:\s+top\s+of)?\s+(?:my|the|your|that|this)\s+(?:\w+\s+)?(?:prs?|pull\s+requests?)\b/gi;

const NumberWords = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
] as const satisfies readonly string[];

const NumberText = `(?:#?\\d+|(?:${NumberWords.slice(1).join('|')})\\b)`;
const ListJoint = '\\s*(?:,\\s*and\\b|,|and\\b|&|-|–|to\\b|through\\b)\\s*';
const IssueList = new RegExp(
  `\\bissues?\\s+(?:number\\s+)?${NumberText}(?:${ListJoint}(?:issues?\\s+)?${NumberText})*`,
  'gi',
);
const PrList = new RegExp(
  '\\b(?:prs?|pull\\s+requests?)\\s*#?\\d+' +
    `(?:${ListJoint}(?:(?:prs?|pull\\s+requests?)\\s*)?#?\\d+)*`,
  'gi',
);
const BareList = new RegExp(`#\\d+(?:${ListJoint}#?\\d+)*`, 'gi');
const PlainList = new RegExp(
  '(?<=\\b(?:pick up|work on|take|grab|implement|do|start|review|rebase|merge|land)\\s+)' +
    `\\d+\\b(?:${ListJoint}\\d+\\b)*` +
    '(?!\\s*(?:issues?|prs?|pull|comments?|of|more|things?|days?|hours?|%))',
  'gi',
);

/**
 * Defines the longest range of issues a prompt can name, past which only its ends are taken.
 */
const LongestRange = 50;

const Noun = '(?:prs?|pull\\s+requests?)';
const Person = '(?<name>@[\\w-]+|[a-z]+)';
const InQueue = '(?:in\\s+(?:the\\s+)?(?:review\\s+)?queue)';
const Open = `(?:open|up|ready(?:\\s+for\\s+review)?|${InQueue})`;
const ForIssue = '(?:\\s+(?:for|on)\\s+(?:issue\\s+#?|#)(?<issue>\\d+))?';
const Later =
  '(?:,?\\s*(?:once|when|as soon as|after)\\s+(?:it|they|he|she|that|@[\\w-]+|[a-z]+)' +
  "(?:['’]s|\\s+(?:is|are|has|have))?\\s+" +
  `(?:opens?|opened|there|in(?!\\s+(?:the\\s+)?(?:review|queue))|${Open})` +
  `(?:\\s+(?:it|them|one))?(?:\\s+and\\s+${Open})?)`;
const ReviewOf = new RegExp(
  `\\breview\\s+(?:(?:my|the)\\s+(?:(?:colleague|teammate)\\s+(?=@))?)?${Person}['’]s\\s+` +
    `(?:(?:draft|open|new)\\s+)?(?<noun>${Noun})\\b(?!\\s*#?\\d)${ForIssue}(?<later>${Later})?`,
  'gi',
);
const ReviewOfColleague = new RegExp(
  '\\breview\\s+(?:my|the)\\s+(?<name>colleague|teammate)s?\\s+' +
    `(?:(?:draft|open|new)\\s+)?(?<noun>${Noun})\\b(?!\\s*#?\\d)${ForIssue}(?<later>${Later})?`,
  'gi',
);
const ReviewOfTheirs = new RegExp(
  '\\breview\\s+(?<name>their|his|her)\\s+' +
    `(?:(?:draft|open|new)\\s+)?(?<noun>${Noun})\\b(?!\\s*#?\\d)${ForIssue}(?<later>${Later})?`,
  'gi',
);
const OnceOpenedReview = new RegExp(
  '\\b(?:once|when|as soon as|after)\\s+' +
    `(?:(?:my|the)\\s+(?:(?:colleague|teammate)\\s+(?=@))?)?${Person}(?:['’]s)?\\s+` +
    `(?:(?:draft\\s+)?(?<noun>${Noun})${ForIssue}\\s+(?:is|are)\\s+${Open}|` +
    '(?:opens?|has\\s+opened|puts\\s+up)\\s+(?:(?:his|her|their|an?|the|its)\\s+)?' +
    `(?:draft\\s+)?${Noun}${ForIssue.replace('<issue>', '<opened>')})` +
    `(?:\\s+and\\s+(?:is\\s+)?${Open})?` +
    ',?\\s*(?:then\\s+)?(?:please\\s+)?review\\s+(?:it|them|that)\\b',
  'gi',
);

/**
 * Defines how a prompt tells what someone else works on, which is said and not asked for. It ends
 * with its sentence, or where the next thing is asked.
 */
const OthersWork = new RegExp(
  '(?:\\b(?:meanwhile|while|in\\s+the\\s+meantime|at\\s+the\\s+same\\s+time)\\b[\\s,]*)?' +
    '(?<![\\w@])(?:(?:my|the)\\s+(?<role>teammate|colleague)\\b,?\\s*)?' +
    '(?<name>@[\\w-]+|(?:teammate|nick)\\b)?,?\\s*' +
    "(?:is|['’]s)\\s+(?:(?:also|already|currently|now)\\s+)?" +
    '(?:working\\s+on|fixing|doing|implementing|building|adding|writing|handling|taking|on|' +
    'picking\\s+up)\\b[^.!?;\\n]*?\\bissues?\\s+#?\\d+\\b' +
    '(?:,?\\s*and\\s+(?:\\w+ing\\b[^.!?;\\n]*?\\bissue\\s+|issue\\s+)?#?\\d+\\b)*' +
    '(?:,\\s*\\w+(?:ing|ed)\\b(?:(?!\\b(?:and|but|so|then)\\b)[^.!?;,\\n])*)?',
  'gi',
);
const Their = /^(?:their|his|her|the)$/i;

/**
 * Describes someone else's work a prompt tells of, which "their pull request" later stands for.
 */
interface OtherWork {
  issues: number[];
  name: string;
}

/**
 * Defines the words that carry no request of their own, so a part made only of them is not missed.
 */
const Filler = new Set(
  (
    'a after again ahead all alone also am an and any approve approved are as ask at be ' +
    'before both build but by can check claude could create do does done each first for ' +
    'from get give go going green have he hello her hey hi his kindly i if implement in ' +
    'instead into is issue issues it its just later let lets like make me mind my need ' +
    'needed new next now number of off ok okay on once one only open opened or our out ' +
    'over own pick please pr prs pull put quickly rather ready request requests same see ' +
    'show so spec specs start sure take test tests thank thanks that the their them then ' +
    'there they this time to too top up us want we when with work would write yeah yes ' +
    'you your yourself'
  ).split(' '),
);

const Abilities =
  'I can pick up an issue (with a plan first, as a draft, self-reviewed or stacked), review a ' +
  "pull request or a colleague's when it opens, fix CI, answer feedback, rebase or merge.";
const CannotRead = `I'm not sure what to do with that. ${Abilities}`;

/**
 * Defines how a developer asks what Claude does at all.
 */
const AsksAbilities =
  /^\s*(?:(?:hi|hey|hello)\b[\s,]*(?:claude)?[\s,.!]*)?(?:what\s+(?:can|do)\s+you\s+do|how\s+(?:can|do)\s+you\s+help|help)\b[\s?!.]*$/i;

/**
 * Describes the issues or pull requests a prompt names at one place.
 */
interface Reference {
  kind: 'bare' | 'issue' | 'pr';
  numbers: number[];
  start: number;
}

/**
 * Describes one part of a prompt: what it names, and the words no request has been read from yet.
 */
interface Part {
  /**
   * True where its sentence asks about the work rather than for it.
   */
  asks: boolean;
  /**
   * True where its sentence opens with a condition nothing in a run waits for.
   */
  held: boolean;
  left: string;
  references: Reference[];
  refuses: boolean;
  source: string;
}

/**
 * Describes what "it" stands for in the next part: pull requests named by number, or one that is
 * still to be opened.
 */
type Antecedent = 'coming' | null | readonly number[];

/**
 * True of every action but a merge, which cannot be undone.
 */
const isHarmless = ({ kind }: SayAction): boolean => {
  switch (kind) {
    case 'address-feedback':
    case 'fix-ci':
    case 'mark-ready':
    case 'rebase':
    case 'review-pr':
    case 'review-when-opened':
    case 'work-on-issues':
      return true;
    case 'merge':
      return false;
  }
};

/**
 * Returns a merge as one that waits until its pull request is ready, and any other action as it is.
 */
const whenReady = (action: SayAction): SayAction => {
  switch (action.kind) {
    case 'address-feedback':
    case 'fix-ci':
    case 'mark-ready':
    case 'rebase':
    case 'review-pr':
    case 'review-when-opened':
    case 'work-on-issues':
      return action;
    case 'merge':
      return { ...action, whenReady: true };
  }
};

const AskedReviewSchema = z.object({
  issue: z.string().optional(),
  later: z.string().optional(),
  name: z.string(),
  noun: z.string().optional(),
  opened: z.string().optional(),
});

const TellingSchema = z.object({
  name: z.string().optional(),
  role: z.string().optional(),
});

const isOption = (name: string): name is IssueOption => Object.hasOwn(OptionPhrases, name);

const blanked = (text: string, start: number, length: number): string =>
  text.slice(0, start) + ' '.repeat(length) + text.slice(start + length);

/**
 * Takes a phrase out of a part. Returns true where it was there.
 */
const took = (part: Part, phrase: RegExp): boolean => {
  const before = part.left;
  part.left = before.replace(phrase, match => ' '.repeat(match.length));
  return part.left !== before;
};

const numberOf = (text: string): number => {
  const word = NumberWords.findIndex(name => name === text.toLowerCase());
  return word === -1 ? Number(text.replace('#', '')) : word;
};

/**
 * Returns the numbers a list names, a range such as "1-3" or "3-1" spelled out.
 */
const numbersIn = (list: string): number[] => {
  const numbers: number[] = [];
  let ranged = false;
  for (const [part] of list.matchAll(
    new RegExp(`${NumberText}|-|–|\\bto\\b|\\bthrough\\b`, 'gi'),
  )) {
    if (/^(?:-|–|to|through)$/i.test(part)) {
      ranged = true;
      continue;
    }
    const number = numberOf(part);
    const last = numbers.at(-1);
    const span = last === undefined ? 0 : Math.abs(number - last);
    if (ranged && last !== undefined && span <= LongestRange) {
      numbers.push(
        ...Array.from(
          { length: span },
          (_, index) => last + (index + 1) * Math.sign(number - last),
        ),
      );
    } else {
      numbers.push(number);
    }
    ranged = false;
  }
  return [...new Set(numbers)];
};

const contentOf = (text: string): RegExpExecArray[] =>
  [...text.matchAll(/[a-z0-9'’-]+/gi)].filter(
    ([word]) =>
      !Filler.has(word.toLowerCase().replace(/['’](?:s|d|ll|re|ve|m)$|^['’-]+|['’-]+$/g, '')),
  );

/**
 * Returns the words of a part nothing was read from, with the small words around them, or null
 * where every one was used.
 */
const leftoverOf = (part: Part): null | string => {
  const content = contentOf(part.left);
  const first = content.at(0);
  const last = content.at(-1);
  if (first === undefined || last === undefined) {
    return null;
  }
  const lead = /(?:[a-z'’]+\s+)*$/i.exec(part.left.slice(0, first.index));
  return part.source.slice(lead?.index ?? first.index, last.index + last[0].length).trim();
};

const whyWhich = (numbers: readonly number[]): string =>
  numbers.length === 0
    ? 'Which pull request? None is open that I can tell you mean.'
    : `Which pull request? Open: ${numbers.map(number => `#${String(number)}`).join(', ')}.`;

/**
 * Splits a prompt into parts, keeping a list such as "issues 1, 2 and 4" whole.
 */
const partsOf = (source: string, masked: string): Part[] => {
  const references: Reference[] = [];
  let words = masked;
  for (const [kind, list] of [
    ['issue', IssueList],
    ['pr', PrList],
    ['bare', BareList],
    ['bare', PlainList],
  ] as const) {
    for (const match of [...words.matchAll(list)]) {
      references.push({
        kind,
        numbers: numbersIn(match[0].replace(/\b(?:issues?|prs?|pull\s+requests?|number)\b/gi, ' ')),
        start: match.index,
      });
      words = blanked(words, match.index, match[0].length);
    }
  }
  const parts: Part[] = [];
  let start = 0;
  let asks = false;
  let held = false;

  const opens = (): void => {
    const rest = words.slice(start);
    const opening = rest.split(/[,.;!?]/, 1).join('');
    const named = /[\w#]/.test(source.slice(start, start + rest.search(/\S|$/)));
    asks = !named && (AskingWhen.test(rest) ? /^[^.;!]*\?/.test(rest) : Asking.test(rest));
    held = ConditionFirst.test(rest) && rest.charAt(opening.length) === ',';
  };

  const close = (end: number): void => {
    const left = words.slice(start, end);
    parts.push({
      asks,
      held,
      left,
      references: references
        .filter(reference => reference.start >= start && reference.start < end)
        .toSorted((one, other) => one.start - other.start),
      refuses: Refusing.test(left) || SetAside.test(left),
      source: source.slice(start, end),
    });
  };

  opens();
  for (const { 0: joint, index } of words.matchAll(Joints)) {
    if (index > start || joint.length > 0) {
      close(index);
      start = index + joint.length;
      if (/[.;!?]/.test(joint)) {
        opens();
      }
    }
  }
  close(words.length);
  return parts;
};

/**
 * Reads the parts of a prompt in order, so each request keeps to what its own part names and "it"
 * means what the part before named.
 */
class Reader {
  readonly #actions: SayAction[] = [];
  #antecedent: Antecedent = null;
  /**
   * The parts that ask for a merge, which is not done where any other part was not understood.
   */
  readonly #merges: string[] = [];
  readonly #missed: string[] = [];
  #on: null | number = null;
  readonly #open: OpenPullRequests;
  readonly #options = new Set<IssueOption>();
  readonly #others: OtherWork[] = [];
  #refused = false;
  readonly #refusedIssues = new Set<number>();
  readonly #refusedMerges: number[] = [];
  readonly #refusedOptions = new Set<IssueOption>();
  #refusesMerge = false;
  readonly #reviewed: { end: number; start: number }[] = [];
  readonly #source: string;
  #stops = false;
  /**
   * True where the merge asked for waits for an approval or for CI.
   */
  #waits = false;
  #which: null | string = null;
  /**
   * The issues to work on, each group with the pull request its first is stacked on.
   */
  readonly #works: { issues: number[]; on: null | number }[] = [];

  private constructor(source: string, open: OpenPullRequests) {
    this.#source = source;
    this.#open = open;
  }

  public static read(source: string, open: OpenPullRequests): Reading {
    return new Reader(source, open).#read();
  }

  /**
   * Returns the numbers a prompt says not to merge, none where it names none, or null where it
   * turns down no merge but one of the work it asks for itself.
   */
  public static refusedMergeIn(source: string): null | number[] {
    const reader = new Reader(source, { openOf: () => [], own: [] });
    reader.#read();
    return reader.#refusesMerge && (reader.#refusedMerges.length > 0 || reader.#works.length === 0)
      ? reader.#refusedMerges
      : null;
  }

  /**
   * Takes the requests to review someone else's work out of the prompt, since each can run over
   * several parts. Returns what is left of it.
   */
  #colleagues(): string {
    let left = this.#source
      .replace(Polite, words => ' '.repeat(words.length))
      .replace(/\bunmerged\b/gi, 'no merge')
      .replace(SecondThoughts, words => ' '.repeat(words.length))
      .replace(ExceptIf, words => 'unless'.padEnd(words.length))
      .replace(Idioms, words => ' '.repeat(words.length))
      .replace(FixWhenRed, words => 'fix ci'.padEnd(words.length))
      .replace(AllBut, '$1not')
      .replace(OthersWork, (words, ...rest) => this.#tellsOf(words, rest.at(-1)));
    for (const [phrase, later] of [
      [OnceOpenedReview, true],
      [ReviewOf, false],
      [ReviewOfColleague, false],
      [ReviewOfTheirs, false],
    ] as const) {
      for (const match of [...left.matchAll(phrase)]) {
        const before = left.slice(0, match.index);
        if (NotBefore.test(before) || NotAsked.test(before)) {
          continue;
        }
        this.#review(match, later);
        this.#reviewed.push({ end: match.index + match[0].length, start: match.index });
        left = blanked(left, match.index, match[0].length);
      }
    }
    return left;
  }

  /**
   * Returns what "it" means after a request to review a colleague's work: the pull requests
   * reviewed now, or one still to come.
   */
  #comingOf(): 'coming' | number[] {
    return this.#actions.some(({ kind }) => kind === 'review-when-opened')
      ? 'coming'
      : this.#actions.flatMap(action => (action.kind === 'review-pr' ? [action.pr] : []));
  }

  #decline(part: Part): void {
    if (part.left.search(OptionPhrases.mergeWhenReady) !== -1) {
      this.#refusesMerge = true;
      this.#refusedMerges.push(...part.references.flatMap(({ numbers }) => numbers));
    }
    this.#stops ||= /^\s*(?:stop|cancel)\b/i.test(part.left);
    const plain = part.left.match(new RegExp(NumberText, 'gi')) ?? [];
    for (const number of plain) {
      this.#refusedIssues.add(numberOf(number));
    }
    let known = took(part, WorkVerbs) || part.references.length > 0 || plain.length > 0;
    for (const reference of part.references) {
      switch (reference.kind) {
        case 'bare':
        case 'issue':
          for (const number of reference.numbers) {
            this.#refusedIssues.add(number);
          }
          break;
        case 'pr':
      }
    }
    for (const [name, phrase] of Object.entries(OptionPhrases)) {
      if (isOption(name) && took(part, phrase)) {
        this.#refusedOptions.add(name);
        known = true;
      }
    }
    for (const [, phrase] of PrPhrases) {
      known = took(part, phrase) || known;
    }
    this.#refused ||= known;
    if (!known && contentOf(part.left.replace(Refusing, '')).length > 0) {
      this.#missed.push(part.source.trim());
    }
  }

  /**
   * True where the prompt asks for something else first on the pull request an action is about.
   */
  #isPrepared(action: SayAction): boolean {
    return this.#actions.some(
      other => other !== action && 'pr' in other && 'pr' in action && other.pr === action.pr,
    );
  }

  /**
   * True where a part gives the work it names to someone else.
   */
  #isSomeoneElses(part: Part): boolean {
    const who = Myself.test(part.left) ? { index: 0 } : SomeoneElse.exec(part.left);
    if (who === null) {
      return false;
    }
    return [WorkVerbs, ...PrPhrases.map(([, phrase]) => phrase)].some(
      phrase => part.left.slice(who.index).search(phrase) !== -1,
    );
  }

  /**
   * Reads a part that names issues, which asks to work on them only where it says so or says
   * nothing else.
   */
  #issuesIn(part: Part, references: readonly Reference[], on: null | number = null): void {
    this.#optionsIn(part);
    if (!took(part, WorkVerbs) && contentOf(part.left).length > 0) {
      this.#missed.push(part.source.trim());
      return;
    }
    const numbers = references.map(reference => reference.numbers);
    const issues = (
      references.length === 2 && StackedOn.test(part.source) ? numbers.toReversed() : numbers
    ).flat();
    const group = this.#works.find(work => work.on === null);
    if (on !== null || group === undefined) {
      this.#works.push({ issues, on: on ?? this.#on });
      this.#on = null;
    } else {
      group.issues.push(...issues);
    }
    this.#antecedent = null;
    this.#miss(part);
  }

  /**
   * True where a part asks for a merge in words that are not all understood. A merge cannot be
   * undone, so nothing short of a plain request for one counts.
   */
  #limitsMerge(part: Part): boolean {
    if (part.left.search(OptionPhrases.mergeWhenReady) === -1) {
      return false;
    }
    this.#merges.push(part.source.trim());
    const rest = { ...part };
    for (const phrase of [
      WorkVerbs,
      ...Object.values(OptionPhrases),
      ...PrPhrases.map(([, pull]) => pull),
    ]) {
      took(rest, phrase);
    }
    return MergeLimits.test(part.left) || ByMe.test(part.left) || contentOf(rest.left).length > 0;
  }

  #miss(part: Part): void {
    const leftover = leftoverOf(part);
    if (leftover !== null) {
      this.#missed.push(leftover);
    }
  }

  #optionsIn(part: Part): void {
    // A draft that holds the plan is read before a draft or a plan alone.
    if (took(part, OptionPhrases.planOnPr)) {
      this.#options.add('planOnPr');
    }
    for (const [name, phrase] of Object.entries(OptionPhrases)) {
      if (isOption(name) && took(part, phrase)) {
        this.#options.add(name);
      }
    }
  }

  #part(part: Part, works: boolean): void {
    const pulls = PrPhrases.filter(([, phrase]) => part.left.search(phrase) !== -1);
    const asksWork = part.left.search(WorkVerbs) !== -1 || pulls.length === 0;

    const isPull = ({ kind }: Reference): boolean => {
      switch (kind) {
        case 'bare':
          return !asksWork;
        case 'issue':
          return false;
        case 'pr':
          return true;
      }
    };

    const worked = part.references.filter(reference => !isPull(reference));
    const targets = part.references.filter(isPull).flatMap(({ numbers }) => numbers);
    const stacks = part.left.search(OptionPhrases.stack) !== -1;
    if (stacks && targets.length === 0 && took(part, OnMine)) {
      if (this.#open.own.length !== 1) {
        this.#missed.push(part.source.trim());
        return;
      }
      targets.push(...this.#open.own);
    }
    const base = targets.at(0);
    if (base !== undefined && (stacks || (worked.length > 0 && /\bon\b/i.test(part.left)))) {
      this.#options.add('stack');
      took(part, OptionPhrases.stack);
      if (worked.length > 0) {
        this.#issuesIn(part, worked, base);
        return;
      }
      const last = this.#works.at(-1);
      if (last === undefined) {
        this.#on = base;
      } else {
        last.on = base;
      }
      this.#miss(part);
      return;
    }
    if (worked.length > 0) {
      this.#issuesIn(part, worked);
      if (targets.length > 0) {
        this.#missed.push(targets.map(number => `PR ${String(number)}`).join(', '));
      }
      return;
    }
    if (targets.length > 0) {
      this.#pullsIn(part, pulls, targets);
      return;
    }
    const meant = this.#antecedent;
    if (pulls.length > 0 && meant !== null) {
      if (meant === 'coming') {
        this.#missed.push(part.source.trim());
      } else {
        this.#pullsIn(part, pulls, meant);
      }
      return;
    }
    if (works) {
      const words = part.left;
      this.#optionsIn(part);
      for (const [kind, phrase] of pulls) {
        const option = OptionOfPrAction[kind];
        if (option !== null && took(part, phrase)) {
          this.#options.add(option);
        }
      }
      if (part.left === words && contentOf(words).length > 0) {
        this.#missed.push(part.source.trim());
        return;
      }
      took(part, WorkVerbs);
      this.#miss(part);
      return;
    }
    if (pulls.length > 0) {
      if (this.#open.own.length === 1) {
        this.#pullsIn(part, pulls, this.#open.own);
      } else {
        this.#which ??= whyWhich(this.#open.own);
        this.#missed.push(part.source.trim());
      }
      return;
    }
    if (contentOf(part.left).length > 0) {
      this.#missed.push(part.source.trim());
    }
  }

  #pullsIn(
    part: Part,
    asked: readonly (typeof PrPhrases)[number][],
    targets: readonly number[],
  ): void {
    if (asked.length === 0) {
      this.#missed.push(part.source.trim());
      return;
    }
    for (const [kind, phrase] of asked) {
      if (took(part, phrase)) {
        this.#actions.push(...targets.map((pr): SayAction => ({ kind, pr })));
      }
    }
    took(part, WorkVerbs);
    this.#antecedent = targets;
    this.#miss(part);
  }

  #read(): Reading {
    const parts = partsOf(this.#source, this.#waited(this.#colleagues()));
    const works = parts.some(
      part => !part.refuses && !part.asks && part.references.some(({ kind }) => kind !== 'pr'),
    );
    let start = 0;
    for (const part of parts) {
      const at = this.#source.indexOf(part.source, start);
      start = at + part.source.length;
      if (this.#reviewed.some(review => review.start >= at && review.start < start)) {
        this.#antecedent = this.#comingOf();
      }
      if (!part.asks && part.references.length > 0 && Statement.test(part.left)) {
        if (!Finished.test(part.left)) {
          this.#missed.push(part.source.trim());
        }
        continue;
      }
      if (part.refuses || this.#isSomeoneElses(part)) {
        this.#decline(part);
      } else if (part.asks || part.held || this.#limitsMerge(part) || Conditional.test(part.left)) {
        this.#missed.push(part.source.trim());
      } else {
        this.#part(part, works);
      }
    }
    const missed = [...new Set(this.#missed)].filter(words => words !== '');
    const merges = missed.length === 0;
    if (!merges) {
      this.#options.delete('mergeWhenReady');
    }
    const asked = this.#works.flatMap(({ issues, on }) => {
      const wanted = [...new Set(issues)].filter(number => !this.#refusedIssues.has(number));
      return wanted.length === 0 ? [] : [this.#work(wanted, on)];
    });
    const actions = [
      ...asked,
      ...(merges
        ? this.#actions.map(action =>
            this.#waits || this.#isPrepared(action) ? whenReady(action) : action,
          )
        : this.#actions.filter(isHarmless)),
    ];
    if (actions.length > 0) {
      return {
        actions,
        kind: 'read',
        missed: merges ? [] : [...new Set([...missed, ...this.#merges])],
      };
    }
    return {
      kind: 'unread',
      why: this.#which ?? this.#whyNothing(missed),
    };
  }

  #review(match: RegExpExecArray, always: boolean): void {
    const asked = AskedReviewSchema.parse(match.groups);
    const { author, issues } = this.#whoseIs(asked);
    const numbers = issues === null ? this.#open.openOf(author) : [];
    if (always || asked.later !== undefined || numbers.length === 0) {
      this.#actions.push({
        author,
        kind: 'review-when-opened',
        ...(issues === null ? {} : { issues }),
      });
    } else if (numbers.length === 1 || /s$/i.test(asked.noun ?? '')) {
      this.#actions.push(...numbers.map((pr): SayAction => ({ kind: 'review-pr', pr })));
    } else {
      this.#which ??= whyWhich(numbers);
      this.#missed.push(match[0].trim());
    }
  }

  /**
   * Takes in what a prompt tells of someone else's work, and returns blanks in its place: nothing
   * in it is asked for.
   */
  #tellsOf(words: string, groups: unknown): string {
    const { name, role } = TellingSchema.parse(groups);
    const who = name ?? role;
    if (who === undefined) {
      return words;
    }
    this.#others.push({
      issues: [...words.matchAll(/(?:\bissues?\s+#?|\band\s+#?)(\d+)/gi)].map(([, number]) =>
        Number(number),
      ),
      name: who,
    });
    return ' '.repeat(words.length);
  }

  /**
   * Takes out of a prompt the conditions a run waits for by itself, such as "once it is approved",
   * and leaves the pull request one names. A merge then waits for what it was asked to.
   */
  #waited(words: string): string {
    const left = words
      .replace(WaitsFirst, clause =>
        [...clause.matchAll(NamedPr)].reduce(
          (blank, { 0: name, index }) =>
            blank.slice(0, index) + name + blank.slice(index + name.length),
          ' '.repeat(clause.length),
        ),
      )
      .replace(MergeWaits, clause => ' '.repeat(clause.length));
    this.#waits = left !== words;
    return left;
  }

  /**
   * Returns whose pull request a request to review means and for which issue, where the prompt has
   * told of their work.
   */
  #whoseIs({ issue, name, opened }: z.infer<typeof AskedReviewSchema>): {
    author: string;
    issues: null | number[];
  } {
    const told = Their.test(name)
      ? this.#others.at(-1)
      : this.#others.findLast(other => other.name.toLowerCase() === name.toLowerCase());
    const named = issue ?? opened;
    return {
      author: Their.test(name) ? (told?.name ?? 'teammate') : name,
      issues: named === undefined ? (told?.issues ?? null) : [Number(named)],
    };
  }

  #whyNothing(missed: readonly string[]): string {
    if (this.#merges.length > 0) {
      return (
        `I haven't merged anything, because I wasn't sure of all of "${this.#source.trim()}". ` +
        'Ask for just the merge if you want it.'
      );
    }
    if (AsksAbilities.test(this.#source)) {
      return Abilities;
    }
    if (!this.#refused || missed.length > 0) {
      return CannotRead;
    }
    return this.#stops ? CannotStop : WillNot;
  }

  #work(issues: number[], on: null | number): SayAction {
    return {
      issues,
      kind: 'work-on-issues',
      ...(on === null ? {} : { on }),
      options: Object.fromEntries(
        [...this.#options]
          .filter(option => !this.#refusedOptions.has(option))
          .map(option => [option, true]),
      ),
    };
  }
}

const WillNot = "Okay, I'll leave that alone.";
const CannotStop = "I can't stop work that is already under way. I haven't started anything new.";

const YesReply = new RegExp(
  '^\\s*(?:y|yes|yep|yeah|yup|sure|ok|okay|approved?|go|do it|please do|ship it|start|great|' +
    'proceed|carry (?:it|the plan) out|' +
    "perfect|fine|let['’]?s (?:do (?:it|that)|go)|sounds good|looks good|lgtm|" +
    '(?:the |your |that )?plan (?:is |looks |sounds )?(?:approved|fine|good|great|settled))\\b',
  'i',
);
const NoReply = new RegExp(
  "^\\s*(?:n|no|nope|nah|not this|don['’]?t|do not|never ?mind|" +
    '(?:leave|skip|drop|forget|scrap|abandon|cancel|stop)(?: (?:it|that|this|about it))?)\\b',
  'i',
);

/**
 * Defines the answers that put a decision off, or say something is wrong without saying what.
 */
const NotYet =
  /^\s*(?:(?:(?:no|nope|yes|yeah|ok|okay|please)\b[\s,.!]*(?:but\s+)?)?(?:wait|h[ao](?:ng|ld)(?: on| off)?|not so fast|later|not (?:yet|now)|one (?:moment|sec(?:ond)?)|give me a (?:moment|minute|sec(?:ond)?))\b|(?:i (?:hate|dislike|don['’]?t (?:like|love)) (?:it|this|that|the plan)|not (?:good|great|happy))[\s.!]*$)/i;

/**
 * Defines the small words a reply can open with before it says no.
 */
const Hesitation = /^\s*(?:(?:ok|okay|hmm+|um+|uh|well|actually|sorry)\b[\s,.!-]*)+(?=\S)/i;
const Agreement = new Set(
  (
    'ahead all and approve approved do for fine go good great is it let lgtm looks me now ' +
    'perfect plan please proceed s settled sounds start sure thank thanks that the this to ' +
    'very with write yes you your'
  ).split(' '),
);
const Refusal = new Set(
  'about alone don hold later leave mind never not off on one skip stop t wait yet'.split(' '),
);

/**
 * Defines the words that make the rest of a reply a condition of its yes rather than one more
 * request.
 */
const Conditions = /\b(?:but|first|before|only|instead|if|unless|until|except)\b/i;

export type Reply = 'no' | 'question' | 'wait' | 'words' | 'yes';

/**
 * Reads a typed answer to a question: a plain yes or no, a question back, not yet, or words that
 * ask for something else.
 */
export const readReply = (text: string): Reply => {
  const rest = (opening: RegExp, from = text): string[] =>
    from
      .replace(opening, ' ')
      .toLowerCase()
      .match(/[a-z]+/g) ?? [];

  if (YesReply.test(text) && rest(YesReply).every(word => Agreement.has(word))) {
    return 'yes';
  }
  const plain = text.replace(Hesitation, '');
  if (NotYet.test(plain)) {
    return 'wait';
  }
  if (
    NoReply.test(plain) &&
    rest(NoReply, plain).every(word => Agreement.has(word) || Refusal.has(word))
  ) {
    return 'no';
  }
  return Asking.test(text) ? 'question' : 'words';
};

/**
 * Splits a reply that says yes and then asks for more, such as "yes, and pick up issue 4 too".
 * Returns what else it asks for, or null where the yes stands alone or comes with a condition.
 */
export const readYesAnd = (text: string): null | string => {
  const opening = YesReply.exec(text);
  if (opening === null || Conditions.test(text)) {
    return null;
  }
  const more = text.slice(opening[0].length).replace(/^[\s,.;:!-]*(?:and|also|then)?\s*/i, '');
  return more !== '' && readPrompt(more, { openOf: () => [], own: [] }).kind === 'read'
    ? more
    : null;
};

/**
 * Defines the ways of working that are of one issue alone, whatever comes after it.
 */
const OwnOptions = [
  'addressFeedback',
  'draft',
  'fixCi',
  'mergeWhenReady',
  'selfReview',
] as const satisfies readonly IssueOption[];

const GoesOn =
  /^[\s,.;:!-]*(?:(?:and|also|then|please|proceed|go ahead|start|carry it out)\b[\s,.;:!-]*)*/i;
const WithoutWaiting =
  /\b(?:(?:and\s+)?(?:then\s+)?(?:proceed|go on|carry on|start)\s+)?without\s+(?:waiting(?:\s+for\s+(?:me|my\s+\w+))?|asking(?:\s+me)?)\b/i;
const OnceWritten =
  /\b(?:once|when|after|as soon as)\s+(?:the\s+)?(?:code|it|work)(?:['’]s|\s+is)\s+(?:in|there|written|done)\b/i;

/**
 * Describes a go-ahead to a plan, with what its developer asks for along with it.
 */
export interface Proceed {
  actions: SayAction[];
  missed: string[];
  /**
   * What they want of the planned issue itself, such as a draft or a self-review.
   */
  options: IssueOption[];
}

/**
 * Reads a go-ahead to the plan of an issue that asks for more, such as "looks good, proceed. Open a
 * PR and self review it, then plan issue 2 and stack it on top". Returns null where it is no
 * go-ahead, comes with a condition, or asks for nothing more.
 */
export const readProceed = (
  text: string,
  issue: number,
  open: OpenPullRequests,
): null | Proceed => {
  const opening = YesReply.exec(text);
  if (opening === null || Conditions.test(text)) {
    return null;
  }
  const more = text.slice(opening[0].length).replace(GoesOn, '');
  if (!/[a-z]/i.test(more)) {
    return null;
  }
  const reading = readPrompt(
    [
      `pick up issue ${String(issue)}.`,
      more.replace(WithoutWaiting, ' ').replace(OnceWritten, ' '),
    ].join(' '),
    open,
  );
  switch (reading.kind) {
    case 'read':
      break;
    case 'unread':
      return null;
  }
  const asked: Proceed = { actions: [], missed: reading.missed, options: [] };
  // A plan they will not wait for is told and not put to them.
  const dropped = new Set(WithoutWaiting.test(text) ? ['planFirst'] : []);
  for (const action of reading.actions) {
    if (action.kind !== 'work-on-issues' || !action.issues.includes(issue)) {
      asked.actions.push(action);
      continue;
    }
    asked.options.push(...OwnOptions.filter(name => action.options?.[name] === true));
    const issues = action.issues.filter(number => number !== issue);
    if (issues.length > 0) {
      asked.actions.push({
        issues,
        kind: 'work-on-issues',
        options: Object.fromEntries(
          Object.entries(action.options ?? {}).filter(([name]) => !dropped.has(name)),
        ),
      });
    }
  }
  return asked.actions.length + asked.options.length + asked.missed.length === 0 ? null : asked;
};

/**
 * Reads a typed prompt for the requests the engine can simulate, and names the parts it could not
 * use. It acts only on what a part asks for, never on what one refuses.
 */
export const readPrompt = (prompt: string, open: OpenPullRequests): Reading =>
  Reader.read(prompt, open);

const ChangedMind = /^\s*(?:actually[\s,]*)?i(?:['’]ve)? changed my mind[\s.!]*$/i;

/**
 * Reads words said while a merge waits for the ones that call it off. Returns the numbers they
 * name, none where they call off whatever waits, or null where they call off nothing.
 */
export const refusedMergeIn = (text: string): null | number[] => {
  if (ChangedMind.test(text)) {
    return [];
  }
  switch (readReply(text)) {
    case 'no':
    case 'wait':
      return [];
    case 'question':
    case 'words':
    case 'yes':
      return Reader.refusedMergeIn(text);
  }
};
