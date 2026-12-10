import { Argument, Command as CommanderCommand, Option } from '@commander-js/extra-typings';

import type { Result } from '../errors.mts';
import type {
  CommanderError,
  CommandUnknownOpts,
  InferArgument,
  InferOptions,
  OptionValues,
  OutputConfiguration,
} from '@commander-js/extra-typings';

import { ArgumentsError, CliError } from './errors.mts';

/**
 * Defines the options and positional arguments a successful parse returns.
 */
export interface ParsedArguments<Options extends OptionValues, Positionals extends unknown[]> {
  readonly options: Options;
  readonly positionals: Positionals;
}

type EmptyOptions = Record<never, never>;

const rethrowAsCliError = (error: CommanderError): never => {
  throw CliError.of(error);
};

const commandTreeOf = (command: CommandUnknownOpts): CommandUnknownOpts[] => [
  command,
  ...command.commands.flatMap(commandTreeOf),
];

/**
 * Wraps a commander command and re-declares its chaining methods, so the options and positionals a
 * chain declares stay inferred and {@link Command.parseArguments} stays reachable after them.
 *
 * Commander's typings return the base command type from every chaining call, so a method added on a
 * subclass would vanish from the type after the first `.option()`.
 */
export class Command<
  Positionals extends unknown[],
  Options extends OptionValues,
  GlobalOptions extends OptionValues,
> {
  readonly #inner: CommanderCommand<Positionals, Options, GlobalOptions>;

  private constructor(inner: CommanderCommand<Positionals, Options, GlobalOptions>) {
    this.#inner = inner;
  }

  public static named(name: string): Command<[], EmptyOptions, EmptyOptions> {
    return new Command(new CommanderCommand(name));
  }

  public addCommand(command: CommandUnknownOpts): this {
    this.#inner.addCommand(command);
    return this;
  }

  public addOption<
    Usage extends string,
    PresetT,
    DefaultT,
    CoerceT,
    Mandatory extends boolean,
    ChoicesT,
  >(
    option: Option<Usage, PresetT, DefaultT, CoerceT, Mandatory, ChoicesT>,
  ): Command<
    Positionals,
    InferOptions<Options, Usage, DefaultT, CoerceT, Mandatory, PresetT, ChoicesT>,
    GlobalOptions
  > {
    return new Command(this.#inner.addOption(option));
  }

  public allowUnknownOption(allowUnknown?: boolean): this {
    this.#inner.allowUnknownOption(allowUnknown);
    return this;
  }

  public argument<S extends string>(
    usage: S,
    description?: string,
  ): Command<[...Positionals, InferArgument<S, undefined>], Options, GlobalOptions>;
  public argument<S extends string, T>(
    usage: S,
    description: string,
    parseArg: (value: string, previous: T) => T,
  ): Command<[...Positionals, InferArgument<S, undefined, T>], Options, GlobalOptions>;
  public argument<S extends string, T>(
    usage: S,
    description?: string,
    parseArg?: (value: string, previous: T) => T,
  ):
    | Command<[...Positionals, InferArgument<S, undefined, T>], Options, GlobalOptions>
    | Command<[...Positionals, InferArgument<S, undefined>], Options, GlobalOptions> {
    const argument = new Argument(usage, description);
    if (parseArg === undefined) {
      return new Command(this.#inner.addArgument(argument));
    }
    return new Command(this.#inner.addArgument(argument.argParser(parseArg)));
  }

  public helpOption(flags?: boolean | string, description?: string): this {
    this.#inner.helpOption(flags, description);
    return this;
  }

  public option<S extends string>(
    usage: S,
    description?: string,
  ): Command<Positionals, InferOptions<Options, S, undefined, undefined, false>, GlobalOptions>;
  public option<S extends string, T>(
    usage: S,
    description: string,
    parseArg: (value: string, previous: T) => T,
  ): Command<Positionals, InferOptions<Options, S, undefined, T, false>, GlobalOptions>;
  public option<S extends string, T>(
    usage: S,
    description?: string,
    parseArg?: (value: string, previous: T) => T,
  ):
    | Command<Positionals, InferOptions<Options, S, undefined, T, false>, GlobalOptions>
    | Command<Positionals, InferOptions<Options, S, undefined, undefined, false>, GlobalOptions> {
    const option = new Option(usage, description);
    if (parseArg === undefined) {
      return new Command(this.#inner.addOption(option));
    }
    return new Command(this.#inner.addOption(option.argParser(parseArg)));
  }

  public parseArguments(
    argv: readonly string[],
  ): Result<ParsedArguments<Options, Positionals>, ArgumentsError> {
    const written: string[] = [];

    const write = (text: string): void => {
      written.push(text);
    };

    this.captureOutput({ writeErr: write, writeOut: write });
    try {
      this.#inner.parse([...argv], { from: 'user' });
    } catch (error: unknown) {
      if (!(error instanceof CliError)) {
        throw error;
      }
      return { error: ArgumentsError.fromCommander(error, { written: written.join('') }) };
    }
    return { data: { options: this.#inner.opts(), positionals: this.#inner.processedArgs } };
  }

  public requiredOption<S extends string>(
    usage: S,
    description?: string,
  ): Command<Positionals, InferOptions<Options, S, undefined, undefined, true>, GlobalOptions>;
  public requiredOption<S extends string, T>(
    usage: S,
    description: string,
    parseArg: (value: string, previous: T) => T,
  ): Command<Positionals, InferOptions<Options, S, undefined, T, true>, GlobalOptions>;
  public requiredOption<S extends string, T>(
    usage: S,
    description?: string,
    parseArg?: (value: string, previous: T) => T,
  ):
    | Command<Positionals, InferOptions<Options, S, undefined, T, true>, GlobalOptions>
    | Command<Positionals, InferOptions<Options, S, undefined, undefined, true>, GlobalOptions> {
    const option = new Option(usage, description).makeOptionMandatory();
    if (parseArg === undefined) {
      return new Command(this.#inner.addOption(option));
    }
    return new Command(this.#inner.addOption(option.argParser(parseArg)));
  }

  public version(version: string): this {
    this.#inner.version(version);
    return this;
  }

  private captureOutput(output: OutputConfiguration): void {
    commandTreeOf(this.#inner).forEach(command => {
      command.exitOverride(rethrowAsCliError).configureOutput(output);
    });
  }
}

/**
 * Resolves the {@link ParsedArguments} that a {@link Command} type's `parseArguments` returns.
 *
 * @template C The type of the command whose parse result is wanted.
 */
export type ParsedArgumentsOf<C> =
  C extends Command<
    infer Positionals extends unknown[],
    infer Options extends OptionValues,
    infer _GlobalOptions extends OptionValues
  >
    ? ParsedArguments<Options, Positionals>
    : never;
