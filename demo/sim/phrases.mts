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
    /\b(?:address|answer|respond to)\b[^.;,]*?\b(?:review comments?|feedback|comments?|reviews?|them|it)\b/gi,
  draft: /\b(?:as )?(?:an? )?draft\b/gi,
  fixCi: /\bfix\b[^.;,]*?\bci\b(?: failures?)?|\bget (?:it|them|ci) green\b/gi,
  mergeWhenReady: /\b(?:merge|land)\b/gi,
  planFirst: /\b(?:plan|planning)\b/gi,
  selfReview: /\bself[- ]?review(?:s|ed)?\b/gi,
  stack: /\bstack(?:ed)?\b/gi,
} as const satisfies Record<IssueOption, RegExp>;

/**
 * Defines the requests about a pull request that is already open.
 */
const PrPhrases = [
  ['fix-ci', OptionPhrases.fixCi],
  ['address-feedback', OptionPhrases.addressFeedback],
  ['mark-ready', /\bmark\b[^.;,]*?\bready\b(?: for review)?/gi],
  ['rebase', /\brebase\b/gi],
  ['review-pr', /\b(?:self[- ]?)?review\b/gi],
  ['merge', OptionPhrases.mergeWhenReady],
] as const satisfies readonly (readonly [PrAction, RegExp])[];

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
const NumberList =
  `${NumberText}(?:\\s*(?:,|and|&|then|-|–|to|through)\\s*` + `(?:issues?\\s+)?${NumberText})*`;
const IssueNumbers = new RegExp(`\\bissues?\\s+(?:number\\s+)?${NumberList}`, 'gi');
const BareNumbers = new RegExp(
  '\\b(?:pick up|work on|take|implement|do|build|start)\\s+#\\d+' +
    '(?:\\s*(?:,|and|&|-|to)\\s*#?\\d+)*',
  'gi',
);
const PrNumbers = /(?:\b(?:prs?|pull requests?)\s*#?|#)(\d+)/gi;
const StackOnPr = new RegExp(
  '\\bstack\\s+(?:it\\s+|(?:issue\\s+)?#?(\\d+)\\s+)?on(?:\\s+top\\s+of)?\\s+' +
    '(?:the\\s+)?(?:pr|pull\\s+request)\\s*#?(\\d+)',
  'gi',
);
const Negated = new RegExp(
  "\\b(?:no|without(?:\\s+an?|\\s+any)?|don['’]?t|do\\s+not|skip(?:\\s+the)?|never)\\b[^,.;]*?" +
    '\\b(?:self[- ]?review(?:ing|ed)?|plan|planning|draft|stack(?:ing)?|merge|land)\\b' +
    '(?:\\s+(?:it|them|this|that|needed|required|necessary|please|yet))*',
  'gi',
);

const Noun = '(?:prs?|pull\\s+requests?)';
const Later =
  '(?:,?\\s*(?:once|when|as soon as|after)\\s+(?:it|they|he|she|that|[a-z]+)' +
  "(?:['’]s|\\s+(?:is|are|has|have))?\\s+(?:opens?|opened|ready|up|there|in)" +
  '(?:\\s+(?:it|them|one))?)';
const ReviewOf = new RegExp(
  `\\breview\\s+(?:(?:my|the)\\s+)?([a-z]+)['’]s\\s+` +
    `(?:(?:draft|open|new)\\s+)?(${Noun})\\b(${Later})?`,
  'gi',
);
const ReviewOfColleague = new RegExp(
  '\\breview\\s+(?:my|the)\\s+(colleague|teammate)s?\\s+' +
    `(?:(?:draft|open|new)\\s+)?(${Noun})\\b(${Later})?`,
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
    'a after all also am an and approve approved are as ask at be before both build but ' +
    'by can check could create do does done first for from get give go going green have ' +
    'he her hey hi his i if implement in into is issue issues it its just later let like ' +
    'make me my need needed new next now number of off ok on once one open opened or our ' +
    'out over own pick please pr prs pull put ready request requests same so spec specs ' +
    'start take test tests thank thanks that the their them then there they this time to ' +
    'top up us want we when with work would write you your'
  ).split(' '),
);

const CannotRead =
  "I can't simulate that. I can pick up an issue (with a plan first, as a draft, self-reviewed " +
  "or stacked), review a pull request or a colleague's when it opens, fix CI, answer feedback, " +
  'rebase or merge.';

/**
 * Follows which parts of a prompt have been understood, so what is left can be named.
 */
class Text {
  public get left(): string {
    return this.#left;
  }

