/**
 * Defines one option a command's words set, with the value it takes, or an empty string for a flag.
 */
export interface WordOption {
  readonly name: string;
  readonly value: string;
}

/**
 * Defines a command's arguments, split into the options they set and the positionals left over.
 */
export interface ParsedWords {
  readonly options: readonly WordOption[];
  readonly positionals: readonly string[];
}

interface OptionStep {
  readonly consumed: number;
  readonly options: readonly WordOption[];
}

interface WordAt {
  readonly next: string | undefined;
  readonly word: string;
}

const EndOfOptions = '--';

const longOptionStep = ({ next, word }: WordAt, valued: ReadonlySet<string>): OptionStep => {
  const equals = word.indexOf('=');
  if (equals !== -1) {
    return {
      consumed: 1,
      options: [{ name: word.slice(0, equals), value: word.slice(equals + 1) }],
    };
  }
  return valued.has(word)
    ? { consumed: 2, options: [{ name: word, value: next ?? '' }] }
    : { consumed: 1, options: [{ name: word, value: '' }] };
};

const shortOptionStep = ({ next, word }: WordAt, valued: ReadonlySet<string>): OptionStep => {
  const letters = [...word.slice(1)];
  const valuedAt = letters.findIndex(letter => valued.has(`-${letter}`));
  if (valuedAt === -1) {
    return { consumed: 1, options: letters.map(letter => ({ name: `-${letter}`, value: '' })) };
  }
  const flags = letters.slice(0, valuedAt).map(letter => ({ name: `-${letter}`, value: '' }));
  const name = `-${letters.slice(valuedAt, valuedAt + 1).join('')}`;
  const attached = letters.slice(valuedAt + 1).join('');
  return attached === ''
    ? { consumed: 2, options: [...flags, { name, value: next ?? '' }] }
    : { consumed: 1, options: [...flags, { name, value: attached }] };
};

const optionStep = (at: WordAt, valued: ReadonlySet<string>): null | OptionStep => {
  if (at.word.startsWith('--')) {
    return longOptionStep(at, valued);
  }
  return at.word.startsWith('-') && at.word.length > 1 ? shortOptionStep(at, valued) : null;
};

/**
 * Splits a command's arguments into options and positionals, given the options that take a value.
 *
 * Clustered short flags such as `-sSX POST` are split as gh's flag parser and curl split them, the
 * value going to the first valued flag in the cluster.
 */
export const parsedWordsOf = (
  args: readonly string[],
  valued: ReadonlySet<string>,
): ParsedWords => {
  const options: WordOption[] = [];
  const positionals: string[] = [];
  let index = 0;
  while (index < args.length) {
    const word = args[index];
    if (word === EndOfOptions) {
      positionals.push(...args.slice(index + 1));
      break;
    }
    const step = optionStep({ next: args.at(index + 1), word }, valued);
    if (step === null) {
      positionals.push(word);
      index += 1;
    } else {
      options.push(...step.options);
      index += step.consumed;
    }
  }
  return { options, positionals };
};

/**
 * Lists the values the named options were given, in the order the command gives them.
 */
export const optionValuesOf = (parsed: ParsedWords, names: ReadonlySet<string>): string[] =>
  parsed.options.filter(option => names.has(option.name)).map(option => option.value);

/**
 * Reports whether the command gives any of the named options.
 */
export const hasOption = (parsed: ParsedWords, names: ReadonlySet<string>): boolean =>
  parsed.options.some(option => names.has(option.name));
