/**
 * A GraphQL document parser for the subset the repository's queries use: operations with variable
 * definitions, fields with aliases and arguments, inline fragments, fragment spreads and
 * definitions, and directives (only @include and @skip are honoured).
 */

export type ValueNode =
  | { readonly kind: 'list'; readonly values: readonly ValueNode[] }
  | { readonly kind: 'object'; readonly fields: Readonly<Record<string, ValueNode>> }
  | { readonly kind: 'scalar'; readonly value: unknown }
  | { readonly kind: 'enum'; readonly value: string }
  | { readonly kind: 'variable'; readonly name: string };

export interface DirectiveNode {
  readonly arguments: Readonly<Record<string, ValueNode>>;
  readonly name: string;
}

export type SelectionNode =
  | {
      readonly alias: string;
      readonly arguments: Readonly<Record<string, ValueNode>>;
      readonly directives: readonly DirectiveNode[];
      readonly kind: 'field';
      readonly name: string;
      readonly selections: null | readonly SelectionNode[];
    }
  | { readonly directives: readonly DirectiveNode[]; readonly kind: 'inline'; readonly selections: readonly SelectionNode[]; readonly typeCondition: null | string }
  | { readonly directives: readonly DirectiveNode[]; readonly kind: 'spread'; readonly name: string };

export interface OperationNode {
  readonly kind: 'mutation' | 'query';
  readonly name: null | string;
  readonly selections: readonly SelectionNode[];
  readonly variables: readonly { readonly defaultValue: null | ValueNode; readonly name: string }[];
}

export interface DocumentNode {
  readonly fragments: ReadonlyMap<string, { readonly selections: readonly SelectionNode[]; readonly typeCondition: string }>;
  readonly operations: readonly OperationNode[];
}

type Token =
  | { readonly kind: 'name'; readonly value: string }
  | { readonly kind: 'number'; readonly value: number }
  | { readonly kind: 'punct'; readonly value: string }
  | { readonly kind: 'string'; readonly value: string };

export class GraphQLSyntaxError extends Error {
  public override readonly name = 'GraphQLSyntaxError';
}

const tokenize = (source: string): Token[] => {
  const tokens: Token[] = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index] ?? '';
    if (/[\s,﻿]/.test(char)) {
      index += 1;
    } else if (char === '#') {
      while (index < source.length && source[index] !== '\n') index += 1;
    } else if (source.startsWith('...', index)) {
      tokens.push({ kind: 'punct', value: '...' });
      index += 3;
    } else if ('{}()[]:!=$@|&'.includes(char)) {
      tokens.push({ kind: 'punct', value: char });
      index += 1;
    } else if (source.startsWith('"""', index)) {
      const end = source.indexOf('"""', index + 3);
      if (end === -1) throw new GraphQLSyntaxError('Unterminated block string');
      tokens.push({ kind: 'string', value: source.slice(index + 3, end) });
      index = end + 3;
    } else if (char === '"') {
      let value = '';
      index += 1;
      while (index < source.length && source[index] !== '"') {
        if (source[index] === '\\') {
          const next = source[index + 1] ?? '';
          if (next === 'u') {
            value += String.fromCharCode(Number.parseInt(source.slice(index + 2, index + 6), 16));
            index += 6;
            continue;
          }
          value += ({ b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' } as Record<string, string>)[next] ?? next;
          index += 2;
          continue;
        }
        value += source[index];
        index += 1;
      }
      index += 1;
      tokens.push({ kind: 'string', value });
    } else if (/[-\d]/.test(char)) {
      const match = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(source.slice(index));
      if (match === null) throw new GraphQLSyntaxError(`Unexpected character ${char}`);
      tokens.push({ kind: 'number', value: Number(match[0]) });
      index += match[0].length;
    } else if (/[_A-Za-z]/.test(char)) {
      const match = /^[_A-Za-z][_0-9A-Za-z]*/.exec(source.slice(index));
      const value = match?.[0] ?? char;
      tokens.push({ kind: 'name', value });
      index += value.length;
    } else {
      throw new GraphQLSyntaxError(`Unexpected character "${char}"`);
    }
  }
  return tokens;
};

class Parser {
  #index = 0;
  readonly #tokens: Token[];

  public constructor(tokens: Token[]) {
    this.#tokens = tokens;
  }

