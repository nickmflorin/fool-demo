import type { InvalidFileError, Result, UnreadableFileError } from '@tooling/lib/errors';

import type { StaleReviewAgentKind } from './constants.mts';
import type { HooksBlockSchema, SkillMetadataSchema } from './schemas.mts';
import type { AgentTierPair, AgentTierRequest } from '../../config/agents.mts';
import type { HookPermissionDecision } from '../../config/hook-dispatch.mts';
import type { ClaudeHookEntry } from '../../config/hooks.mts';
import type { ReviewAgentIds } from '../../config/pull-requests/review-preparation.mts';
import type { DeclarationState, IDeclaration } from '../package-json/index.mts';
import type { z } from 'zod';

/**
 * Defines what a session transcript answers about the prompts the developer typed.
 */
export interface ISessionTranscript {
  /**
   * Reports whether the developer typed a prompt after the one with an id, false where the id is
   * null.
   *
   * Claude Code gives a hand-back, a task notification and a peer message each a prompt id of its
   * own, under an origin other than a typed prompt's.
   */
  hasTypedPromptAfter(promptId: null | string): boolean;
}

/**
 * Defines the variables a settings file's `env` block sets, by name.
 */
export type SettingsEnv = Readonly<Partial<Record<string, string>>>;

/**
 * Defines the `hooks` block a settings file or an agent's frontmatter registers.
 */
export type HooksBlock = z.output<typeof HooksBlockSchema>;

/**
 * Defines what a registration read from a `hooks` block carries beyond the block itself.
 */
export interface HookRegistrationListOptions {
  /**
   * The agent whose frontmatter declares the block, left out for a block a settings file declares.
   */
  readonly agent?: string;
}

/**
 * Defines a hook's invocation as one word of the hook dispatcher's command line names it.
 */
export interface HookInvocationSource {
  readonly args: readonly string[];
  readonly id: string;
}

/**
 * Defines one hook's answer as its run left it.
 */
export interface HookAnswerSource {
  /**
   * The JSON the hook wrote, parsed, or null where it wrote none.
   */
  readonly output: unknown;
  readonly status: number;
  /**
   * The text the hook wrote to stdout that is not JSON, empty where there is none.
   */
  readonly strayOutput: string;
}

/**
 * Defines what a hook's answer is built with beside its output.
 */
export interface HookAnswerOptions {
  /**
   * The status the hook exited with.
   */
  readonly status: number;
}

/**
 * Defines a permission decision with the reasons of the hooks that gave it.
 */
export interface HookPermission {
  readonly decision: HookPermissionDecision;
  /**
   * The reason of each hook that gave the decision, in the order the hooks ran.
   */
  readonly reasons: readonly string[];
}

/**
 * Defines what several hooks' answers to one event merge into before they are written as one.
 */
export interface HookAnswerMerge {
  /**
   * The reason of each answer that blocks the turn.
   */
  readonly blockReasons: readonly string[];
  /**
   * The added context of each answer that carries one.
   */
  readonly contexts: readonly string[];
  /**
   * The event the first answer for one event names, or null where each answer is about the turn.
   */
  readonly event: null | string;
  /**
   * The status of the first hook that exited with a failure, or null where none did.
   */
  readonly failureStatus: null | number;
  /**
   * Whether any hook wrote an answer.
   */
  readonly isAnswered: boolean;
  /**
   * Whether any hook refused the call.
   */
  readonly isRefused: boolean;
  /**
   * The decision that outranks the rest, with the reasons of every hook that gave it, or null where
   * no hook gave one.
   */
  readonly permission: HookPermission | null;
  /**
   * The message of each answer that carries one.
   */
  readonly systemMessages: readonly string[];
  // <--- DEMO ONLY ---> autopilot: the tool input an allowing hook answer replaces
  /**
   * The tool input the first answer that replaces it gives, or null where no answer replaces it.
   */
  readonly updatedInput: null | Readonly<Record<string, unknown>>;
}

/**
 * Defines one hook that a settings file or an agent's frontmatter registers, run by one command at
 * one event under one matcher.
 */
