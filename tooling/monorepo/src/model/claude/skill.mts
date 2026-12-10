import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import yaml from 'js-yaml';
import { parseFrontmatter } from '@tooling/lib/frontmatter';

import type { ISkill, ISkillMetadata, SkillUpstream } from './types.mts';
import type { IDeclaration } from '../package-json/index.mts';

import { RuleBundleSkillPrefix } from '../../config/rule-bundle-kinds.mts';
import { Lazy, Model } from '../base/index.mts';

import { SkillMetadata, SkillTextDeclaration } from './skill-declarations.mts';
import { SkillMetadataFile } from './skill-metadata-file.mts';

const SkillDefinitionFile = 'SKILL.md';

const LocalSkillPattern = /\.local$/;

const VendoredMetadataFile = 'metadata.json';

const WhitespaceRun = /\s+/g;

/**
 * Reads one skill directory, parsing its `SKILL.md` frontmatter on the first member that needs it.
 */
export class Skill extends Model<Readonly<Record<string, unknown>>> implements ISkill {
  public readonly directory: string;
  readonly #definitionText: Lazy<string>;

  private constructor(directory: string, definitionText: Lazy<string>) {
    super(
      new Lazy(() =>
        parseFrontmatter(definitionText.value, {
          source: join(directory, SkillDefinitionFile),
        }),
      ),
    );
    this.directory = directory;
    this.#definitionText = definitionText;
  }

  public get declaredName(): string {
    if (this.frontMatter['name'] !== this.slug) {
      throw new TypeError(
        `${this.definitionPath} names the skill ${JSON.stringify(this.frontMatter['name'])}, not ` +
          `"${this.slug}".`,
      );
    }
    return this.slug;
  }

  public get definitionPath(): string {
    return join(this.directory, SkillDefinitionFile);
  }

  public get definitionText(): string {
    return this.#definitionText.value;
  }

  public get description(): string {
    if (
      typeof this.frontMatter['description'] !== 'string' ||
      this.frontMatter['description'].trim() === ''
    ) {
      throw new TypeError(`${this.definitionPath} carries no description.`);
    }
    return this.frontMatter['description'].replaceAll(WhitespaceRun, ' ').trim();
  }

  public get descriptionDeclaration(): IDeclaration<string> {
    return new SkillTextDeclaration(this.#tolerantFrontMatter()?.['description']);
  }

  public get frontMatter(): Readonly<Record<string, unknown>> {
    return this.raw;
  }

  public get hasFrontMatter(): boolean {
    return this.#tolerantFrontMatter() !== null;
  }

  public get isGenerated(): boolean {
    return Skill.isGeneratedDirectory(this.directory);
  }

  public get isLocal(): boolean {
    return this.name.endsWith('.local');
  }

  public get isVendored(): boolean {
    return existsSync(join(this.directory, VendoredMetadataFile));
  }

  public get metadataDeclaration(): ISkillMetadata {
    return new SkillMetadata(this.metadataText);
  }

  public get metadataPath(): string {
    return join(this.directory, VendoredMetadataFile);
  }

  public get metadataText(): null | string {
    return this.isVendored ? this.fileText(VendoredMetadataFile) : null;
  }

  public get modulePageFileName(): string {
    return `${this.name}/index.md`;
  }

  public get name(): string {
    return basename(this.directory);
  }

  public get nameDeclaration(): IDeclaration<string> {
    return new SkillTextDeclaration(this.#tolerantFrontMatter()?.['name']);
  }

  public get nameMatchesDirectory(): boolean {
    return this.nameDeclaration.member === this.slug;
  }

  public get pageFileName(): string {
    return `${this.name}.md`;
  }

  public get slug(): string {
    return this.name.replace(LocalSkillPattern, '');
  }

  public get upstream(): null | SkillUpstream {
    return (
      SkillMetadataFile.read(join(this.directory, VendoredMetadataFile)).data?.upstream ?? null
    );
  }

  /**
   * Reads the definition's frontmatter, or null where it has none or it is not valid YAML.
   *
   * A hand-written description commonly opens on an unquoted `Use when:`, which YAML rejects, and a
   * skill author is owed the validator's message naming the file rather than a stack trace.
   */
  #tolerantFrontMatter(): null | Readonly<Record<string, unknown>> {
    try {
      return this.frontMatter;
    } catch (error) {
      if (error instanceof TypeError || error instanceof yaml.YAMLException) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Builds the model over the skill directory at an absolute path, its `SKILL.md` read on the first
   * member that needs it.
   */
  public static at(directory: string): Skill {
    return new Skill(
      directory,
      new Lazy(() => readFileSync(join(directory, SkillDefinitionFile), 'utf8')),
    );
  }

  public static isGeneratedDirectory(directory: string): boolean {
    return basename(directory).startsWith(RuleBundleSkillPrefix);
  }

  /**
   * Reports whether a directory holds a skill: a `SKILL.md` the harness loads.
   */
  public static isSkillDirectory(directory: string): boolean {
    return existsSync(join(directory, SkillDefinitionFile));
  }

  public fileText(relativePath: string): string {
    return readFileSync(this.pathOf(relativePath), 'utf8');
  }

  public pathOf(relativePath: string): string {
    return join(this.directory, relativePath);
  }
}
