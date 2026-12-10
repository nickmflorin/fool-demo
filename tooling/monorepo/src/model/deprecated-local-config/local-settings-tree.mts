import type { Result } from '@tooling/lib/errors';

import type {
  GeneratedSettingsFileOptions,
  LiteralBrackets,
  LiteralMember,
  LiteralPrintContext,
  LocalSettings,
  PrintedLiteral,
  SettingsMerge,
  SettingsMergeOptions,
} from './types.mts';

import {
  ArrayLiteralBrackets,
  ConversionRefusal,
  DroppedSettingReason,
  IdentifierKeyPattern,
  LiteralIndent,
  ObjectLiteralBrackets,
} from './constants.mts';
import { ConversionRefusedError } from './errors.mts';
import { isPlainSettings, keyPathOf } from './plain-settings.mts';

/**
 * Owns a local settings object read as plain data, as the conversion merges settings into it and
 * prints it as a settings file.
 */
export class LocalSettingsTree {
  readonly #settings: LocalSettings;

  private constructor(settings: LocalSettings) {
    this.#settings = settings;
  }

  static #arrayMembersOf(items: readonly unknown[], keyPath: string): readonly LiteralMember[] {
    return items.map((value, index) => ({
      keyPath: `${keyPath}[${String(index)}]`,
      prefix: '',
      value,
    }));
  }

  static #objectMembersOf(settings: LocalSettings, keyPath: string): readonly LiteralMember[] {
    return Object.entries(settings).flatMap(([key, value]) =>
      value === undefined
        ? []
        : [
            {
              keyPath: keyPathOf(keyPath, key),
              prefix: `${IdentifierKeyPattern.test(key) ? key : LocalSettingsTree.#quoted(key)}: `,
              value,
            },
          ],
    );
  }

  static #printComposite(value: object, context: LiteralPrintContext): PrintedLiteral {
    if (Array.isArray(value)) {
      return LocalSettingsTree.#printMembers(
        LocalSettingsTree.#arrayMembersOf(value, context.keyPath),
        ArrayLiteralBrackets,
        context,
      );
    }
    if (isPlainSettings(value)) {
      return LocalSettingsTree.#printMembers(
        LocalSettingsTree.#objectMembersOf(value, context.keyPath),
        ObjectLiteralBrackets,
        context,
      );
    }
    return LocalSettingsTree.#unprintable(context);
  }

  static #printMembers(
    members: readonly LiteralMember[],
    brackets: LiteralBrackets,
    context: LiteralPrintContext,
  ): PrintedLiteral {
    if (members.length === 0) {
      return { data: `${brackets.open}${brackets.close}` };
    }
    const indent = LiteralIndent.repeat(context.depth + 1);
    const lines = members.reduce<Result<readonly string[], ConversionRefusedError>>(
      (done, { keyPath, prefix, value }) => {
        if (done.error !== undefined) {
          return done;
        }
        const { data, error } = LocalSettingsTree.#printValue(value, {
          depth: context.depth + 1,
          keyPath,
          path: context.path,
        });
        if (error !== undefined) {
          return { error };
        }
        return { data: [...done.data, `${indent}${prefix}${data},`] };
      },
      { data: [] },
    );
    if (lines.error !== undefined) {
      return lines;
    }
    return {
      data: [
        brackets.open,
        ...lines.data,
        `${LiteralIndent.repeat(context.depth)}${brackets.close}`,
      ].join('\n'),
    };
  }

  static #printValue(value: unknown, context: LiteralPrintContext): PrintedLiteral {
    switch (typeof value) {
      case 'bigint':
      case 'function':
      case 'symbol':
      case 'undefined':
        return LocalSettingsTree.#unprintable(context);
      case 'boolean':
        return { data: String(value) };
      case 'number':
        return Number.isFinite(value)
          ? { data: String(value) }
          : LocalSettingsTree.#unprintable(context);
      case 'object':
        if (value === null) {
          return { data: 'null' };
        }
        return LocalSettingsTree.#printComposite(value, context);
      case 'string':
        return { data: LocalSettingsTree.#quoted(value) };
    }
  }

  static #quoted(text: string): string {
    return `'${JSON.stringify(text).slice(1, -1).replaceAll("'", "\\'")}'`;
  }

  static #unprintable({ keyPath, path }: LiteralPrintContext): PrintedLiteral {
    return {
      error: new ConversionRefusedError({ code: ConversionRefusal.Unprintable, keyPath, path }),
    };
  }

  public static of(settings: LocalSettings): LocalSettingsTree {
    return new LocalSettingsTree(settings);
  }

  public printedFile({ header, path }: GeneratedSettingsFileOptions): PrintedLiteral {
    const { data, error } = LocalSettingsTree.#printMembers(
      LocalSettingsTree.#objectMembersOf(this.#settings, ''),
      ObjectLiteralBrackets,
      { depth: 0, keyPath: '', path },
    );
    if (error !== undefined) {
      return { error };
    }
    return {
      data: `${header.importLine}\n\nexport default ${data} satisfies ${header.typeName};\n`,
    };
  }

  public withAbsent(
    additions: LocalSettings,
    { keyPath, source }: SettingsMergeOptions,
  ): SettingsMerge {
    return Object.entries(additions).reduce<SettingsMerge>(
      (outcome, [key, value]) => {
        const path = keyPathOf(keyPath, key);
        if (!Object.hasOwn(outcome.merged, key)) {
          return { dropped: outcome.dropped, merged: { ...outcome.merged, [key]: value } };
        }
        const held = outcome.merged[key];
        if (isPlainSettings(held) && isPlainSettings(value)) {
          const inner = LocalSettingsTree.of(held).withAbsent(value, { keyPath: path, source });
          return {
            dropped: [...outcome.dropped, ...inner.dropped],
            merged: { ...outcome.merged, [key]: inner.merged },
          };
        }
        return {
          dropped: [
            ...outcome.dropped,
            { keyPath: path, reason: DroppedSettingReason.Overridden, source, value },
          ],
          merged: outcome.merged,
        };
      },
      { dropped: [], merged: this.#settings },
    );
  }
}