export interface IHookRegistration {
  /**
   * The agent whose frontmatter declares the hook, or undefined for a hook a settings file
   * registers.
   */
  readonly agent: string | undefined;
  /**
   * The words the command hands its script after the hook's identifier: those after the hook
   * runner's hook, those a dispatcher's word joins to the hook, or every word after a script that
   * runs itself.
   */
  readonly args: readonly string[];
  readonly command: string;
  /**
   * The registration's `if` condition on the call, where it carries one.
   */
  readonly condition: string | undefined;
  readonly event: string;
  /**
   * The hook's identifier: the first word the hook runner is handed, the one a dispatcher's word
   * opens with, or the name of a script that runs itself (its folder's, for an `exec.mts`), or null
   * where the command names no script or hands the runner no hook.
   */
  readonly hook: null | string;
  /**
   * Whether the command resolves the checkout from git, guards the script with `[ -f "$h" ]` and
   * execs it.
   *
   * Each part carries a guarantee the harness gives no other way: a worktree runs its own hooks
   * rather than the launch checkout's, a hook that blocks with exit code 2 still blocks, and a
   * script this checkout lacks exits 0 rather than 127, which the harness would report as a
   * failure.
   */
  readonly isResolvedShape: boolean;
  /**
   * The agent, the event and the label joined by spaces, the absent ones left out: the identity a
   * hook table merges repeated registrations on.
   */
  readonly key: string;
  /**
   * The hook as the hook tables name it: its identifier and arguments, or its script and arguments
   * where the registration runs its own, and null where {@link IHookRegistration.hook} is.
   */
  readonly label: null | string;
  /**
   * The tool matcher of the registration, or undefined where it matches every call.
   */
  readonly matcher: string | undefined;
  /**
   * The entry the hook registry holds under {@link IHookRegistration.hook}, or null where that
   * identifier names no hook the registry declares.
   */
  readonly registryEntry: ClaudeHookEntry | null;
  /**
   * Whether the command runs the hook runner or the hook dispatcher, each of which takes the hook's
   * identifier as a word of its command line.
   */
  readonly runsHookRunner: boolean;
  /**
   * The script the command runs, relative to the checkout root, or null where the command does not
   * name it as `h="$r/<path>"`.
   */
  readonly script: null | string;
  /**
   * The timeout the registration sets, in seconds.
   */
  readonly timeout: number | undefined;
}

/**
 * Defines what a check that a settings file registers a hook asks of the registration beyond its
 * identifier.
 */
export interface RegistersHookOptions {
  /**
   * The mode the registration hands the hook, as its first argument or after the hook's identifier
   * in its command, any mode where omitted.
   */
  readonly mode?: string;
}

/**
 * Defines the failures a tolerant read of a settings file admits: a file that is not JSON, or a
 * block the harness reads that is not the shape it reads.
 */
export type SettingsReadError = InvalidFileError | UnreadableFileError;

/**
 * Defines the upstream a vendored skill is kept verbatim against, as its `metadata.json` pins it.
 */
export type SkillUpstream = Readonly<z.output<typeof SkillMetadataSchema>['upstream']>;

/**
 * Defines the fields of the `upstream` block a vendored skill's `metadata.json` records.
 */
export type SkillUpstreamField = 'path' | 'pinnedCommit' | 'repository' | 'verified';

/**
 * Defines the session whose launch directory is looked up, and where its transcripts are filed.
 */
export interface LaunchDirectoryOfOptions {
  readonly projectsDirectory: string;
  readonly sessionId: string;
}

/**
 * Defines one line of the stale review agent report: the agent type, the kind of difference and the
 * absolute path of the current definition, separated by tabs.
 */
export type StaleReviewAgentLine =
  `${(typeof ReviewAgentIds)[number]}\t${StaleReviewAgentKind}\t${string}`;

/**
 * Defines a review agent whose definition exists in the checkout the review runs in.
 */
export interface PresentReviewAgent {
  readonly agent: (typeof ReviewAgentIds)[number];
  readonly file: string;
  readonly path: string;
}

/**
 * Defines the two checkouts whose review agent definitions are compared.
 */
