import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

import yaml from 'js-yaml';
import type { Result } from '@tooling/lib/errors';
import { bodyAfterFrontmatter, parseFrontmatter } from '@tooling/lib/frontmatter';

import type {
  AgentDefinitionValidation,
  HooksBlock,
  IAgentDefinition,
  IHookRegistration,
} from './types.mts';
import type { AgentTierPair, AgentTierRequest } from '../../config/agents.mts';
import type { z } from 'zod';

import { Lazy, Model } from '../base/index.mts';

import { AgentTierSet } from './agent-tier-set.mts';
import { ToolListFrontmatterKeys, UnregisteredAgentFrontmatterKeys } from './constants.mts';
import { HookRegistration } from './hook-registration.mts';
import { AgentFrontMatterSchema, AgentHooksFrontMatterSchema } from './schemas.mts';

type AgentHooksFrontMatter = z.output<typeof AgentHooksFrontMatterSchema>;

type FrontMatterRecord = Readonly<Record<string, unknown>>;

const LocalMarker = /\.local$/;

const problemOf = ({ message, path }: z.ZodIssue): string =>
  `${path.length === 0 ? 'The frontmatter' : `\`${path.join('.')}\``} ${message}.`;

const validationOf = (
  frontMatter: FrontMatterRecord,
  fileName: string,
): AgentDefinitionValidation => {
  const parsed = AgentFrontMatterSchema.safeParse(frontMatter);
  if (!parsed.success) {
    return { problems: parsed.error.issues.map(problemOf), valid: false };
  }
  if (parsed.data.name !== fileName) {
    return {
      problems: [`\`name\` "${parsed.data.name}" does not match the file name "${fileName}".`],
      valid: false,
    };
  }
  return {
    pin: { effort: parsed.data.effort, model: parsed.data.model },
    tiers: new AgentTierSet({ models: parsed.data.models }),
    valid: true,
  };
};

const frontMatterRead = (
  frontMatter: Lazy<FrontMatterRecord>,
): Result<FrontMatterRecord, TypeError | yaml.YAMLException> => {
  try {
    return { data: frontMatter.value };
  } catch (error) {
    if (error instanceof TypeError || error instanceof yaml.YAMLException) {
      return { error };
    }
    throw error;
  }
};

const validationAt = (
  frontMatter: Lazy<FrontMatterRecord>,
  fileName: string,
): AgentDefinitionValidation => {
  const { data, error } = frontMatterRead(frontMatter);
  if (error !== undefined) {
    return { problems: [error.message], valid: false };
  }
  return validationOf(data, fileName);
};

const fileNameOf = (path: string): string => basename(path, '.md').replace(LocalMarker, '');

const toolNamesOf = (value: unknown): unknown => {
  const { data } = AgentFrontMatterSchema.innerType().shape.tools.safeParse(value);
  if (data === undefined) {
    return value;
  }
  return (typeof data === 'string' ? data.split(',') : data).map(name => name.trim()).toSorted();
};

const registrationOf = (frontMatter: FrontMatterRecord): FrontMatterRecord =>
  Object.fromEntries(
    Object.entries(frontMatter).flatMap(([key, value]) => {
      if (UnregisteredAgentFrontmatterKeys.has(key)) {
        return [];
      }
      return [[key, ToolListFrontmatterKeys.has(key) ? toolNamesOf(value) : value] as const];
    }),
  );

/**
 * Reads one agent definition from its frontmatter on the first member that needs it.
 *
 * The {@link AgentDefinition.registration} is the frontmatter Claude Code registers an agent from,
 * which a prompt cannot change, while the {@link AgentDefinition.body} is the instructions a prompt
 * can carry to the running agent.
 */
export class AgentDefinition extends Model<AgentHooksFrontMatter> implements IAgentDefinition {
  public readonly path: string;
  readonly #body = new Lazy((): string => bodyAfterFrontmatter(this.text));
  readonly #frontMatter: Lazy<FrontMatterRecord>;
  readonly #registration = new Lazy(
    (): FrontMatterRecord => registrationOf(this.#frontMatter.value),
  );
  readonly #skills = new Lazy(
    (): readonly string[] =>
      AgentFrontMatterSchema.innerType().shape.skills.safeParse(this.raw.skills).data ?? [],
  );
  readonly #text: Lazy<string>;
  readonly #validation: Lazy<AgentDefinitionValidation>;

  private constructor(path: string, text: Lazy<string>, frontMatter: Lazy<FrontMatterRecord>) {
    super(new Lazy(() => AgentHooksFrontMatterSchema.parse(frontMatter.value)));
    this.path = path;
    this.#frontMatter = frontMatter;
    this.#text = text;
    this.#validation = new Lazy(() => validationAt(frontMatter, fileNameOf(path)));
  }

  public get body(): string {
    return this.#body.value;
  }

  public get hookRegistrations(): readonly IHookRegistration[] {
    return HookRegistration.allIn(this.hooks, { agent: this.name });
  }

  public get hooks(): HooksBlock {
    return this.raw.hooks ?? {};
  }

  public get isLocal(): boolean {
    return basename(this.path).includes('.local.');
  }

  public get name(): string {
    return this.raw.name;
  }

  public get pin(): AgentTierPair | null {
    return this.validation.valid ? this.validation.pin : null;
  }

  public get registration(): FrontMatterRecord {
    return this.#registration.value;
  }

  public get skills(): readonly string[] {
    return this.#skills.value;
  }

  public get text(): string {
    return this.#text.value;
  }

  public get validation(): AgentDefinitionValidation {
    return this.#validation.value;
  }

  /**
   * Builds the model over the definition at an absolute path, read on the first member that needs
   * it.
   */
  public static at(path: string): AgentDefinition {
    const text = new Lazy(() => readFileSync(path, 'utf8'));
    return new AgentDefinition(
      path,
      text,
      new Lazy(() => parseFrontmatter(text.value, { source: path })),
    );
  }

  public admitsTier(request: AgentTierRequest): boolean {
    return this.validation.valid && this.validation.tiers.admits(request);
  }
}