  public document(): DocumentNode {
    const operations: OperationNode[] = [];
    const fragments = new Map<string, { selections: readonly SelectionNode[]; typeCondition: string }>();
    while (this.#peek() !== undefined) {
      if (this.#isPunct('{')) {
        operations.push({ kind: 'query', name: null, selections: this.#selectionSet(), variables: [] });
        continue;
      }
      const keyword = this.#name();
      if (keyword === 'fragment') {
        const name = this.#name();
        this.#expectName('on');
        const typeCondition = this.#name();
        this.#directives();
        fragments.set(name, { selections: this.#selectionSet(), typeCondition });
      } else if (keyword === 'query' || keyword === 'mutation') {
        let name: null | string = null;
        if (this.#peek()?.kind === 'name') name = this.#name();
        const variables: { defaultValue: null | ValueNode; name: string }[] = [];
        if (this.#isPunct('(')) {
          this.#expect('(');
          while (!this.#isPunct(')')) {
            this.#expect('$');
            const variable = this.#name();
            this.#expect(':');
            this.#type();
            let defaultValue: null | ValueNode = null;
            if (this.#isPunct('=')) {
              this.#expect('=');
              defaultValue = this.#value();
            }
            this.#directives();
            variables.push({ defaultValue, name: variable });
          }
          this.#expect(')');
        }
        this.#directives();
        operations.push({ kind: keyword, name, selections: this.#selectionSet(), variables });
      } else {
        throw new GraphQLSyntaxError(`Unexpected "${keyword}"`);
      }
    }
    return { fragments, operations };
  }

  #arguments(): Record<string, ValueNode> {
    const args: Record<string, ValueNode> = {};
    if (!this.#isPunct('(')) return args;
    this.#expect('(');
    while (!this.#isPunct(')')) {
      const name = this.#name();
      this.#expect(':');
      args[name] = this.#value();
    }
    this.#expect(')');
    return args;
  }

  #directives(): DirectiveNode[] {
    const directives: DirectiveNode[] = [];
    while (this.#isPunct('@')) {
      this.#expect('@');
      directives.push({ name: this.#name(), arguments: this.#arguments() });
    }
    return directives;
  }

  #expect(value: string): void {
    const token = this.#tokens[this.#index];
    if (token?.kind !== 'punct' || token.value !== value) {
      throw new GraphQLSyntaxError(`Expected "${value}" but found ${token === undefined ? 'the end' : `"${String(token.value)}"`}`);
    }
    this.#index += 1;
  }

  #expectName(value: string): void {
    const name = this.#name();
    if (name !== value) throw new GraphQLSyntaxError(`Expected "${value}" but found "${name}"`);
  }

  #isPunct(value: string): boolean {
    const token = this.#tokens[this.#index];
    return token?.kind === 'punct' && token.value === value;
  }

  #name(): string {
    const token = this.#tokens[this.#index];
    if (token?.kind !== 'name') {
      throw new GraphQLSyntaxError(`Expected a name but found ${token === undefined ? 'the end' : `"${String(token.value)}"`}`);
    }
    this.#index += 1;
    return token.value;
  }

  #peek(): Token | undefined {
    return this.#tokens[this.#index];
  }

  #selectionSet(): SelectionNode[] {
    this.#expect('{');
    const selections: SelectionNode[] = [];
    while (!this.#isPunct('}')) {
      if (this.#isPunct('...')) {
        this.#expect('...');
        const next = this.#peek();
        if (next?.kind === 'name' && next.value === 'on') {
          this.#name();
          const typeCondition = this.#name();
          const directives = this.#directives();
          selections.push({ directives, kind: 'inline', selections: this.#selectionSet(), typeCondition });
        } else if (next?.kind === 'name') {
          const name = this.#name();
          selections.push({ directives: this.#directives(), kind: 'spread', name });
        } else {
          const directives = this.#directives();
          selections.push({ directives, kind: 'inline', selections: this.#selectionSet(), typeCondition: null });
        }
        continue;
      }
      let alias = this.#name();
      let name = alias;
      if (this.#isPunct(':')) {
        this.#expect(':');
        name = this.#name();
      }
      const args = this.#arguments();
      const directives = this.#directives();
      const selections2 = this.#isPunct('{') ? this.#selectionSet() : null;
      selections.push({ alias, arguments: args, directives, kind: 'field', name, selections: selections2 });
      alias = '';
    }
    this.#expect('}');
    return selections;
  }

  #type(): void {
    if (this.#isPunct('[')) {
      this.#expect('[');
      this.#type();
      this.#expect(']');
    } else {
      this.#name();
    }
    if (this.#isPunct('!')) this.#expect('!');
  }

  #value(): ValueNode {
    const token = this.#peek();
    if (token === undefined) throw new GraphQLSyntaxError('Expected a value');
    if (token.kind === 'punct') {
      if (token.value === '$') {
        this.#index += 1;
        return { kind: 'variable', name: this.#name() };
      }
      if (token.value === '[') {
        this.#index += 1;
        const values: ValueNode[] = [];
        while (!this.#isPunct(']')) values.push(this.#value());
        this.#expect(']');
        return { kind: 'list', values };
      }
      if (token.value === '{') {
        this.#index += 1;
        const fields: Record<string, ValueNode> = {};
        while (!this.#isPunct('}')) {
          const name = this.#name();
          this.#expect(':');
          fields[name] = this.#value();
        }
        this.#expect('}');
        return { fields, kind: 'object' };
      }
      throw new GraphQLSyntaxError(`Unexpected "${token.value}"`);
    }
    this.#index += 1;
    if (token.kind === 'name') {
      if (token.value === 'true') return { kind: 'scalar', value: true };
      if (token.value === 'false') return { kind: 'scalar', value: false };
      if (token.value === 'null') return { kind: 'scalar', value: null };
      return { kind: 'enum', value: token.value };
    }
    return { kind: 'scalar', value: token.value };
  }
}

export const parseDocument = (source: string): DocumentNode => new Parser(tokenize(source)).document();