export interface StaleReviewAgentsOptions {
  /**
   * The checkout the review runs in.
   */
  readonly checkoutRoot: string;
  /**
   * The checkout the session loaded its agent definitions from, or null where it is unknown, which
   * lists every present agent as differing in its instructions.
   */
  readonly loadedRoot: null | string;
}

/**
 * Defines a skill's `metadata.json` as its directory carries it, read without throwing.
 */
export interface ISkillMetadata {
  readonly hasUpstream: boolean;
  /**
   * The reason the file does not parse as JSON, or null where it parses or is absent.
   */
  readonly parseError: null | string;
  /**
   * The state of the file: absent where the directory carries no file, invalid where it is not
   * JSON, and valid otherwise.
   */
  readonly state: DeclarationState;
  /**
   * The file's text, or null where it is absent.
   */
  readonly text: null | string;
  /**
   * Each field of the `upstream` object: valid for a non-blank string, absent where it is left out
   * or blank, and invalid for any other value.
   */
  readonly upstream: Readonly<Record<SkillUpstreamField, IDeclaration<string>>>;
}

/**
 * Defines one Claude Code settings file, read and validated once, on the first member that needs
 * it.
 *
 * A file that does not exist reads as one declaring nothing, so every member answers for it.
 */
export interface IClaudeSettingsFile {
  /**
   * The variables the file sets, empty where it sets none.
   *
   * @throws {UnreadableFileError} If the file exists and cannot be read or is not JSON.
   * @throws {InvalidFileError} If a block the harness reads is not the shape it reads.
   */
  readonly env: SettingsEnv;
  readonly exists: boolean;
  /**
   * Every hook the file registers, one per hook a command runs, event and matcher, in declaration
   * order.
   */
  readonly hookRegistrations: readonly IHookRegistration[];
  readonly hooks: HooksBlock;
  /**
   * The file's absolute path.
   */
  readonly path: string;
  /**
   * Reports whether the file registers a hook, and, where a mode is named, whether a registration
   * of it hands that mode as its first argument or its command spells `<id> <mode>` anywhere.
   *
   * A developer's own settings file spells a hook's command freely, beside entries that carry no
   * command at all, which are skipped rather than refused.
   */
  registersHook(id: string, options?: RegistersHookOptions): boolean;
  /**
   * The directories a worktree the harness creates checks out, or null where the file lists none
   * and such a worktree checks out everything.
   */
  readonly sparsePaths: null | string[];
  /**
   * Reads the variables the file sets as {@link IClaudeSettingsFile.env} does, reporting a file
   * that cannot be read, is not JSON or is not the shape the harness reads as an error.
   */
  tryEnv(): Result<SettingsEnv, SettingsReadError>;
  /**
   * Reads whether the file registers a hook as {@link IClaudeSettingsFile.registersHook} does,
   * reporting a file that is not JSON or not the shape the harness reads as an error.
   */
  tryRegistersHook(id: string, options?: RegistersHookOptions): Result<boolean, SettingsReadError>;
}

/**
 * Defines the two settings files one checkout carries: the committed file and the per-machine one
 * beside it.
 */
export interface IClaudeSettings {
  readonly committed: IClaudeSettingsFile;
  /**
   * The variables a session's hooks read: the committed file's, each overridden by the per-machine
   * file's, key by key, as the harness merges them.
   */
  readonly env: SettingsEnv;
  readonly local: IClaudeSettingsFile;
}

/**
 * Defines the models and efforts a subagent may run on, from an agent definition's declared tiers
 * or the default ones.
 */
export interface IAgentTierSet {
  /**
   * Answers whether a subagent may run on the pair a call names.
   */
  admits(request: AgentTierRequest): boolean;
}

/**
 * Defines the outcome of checking an agent definition's frontmatter, which a reader receives in
 * place of a thrown error.
 */
export type AgentDefinitionValidation =
  | {
      readonly pin: AgentTierPair;
      readonly problems?: never;
      readonly tiers: IAgentTierSet;
      readonly valid: true;
    }
  | {
      readonly pin?: never;
      readonly problems: readonly string[];
      readonly tiers?: never;
      readonly valid: false;
    };

