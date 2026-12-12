/**
 * Defines the shapes of the tokens GitHub and Anthropic issue, which are masked wherever they
 * appear, known or not.
 */
const TokenShapes = [
  /\bgh[a-z]_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bsk-ant-[A-Za-z0-9_-]{20,}/g,
] as const satisfies readonly RegExp[];

export const Masked = '[hidden]';

/**
 * Defines the shortest value that is masked, since hiding a shorter one would hide ordinary words.
 */
const ShortestSecret = 8;

/**
 * Returns the forms a secret can take in a command or a log: as it is, percent-encoded, and in the
 * Base64 of a Basic authorization header, alone or behind a user name.
 */
const formsOf = (secret: string): string[] => [
  secret,
  encodeURIComponent(secret),
  ...['', ':', 'x-access-token:'].map(user =>
    Buffer.from(`${user}${secret}`).toString('base64').replace(/=+$/, ''),
  ),
];

/**
 * Hides secrets in everything shown or recorded: the values it is given, in each form they can
 * take, and anything shaped like a token.
 */
export class Masker {
  readonly #values: readonly string[];

  private constructor(values: readonly string[]) {
    this.#values = values;
  }

  public static of(secrets: readonly string[]): Masker {
    return new Masker(
      secrets
        .map(secret => secret.trim())
        .filter(secret => secret.length >= ShortestSecret)
        .flatMap(formsOf)
        .toSorted((one, other) => other.length - one.length),
    );
  }

  public text(text: string): string {
    return TokenShapes.reduce(
      (left, shape) => left.replace(shape, Masked),
      this.#values.reduce((left, value) => left.replaceAll(value, Masked), text),
    );
  }

  /**
   * Returns a copy of a JSON value with every string in it masked, the keys of objects included.
   */
  public value<Value>(value: Value): Value {
    return JSON.parse(
      JSON.stringify(value, (_key, entry: unknown) =>
        typeof entry === 'string' ? this.text(entry) : entry,
      ),
    ) as Value;
  }
}
