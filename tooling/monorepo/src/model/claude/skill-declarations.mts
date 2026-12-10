import { z } from 'zod';
import { messageOf } from '@larder/node-lib/errors';

import type { ISkillMetadata, SkillUpstreamField } from './types.mts';
import type { IDeclaration } from '../package-json/index.mts';

import { Lazy } from '../base/index.mts';
import { DeclarationState } from '../package-json/index.mts';

const WhitespaceRun = /\s+/g;

const JsonObject = z.record(z.string(), z.unknown());

/**
 * Reads a frontmatter or metadata field that should hold a non-blank string, in one of three
 * states: absent, or blank, when it is left out; invalid when it holds anything but a string.
 */
export class SkillTextDeclaration implements IDeclaration<string> {
  readonly #raw: unknown;

  public constructor(raw: unknown) {
    this.#raw = raw;
  }

  public get member(): null | string {
    return typeof this.#raw === 'string' && this.#raw.trim() !== ''
      ? this.#raw.replaceAll(WhitespaceRun, ' ').trim()
      : null;
  }

  public get state(): DeclarationState {
    if (this.#raw === undefined || (typeof this.#raw === 'string' && this.#raw.trim() === '')) {
      return DeclarationState.Absent;
    }
    return this.member === null ? DeclarationState.Invalid : DeclarationState.Valid;
  }

  public get text(): string {
    return this.member ?? (this.state === DeclarationState.Absent ? 'none' : String(this.#raw));
  }
}

/**
 * Reads a skill's `metadata.json` from its text on the first member that needs it.
 */
export class SkillMetadata implements ISkillMetadata {
  public readonly text: null | string;
  readonly #parsed = new Lazy((): { error: null | string; json: unknown } => {
    if (this.text === null) {
      return { error: null, json: undefined };
    }
    try {
      const json: unknown = JSON.parse(this.text);
      return { error: null, json };
    } catch (error) {
      return { error: messageOf(error), json: undefined };
    }
  });

  public constructor(text: null | string) {
    this.text = text;
  }

  public get hasUpstream(): boolean {
    return this.#upstream !== null;
  }

  public get parseError(): null | string {
    return this.#parsed.value.error;
  }

  public get state(): DeclarationState {
    if (this.text === null) {
      return DeclarationState.Absent;
    }
    return this.parseError === null ? DeclarationState.Valid : DeclarationState.Invalid;
  }

  public get upstream(): Readonly<Record<SkillUpstreamField, IDeclaration<string>>> {
    const fields = this.#upstream;
    return {
      path: new SkillTextDeclaration(fields?.['path']),
      pinnedCommit: new SkillTextDeclaration(fields?.['pinnedCommit']),
      repository: new SkillTextDeclaration(fields?.['repository']),
      verified: new SkillTextDeclaration(fields?.['verified']),
    };
  }

  get #upstream(): null | Readonly<Record<string, unknown>> {
    const root = JsonObject.safeParse(this.#parsed.value.json);
    const upstream = root.success ? JsonObject.safeParse(root.data['upstream']) : null;
    return upstream?.success === true ? upstream.data : null;
  }
}