/**
 * Defines one agent definition under `.claude/agents/`, read from its frontmatter.
 */
export interface IAgentDefinition {
  /**
   * Answers whether a call of this agent may run on the pair it names, which holds only where the
   * definition is valid and its declared tiers admit the pair.
   */
  admitsTier(request: AgentTierRequest): boolean;
  /**
   * Every hook the frontmatter declares, each carrying the agent's name.
   */
  readonly hookRegistrations: readonly IHookRegistration[];
  /**
   * The hooks the agent's frontmatter declares, empty where it declares none.
   *
   * @throws {TypeError} If the file carries no frontmatter.
   * @throws {YAMLException} If the frontmatter is not valid YAML.
   * @throws {ZodError} If the frontmatter names no agent or declares hooks of another shape.
   */
  readonly hooks: HooksBlock;
  /**
   * Whether the definition is one machine's own: its file name carries the `.local.` marker.
   */
  readonly isLocal: boolean;
  /**
   * The name the frontmatter gives the agent.
   */
  readonly name: string;
  /**
   * The definition's absolute path.
   */
  readonly path: string;
  /**
   * The model and effort the definition pins, or null where the definition is invalid.
   */
  readonly pin: AgentTierPair | null;
  /**
   * The names the frontmatter lists under `skills:`, empty where it lists none.
   *
   * Claude Code preloads the skills an agent lists into its context at start, which is how a card
   * bundle reaches a subagent.
   */
  readonly skills: readonly string[];
  /**
   * The definition's markdown, frontmatter included, read once.
   */
  readonly text: string;
  /**
   * The result of checking the frontmatter against {@link AgentFrontMatterSchema}, and its `name`
   * against the file name with any `.local` marker dropped, which reports an invalid one's problems
   * rather than throwing.
   *
   * Claude Code registers an agent under its frontmatter `name`, and the tier gate finds a
   * definition by its file name, so a call to an agent whose two differ would find no definition
   * and be held to the default tiers.
   */
  readonly validation: AgentDefinitionValidation;
}

/**
 * Defines one skill under `.claude/skills/`: a directory holding a `SKILL.md`.
 */
export interface ISkill {
  /**
   * The name the frontmatter gives the skill, which is its directory's with a local skill's marker
   * dropped.
   *
   * @throws {TypeError} If the frontmatter names another skill, or none.
   */
  readonly declaredName: string;
  /**
   * The absolute path of the skill's `SKILL.md`.
   */
  readonly definitionPath: string;
  /**
   * The text of the skill's `SKILL.md`, frontmatter included, read once.
   */
  readonly definitionText: string;
  /**
   * The trigger-bearing description the frontmatter declares, on one line.
   *
   * @throws {TypeError} If the frontmatter carries no description, or a blank one.
   */
  readonly description: string;
  /**
   * The `description` the frontmatter declares, collapsed to one line, read without throwing:
   * absent where there is no frontmatter or the field is blank.
   */
  readonly descriptionDeclaration: IDeclaration<string>;
  /**
   * The skill's absolute directory.
   */
  readonly directory: string;
  /**
   * Reads the text of a file the skill carries, on each call.
   *
   * @param {string} relativePath The file's path relative to the skill's directory.
   *
   * @throws {Error} If the file cannot be read.
   */
  fileText(relativePath: string): string;
  /**
   * The frontmatter of the skill's `SKILL.md`.
   *
   * @throws {TypeError} If the file carries no frontmatter, or it is not a mapping.
   */
  readonly frontMatter: Readonly<Record<string, unknown>>;
  /**
   * Whether the `SKILL.md` opens with a YAML frontmatter block holding a mapping.
   */
  readonly hasFrontMatter: boolean;
  /**
   * Whether the skill is a card bundle written by `yarn rules:build`, which its directory name
   * marks.
   */
  readonly isGenerated: boolean;
  /**
   * Whether the skill is one machine's own, which the repository does not track.
   */
  readonly isLocal: boolean;
  /**
   * Whether the skill is vendored from an upstream: its directory carries the `metadata.json` that
   * pins the upstream version it is kept verbatim against.
   */
  readonly isVendored: boolean;
  /**
   * The skill's `metadata.json`, read without throwing.
   */
  readonly metadataDeclaration: ISkillMetadata;
  /**
   * The absolute path of the metadata file a vendored skill carries, whether or not it exists.
   */
  readonly metadataPath: string;
  /**
   * The text of the skill's `metadata.json`, or null where its directory carries none.
   */
  readonly metadataText: null | string;
  /**
   * The path of the skill's reference page under the skills catalogue where that page is a module,
   * the module's `index.md`.
   */
  readonly modulePageFileName: string;
  /**
   * The skill's directory name, which a session invokes it by once a local skill's marker is
   * dropped.
   */
  readonly name: string;
  /**
   * The `name` the frontmatter declares, collapsed to one line, read without throwing: absent where
   * there is no frontmatter or the field is blank.
   */
  readonly nameDeclaration: IDeclaration<string>;
  /**
   * Whether the frontmatter's `name` equals the directory's slug, false rather than a throw where
   * the frontmatter declares no readable name.
   */
  readonly nameMatchesDirectory: boolean;
  /**
   * The file name of the skill's reference page under the skills catalogue where that page is one
   * file.
   */
  readonly pageFileName: string;
  /**
   * Resolves the absolute path of a file inside the skill's directory.
   */
  pathOf(relativePath: string): string;
  /**
   * The skill's directory name with a local skill's marker dropped, which is the name its
   * frontmatter is held to.
   */
  readonly slug: string;
  /**
   * The upstream the skill is vendored from, or null where its directory carries no
   * `metadata.json`, or one that is not JSON or does not record a non-blank repository and path and
   * a 40-digit hex pinned commit.
   */
  readonly upstream: null | SkillUpstream;
}