  /**
   * The parts no request was read from, as the developer typed them.
   */
  public get missed(): string[] {
    const parts: string[] = [];
    let start = 0;
    for (const [whole] of this.#source.matchAll(/[^,.;!?]*?(?:[,.;!?]+|\s+and\s+|$)/gi)) {
      const end = start + whole.length;
      const words = this.#left.slice(start, end).match(/[a-z0-9#'’-]+/gi) ?? [];
      if (
        words.some(word => !Filler.has(word.toLowerCase().replace(/['’]s$|^['’-]+|['’-]+$/g, '')))
      ) {
        parts.push(
          this.#source
            .slice(start, end)
            .replace(/[\s,.;!?]+$|\s+and\s+$/gi, '')
            .trim(),
        );
      }
      start = end;
      if (whole.length === 0) {
        break;
      }
    }
    return parts;
  }
  #left: string;
  readonly #source: string;

  private constructor(source: string) {
    this.#source = source;
    this.#left = source;
  }

  public static of(source: string): Text {
    return new Text(source);
  }

  /**
   * Returns every match of a phrase in what is left, and takes each out of it.
   */
  public take(phrase: RegExp): RegExpExecArray[] {
    const found = [...this.#left.matchAll(phrase)];
    for (const match of found) {
      this.#left =
        this.#left.slice(0, match.index) +
        ' '.repeat(match[0].length) +
        this.#left.slice(match.index + match[0].length);
    }
    return found;
  }
}

const isOption = (name: string): name is IssueOption => Object.hasOwn(OptionPhrases, name);

const numberOf = (text: string): number => {
  const word = NumberWords.findIndex(name => name === text.toLowerCase());
  return word === -1 ? Number(text.replace('#', '')) : word;
};

/**
 * Returns the numbers a list names, a range such as "1-3" spelled out.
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
    if (ranged && last !== undefined) {
      numbers.push(...Array.from({ length: number - last }, (_, index) => last + index + 1));
    } else {
      numbers.push(number);
    }
    ranged = false;
  }
  return [...new Set(numbers)];
};

const whichOf = (numbers: readonly number[]): Reading => ({
  kind: 'unread',
  why:
    numbers.length === 0
      ? 'Which pull request? None is open that I can tell you mean.'
      : `Which pull request? Open: ${numbers.map(number => `#${String(number)}`).join(', ')}.`,
});

/**
 * Reads the requests to review someone else's work: what they open later, or what is open now.
 */
const readReviews = (text: Text, open: OpenPullRequests): Reading => {
  const actions: SayAction[] = text
    .take(OnceOpenedReview)
    .map(([, author]) => ({ author, kind: 'review-when-opened' }));
  for (const [, name, noun, ...condition] of [
    ...text.take(ReviewOf),
    ...text.take(ReviewOfColleague),
  ]) {
    const numbers = open.openOf(name);
    if (condition.some(Boolean) || numbers.length === 0) {
      actions.push({ author: name, kind: 'review-when-opened' });
    } else if (numbers.length === 1 || noun.toLowerCase().endsWith('s')) {
      actions.push(...numbers.map((pr): SayAction => ({ kind: 'review-pr', pr })));
    } else {
      return whichOf(numbers);
    }
  }
  return { actions, kind: 'read', missed: [] };
};

/**
 * Reads the issues to work on and how, or null where the prompt names none.
 */
const readWork = (
  text: Text,
  refused: ReadonlySet<string>,
): Extract<SayAction, { kind: 'work-on-issues' }> | null => {
  const stacked = text.take(StackOnPr).at(0);
  const named = [...text.take(IssueNumbers), ...text.take(BareNumbers)].flatMap(([list]) =>
    numbersIn(
      list.replace(/^\D*?(?=#|\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b)/i, ''),
    ),
  );
  const issues = [
    ...new Set([...named, ...(stacked?.[1] === undefined ? [] : [Number(stacked[1])])]),
  ];
  if (issues.length === 0) {
    return null;
  }
  const options = Object.entries(OptionPhrases).flatMap(([name, phrase]) =>
    isOption(name) && text.take(phrase).length > 0 && !refused.has(name)
      ? [[name, true] as const]
      : [],
  );
  return {
    issues,
    kind: 'work-on-issues',
    ...(stacked === undefined ? {} : { on: Number(stacked[2]) }),
    options: Object.fromEntries(options),
  };
};

/**
 * Reads the requests about pull requests that are already open. One that names no number means
 * the developer's only open one, where there is one.
 */
const readPrRequests = (text: Text, open: OpenPullRequests): Reading => {
  const asked = PrPhrases.filter(([, phrase]) => text.left.search(phrase) !== -1);
  if (asked.length === 0) {
    return { actions: [], kind: 'read', missed: [] };
  }
  const numbers = text.take(PrNumbers).map(match => Number(match[1]));
  const prs = numbers.length === 0 && open.own.length === 1 ? open.own : numbers;
  if (prs.length === 0) {
    return whichOf(open.own);
  }
  return {
    actions: asked.flatMap(([kind, phrase]) =>
      text.take(phrase).length === 0 ? [] : prs.map((pr): SayAction => ({ kind, pr })),
    ),
    kind: 'read',
    missed: [],
  };
};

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
 * use, so nothing asked for is dropped without a word.
 */
export const readPrompt = (prompt: string, open: OpenPullRequests): Reading => {
  const text = Text.of(prompt);
  const reviews = readReviews(text, open);
  switch (reviews.kind) {
    case 'read':
      break;
    case 'unread':
      return reviews;
  }
  const negated = text.take(Negated).map(([phrase]) => phrase);
  const refused = new Set(
    Object.entries(OptionPhrases).flatMap(([name, phrase]) =>
      negated.some(words => words.search(phrase) !== -1) ? [name] : [],
    ),
  );
  const work = readWork(text, refused);
  const actions = work === null ? reviews.actions : [work, ...reviews.actions];
  if (work === null) {
    const requests = readPrRequests(text, open);
    switch (requests.kind) {
      case 'read':
        actions.push(...requests.actions);
        break;
      case 'unread':
        if (actions.length === 0) {
          return requests;
        }
    }
  }
  return actions.length === 0
    ? { kind: 'unread', why: CannotRead }
    : { actions, kind: 'read', missed: text.missed };
};
