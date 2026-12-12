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

type IssueOption = Exclude<Option, 'refuteFindings'> | WorkOption;

type PrAction = Exclude<SayAction['kind'], 'review-when-opened' | 'work-on-issues'>;

/**
 * Defines the words that ask for each way of working on an issue.
 */
const OptionPhrases = {
  addressFeedback:
    /\b(?:address|answer|respond to)\b.*?\b(?:review comments?|feedback|comments?|reviews?|them|it)\b/gi,
  draft: /\b(?:as )?(?:an? )?drafts?\b/gi,
  fixCi: /\bfix\b.*?\bci\b(?: failures?)?|\bget (?:it|them|ci) green\b/gi,
  mergeWhenReady: /\b(?:merge|land)\b/gi,
  planFirst: /\b(?:plan|planning)\b/gi,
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
 * Defines where one part of a prompt ends and the next begins. A refusal starts a part of its own.
 */
const Joints = new RegExp(
  '[,.;!?]+|\\b(?:and|but|then|also|plus)\\b|' +
    "(?=\\b(?:without|no|not|don['’]?t|do\\s+not|never|skip|except|avoid|leave)\\b)",
  'gi',
);
/**
 * Defines how a part stacks the issue it names first on the one it names second.
 */
const StackedOn = /\bstack(?:ed)?\b.*\bon\b/i;
const NotBefore = /(?:don['’]?t|do\s+not|never|not)\s+(?:please\s+)?$/i;
const Refusing = /^\s*(?:without|no|not|don['’]?t|do\s+not|never|skip|except|avoid|leave)\b/i;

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

/**
 * Defines the longest range of issues a prompt can name, past which only its ends are taken.
 */
const LongestRange = 50;

const Noun = '(?:prs?|pull\\s+requests?)';
const Later =
  '(?:,?\\s*(?:once|when|as soon as|after)\\s+(?:it|they|he|she|that|[a-z]+)' +
  "(?:['’]s|\\s+(?:is|are|has|have))?\\s+(?:opens?|opened|ready|up|there|in)" +
  '(?:\\s+(?:it|them|one))?)';
const ReviewOf = new RegExp(
  `\\breview\\s+(?:(?:my|the)\\s+)?([a-z]+)['’]s\\s+` +
    `(?:(?:draft|open|new)\\s+)?(${Noun})\\b(?!\\s*#?\\d)(${Later})?`,
  'gi',
);
const ReviewOfColleague = new RegExp(
  '\\breview\\s+(?:my|the)\\s+(colleague|teammate)s?\\s+' +
    `(?:(?:draft|open|new)\\s+)?(${Noun})\\b(?!\\s*#?\\d)(${Later})?`,
  'gi',
);
const OnceOpenedReview = new RegExp(
  `\\b(?:once|when|as soon as|after)\\s+(?:(?:my|the)\\s+)?([a-z]+)(?:['’]s)?\\s+` +
    `(?:(?:draft\\s+)?(${Noun})\\s+(?:is|are)\\s+(?:open|ready|up)|` +
    '(?:opens?|has\\s+opened|puts\\s+up)\\s+(?:(?:his|her|their|an?|the|its)\\s+)?' +
    `(?:draft\\s+)?${Noun})` +
    `,?\\s*(?:please\\s+)?review\\s+(?:it|them|that)\\b`,
  'gi',
);

/**
 * Defines the words that carry no request of their own, so a part made only of them is not missed.
 */
const Filler = new Set(
  (
    'a after again all alone also am an and any approve approved are as ask at be before ' +
    'both build but by can check could create do does done each first for from get give ' +
    'go going green have he her hey hi his i if implement in into is issue issues it its ' +
    'just later let like make me my need needed new next now number of off ok on once one ' +
    'open opened or our out over own pick please pr prs pull put quickly ready request ' +
    'requests same so spec specs start take test tests thank thanks that the their them ' +
    'then there they this time to top up us want we when with work would write you your ' +
    'yourself'
  ).split(' '),
);

const CannotRead =
  "I can't simulate that. I can pick up an issue (with a plan first, as a draft, self-reviewed " +
  "or stacked), review a pull request or a colleague's when it opens, fix CI, answer feedback, " +
  'rebase or merge.';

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
    ([word]) => !Filler.has(word.toLowerCase().replace(/['’]s$|^['’-]+|['’-]+$/g, '')),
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

  const close = (end: number): void => {
    const left = words.slice(start, end);
    parts.push({
      left,
      references: references
        .filter(reference => reference.start >= start && reference.start < end)
        .toSorted((one, other) => one.start - other.start),
      refuses: Refusing.test(left),
      source: source.slice(start, end),
    });
  };

  for (const { 0: joint, index } of words.matchAll(Joints)) {
    if (index > start || joint.length > 0) {
      close(index);
      start = index + joint.length;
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
  readonly #issues: number[] = [];
  readonly #missed: string[] = [];
  #on: null | number = null;
  readonly #open: OpenPullRequests;
  readonly #options = new Set<IssueOption>();
  #refused = false;
  readonly #refusedIssues = new Set<number>();
  readonly #refusedOptions = new Set<IssueOption>();
  readonly #reviewed: { end: number; start: number }[] = [];
  readonly #source: string;
  #which: null | string = null;

  private constructor(source: string, open: OpenPullRequests) {
    this.#source = source;
    this.#open = open;
  }

  public static read(source: string, open: OpenPullRequests): Reading {
    return new Reader(source, open).#read();
  }

  /**
   * Takes the requests to review someone else's work out of the prompt, since each can run over
   * several parts. Returns what is left of it.
   */
  #colleagues(): string {
    let left = this.#source;
    for (const [phrase, later] of [
      [OnceOpenedReview, true],
      [ReviewOf, false],
      [ReviewOfColleague, false],
    ] as const) {
      for (const match of [...left.matchAll(phrase)]) {
        if (NotBefore.test(left.slice(0, match.index))) {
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
    let known = took(part, WorkVerbs) || part.references.length > 0;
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
   * Reads a part that names issues, which asks to work on them only where it says so or says
   * nothing else.
   */
  #issuesIn(part: Part, references: readonly Reference[]): void {
    this.#optionsIn(part);
    if (!took(part, WorkVerbs) && contentOf(part.left).length > 0) {
      this.#missed.push(part.source.trim());
      return;
    }
    const numbers = references.map(reference => reference.numbers);
    this.#issues.push(
      ...(references.length === 2 && StackedOn.test(part.source)
        ? numbers.toReversed()
        : numbers
      ).flat(),
    );
    this.#antecedent = null;
    this.#miss(part);
  }

  #miss(part: Part): void {
    const leftover = leftoverOf(part);
    if (leftover !== null) {
      this.#missed.push(leftover);
    }
  }

  #optionsIn(part: Part): void {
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
    const base = targets.at(0);
    if (base !== undefined && part.left.search(OptionPhrases.stack) !== -1) {
      this.#on = base;
      this.#options.add('stack');
      took(part, OptionPhrases.stack);
      if (worked.length > 0) {
        this.#issuesIn(part, worked);
      }
      return;
    }
    if (worked.length > 0) {
      this.#issuesIn(part, worked);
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
    const parts = partsOf(this.#source, this.#colleagues());
    const works = parts.some(
      part => !part.refuses && part.references.some(({ kind }) => kind !== 'pr'),
    );
    let start = 0;
    for (const part of parts) {
      const at = this.#source.indexOf(part.source, start);
      start = at + part.source.length;
      if (this.#reviewed.some(review => review.start >= at && review.start < start)) {
        this.#antecedent = this.#comingOf();
      }
      if (part.refuses) {
        this.#decline(part);
      } else {
        this.#part(part, works);
      }
    }
    const issues = [...new Set(this.#issues)].filter(number => !this.#refusedIssues.has(number));
    const actions = [...(issues.length === 0 ? [] : [this.#work(issues)]), ...this.#actions];
    if (actions.length > 0) {
      return { actions, kind: 'read', missed: this.#missed };
    }
    return {
      kind: 'unread',
      why: this.#which ?? (this.#refused && this.#missed.length === 0 ? WillNot : CannotRead),
    };
  }

  #review([whole, name, noun = '', condition = '']: RegExpExecArray, always: boolean): void {
    const numbers = this.#open.openOf(name);
    if (always || condition !== '' || numbers.length === 0) {
      this.#actions.push({ author: name, kind: 'review-when-opened' });
    } else if (numbers.length === 1 || noun.toLowerCase().endsWith('s')) {
      this.#actions.push(...numbers.map((pr): SayAction => ({ kind: 'review-pr', pr })));
    } else {
      this.#which ??= whyWhich(numbers);
      this.#missed.push(whole.trim());
    }
  }

  #work(issues: number[]): SayAction {
    return {
      issues,
      kind: 'work-on-issues',
      ...(this.#on === null ? {} : { on: this.#on }),
      options: Object.fromEntries(
        [...this.#options]
          .filter(option => !this.#refusedOptions.has(option))
          .map(option => [option, true]),
      ),
    };
  }
}

const WillNot = "Okay, I'll leave that alone.";

const YesReply = new RegExp(
  '^\\s*(?:y|yes|yep|yeah|yup|sure|ok|okay|approved?|go ahead|go for it|do it|please do|' +
    'sounds good|looks good|lgtm|(?:the |your |that )?plan (?:is |looks |sounds )?' +
    '(?:approved|fine|good|great))\\b',
  'i',
);
const NoReply = new RegExp(
  "^\\s*(?:n|no|nope|nah|not (?:now|yet)|don['’]?t|do not|leave (?:it|that)|skip (?:it|that)|" +
    'later|wait|hold(?: on| off)?|stop|cancel)\\b',
  'i',
);
const Agreement = new Set(
  (
    'ahead all and approve approved do for fine go good great is it lgtm looks me now perfect ' +
    'plan please sounds start sure thank thanks that the this to very with write yes you your'
  ).split(' '),
);

const Refusal = new Set('alone don hold later leave not off on skip stop t wait yet'.split(' '));

/**
 * Reads a typed answer to a question: a plain yes or no, or words that ask for something else.
 */
export const readReply = (text: string): 'no' | 'words' | 'yes' => {
  const rest = (opening: RegExp): string[] =>
    text
      .replace(opening, ' ')
      .toLowerCase()
      .match(/[a-z]+/g) ?? [];

  if (YesReply.test(text) && rest(YesReply).every(word => Agreement.has(word))) {
    return 'yes';
  }
  return NoReply.test(text) && rest(NoReply).every(word => Agreement.has(word) || Refusal.has(word))
    ? 'no'
    : 'words';
};

/**
 * Reads a typed prompt for the requests the engine can simulate, and names the parts it could not
 * use. It acts only on what a part asks for, never on what one refuses.
 */
export const readPrompt = (prompt: string, open: OpenPullRequests): Reading =>
  Reader.read(prompt, open);