/**
 * Defines the answer that reports why a commit, its files or the hook source could not be obtained.
 */
export interface HookSourceUnavailable {
  readonly commit?: never;
  readonly directory?: never;
  readonly kind: 'unavailable';
  readonly reason: string;
  readonly root?: never;
}

/**
 * Defines the answer to a request for the last commit: its hash, or why it cannot be read.
 */
export type HeadCommitAnswer =
  | HookSourceUnavailable
  | { readonly commit: string; readonly kind: 'commit'; readonly reason?: never };

/**
 * Defines the answer to a request to extract a commit's files: that they were extracted, or why
 * they were not.
 */
export type HeadExtractionAnswer =
  | HookSourceUnavailable
  | { readonly kind: 'extracted'; readonly reason?: never };

/**
 * Defines which files of a commit to extract and where to write them.
 */
export interface HeadExtractionRequest {
  readonly commit: string;
  /**
   * The existing directory that receives the extracted files.
   */
  readonly into: string;
  readonly paths: readonly string[];
}

/**
 * Defines the git operations a `HookSourceSnapshot` is built on.
 */
export interface IHeadSourceGit {
  /**
   * Writes the files a commit holds under the requested paths into the requested directory.
   */
  readonly extract: (request: HeadExtractionRequest) => HeadExtractionAnswer;
  /**
   * Reads the hash of the checkout's last commit.
   */
  readonly headCommit: () => HeadCommitAnswer;
}

/**
 * Defines where an extracted hook source sits and which checkout it stands in for.
 */
export interface HookSourceLocation {
  /**
   * The directory that holds the extracted files.
   */
  readonly directory: string;
  /**
   * The root of the checkout whose paths the extracted files mirror.
   */
  readonly root: string;
}

/**
 * Defines the answer to a request for the hook source: its location, or why there is none.
 */
export type HookSourceSnapshotAnswer =
  | (HookSourceLocation & { readonly kind: 'available'; readonly reason?: never })
  | HookSourceUnavailable;

/**
 * Defines what a `HookSourceSnapshot` is built from.
 */
export interface HookSourceSnapshotOptions {
  /**
   * The folder that holds one extracted source per commit.
   */
  readonly cacheRoot: string;
  readonly git: IHeadSourceGit;
  /**
   * The root of the checkout whose paths the extracted source stands in for.
   */
  readonly root: string;
}
