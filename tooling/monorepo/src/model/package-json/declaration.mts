import type { IDeclaration } from './types.mts';

import { Lazy } from '../base/index.mts';

import { PackageJsonModel } from './model.mts';

/**
 * Defines the states a manifest field can be read in where the taxonomy fixes its members.
 */
export const DeclarationState = Object.freeze({
  Absent: 'absent',
  Invalid: 'invalid',
  Valid: 'valid',
} as const);

export type DeclarationState = (typeof DeclarationState)[keyof typeof DeclarationState];

/**
 * Reads a manifest field the taxonomy fixes the members of, read in one of three states.
 *
 * A manifest is untrusted input, so a field naming something the taxonomy does not declare is a
 * state of its own rather than an absence. The command `yarn workspaces:check` exists to report
 * that value back to whoever typed it, and it cannot name what a null has already discarded, which
 * is why the declaration keeps the field as the manifest spells it instead of parsing it with an
 * enum and throwing before the checker it feeds has run.
 */
export abstract class PackageJsonDeclaration<T extends readonly string[] | string>
  extends PackageJsonModel<unknown>
  implements IDeclaration<T>
{
  readonly #member = new Lazy(() => (this.raw === undefined ? null : this.memberOf(this.raw)));

  public get member(): null | T {
    return this.#member.value;
  }

  public get state(): DeclarationState {
    if (this.raw === undefined) {
      return DeclarationState.Absent;
    }
    return this.member === null ? DeclarationState.Invalid : DeclarationState.Valid;
  }

  /**
   * The declaration as the manifest spells it: the member, the value of a non-member, or `none`
   * where the field is absent.
   *
   * A non-member renders its own value rather than a placeholder: the message exists to show
   * whoever typed it what their manifest says.
   */
  public get text(): string {
    if (this.member !== null) {
      return typeof this.member === 'string' ? this.member : JSON.stringify(this.member);
    }
    return this.raw === undefined ? 'none' : this.spelled(this.raw);
  }

  protected abstract memberOf(raw: unknown): null | T;

  protected abstract spelled(raw: unknown): string;
}

/**
 * Describes a manifest field whose value is one member of a list the taxonomy fixes.
 */
export abstract class PackageJsonMemberDeclaration<
  T extends string,
> extends PackageJsonDeclaration<T> {
  protected abstract get members(): readonly T[];

  protected memberOf(raw: unknown): null | T {
    return this.members.find(member => member === raw) ?? null;
  }

  protected spelled(raw: unknown): string {
    return String(raw);
  }
}
