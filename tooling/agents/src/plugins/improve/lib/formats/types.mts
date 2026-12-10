export type JsonValue =
  | boolean
  | JsonValue[]
  | null
  | number
  | string
  | { [key: string]: JsonValue };

export type PathPart = number | string;

/**
 * Defines the outcome of parsing JSON text: the parsed value, or the parser's message.
 */
export type JsonParse =
  | { readonly message: string; readonly ok: false; readonly value?: never }
  | { readonly message?: never; readonly ok: true; readonly value: unknown };

export type ParseError = {
  readonly column: null | number;
  readonly line: null | number;
  readonly message: string;
};

export type ParseResult =
  | { readonly error: ParseError; readonly ok: false; readonly value?: never }
  | { readonly error?: never; readonly ok: true; readonly value: unknown };

export type YamlFile =
  | {
      readonly exists: false;
      readonly parsed: Extract<ParseResult, { readonly ok: false }>;
      readonly text: null;
    }
  | { readonly exists: true; readonly parsed: ParseResult; readonly text: string };

export type FlowPredicate = (keyPath: readonly PathPart[]) => boolean;

export type LayoutDoc =
  | readonly LayoutDoc[]
  | string
  | { readonly broken: LayoutDoc; readonly flat: LayoutDoc; readonly kind: 'if-break' }
  | { readonly contents: LayoutDoc; readonly kind: 'group' }
  | { readonly contents: LayoutDoc; readonly kind: 'indent' }
  | { readonly kind: 'fill'; readonly parts: readonly LayoutDoc[] }
  | { readonly kind: 'line'; readonly soft: boolean };
