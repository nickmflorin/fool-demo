import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

import { z } from 'zod';
import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { Checkout, checkoutRootOf } from '@tooling/github/checkouts';
import type { Hook, HookOutcome } from '@tooling/lib/claude-hooks';
import { advice, denial } from '@tooling/lib/claude-hooks';
import { DeletedLineThreshold } from '@tooling/monorepo/config/change-scope';
import { ChangeScopeMode, ChangeScopeModes } from '@tooling/monorepo/config/hooks';
import { isMachineWrittenPath, Paths } from '@tooling/monorepo/config/paths';
import { WorkspaceId } from '@tooling/monorepo/config/workspaces';
import type { IRepository, SharedWorkspace } from '@tooling/monorepo/model';
import { Repository } from '@tooling/monorepo/model';

import { changeScopeStateDir, claimOnce } from '../../../sessions/index.mts';

/**
 * Defines the shared infrastructure change-scope.md names in its escalation table, by the path
 * shape each takes in this repository. The API contract is what a client is written against: the
 * controllers, the GraphQL resolvers and the transfer objects, which live under a `dto/` directory
 * whether or not their file carries the `.dto.ts` suffix.
 */
export const SharedInfrastructure = [
  {
    kind: 'the migration ledger',
    matches: (path: string) => Paths.workspaces[WorkspaceId.Api].migrations.contains(path),
  },
  {
    kind: 'the API contract',
    matches: (path: string) =>
      Paths.workspaces[WorkspaceId.Api].sources.contains(path) &&
      (path.includes('/dto/') ||
        ['.controller.ts', '.resolver.ts', '.dto.ts'].some(suffix => path.endsWith(suffix))),
  },
];

const PayloadSchema = z
  .object({
    tool_input: z
      .object({
        content: z.string().optional(),
        edits: z
          .array(z.object({ new_string: z.string(), old_string: z.string() }).passthrough())
          .optional(),
        file_path: z.string().optional(),
        new_string: z.string().optional(),
        old_string: z.string().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

type HookPayload = z.infer<typeof PayloadSchema>;

type EditInput = NonNullable<HookPayload['tool_input']>;

/**
 * Reads the shared libraries from the manifests: every workspace whose manifest does not declare
 * the tooling sub-type, and that two or more other workspaces declare as a workspace dependency, or
 * none where the manifests cannot be read.
 *
 * The tooling workspaces are consumed as configuration by every package and gated by their own
 * suites and CI jobs, so a change there is not the blast-radius case the rule describes.
 *
 * @param {IRepository} repository The repository to read from.
 *
 * @returns {readonly SharedWorkspace[]} The shared workspaces, with their dependents.
 */
export const sharedWorkspaces = (repository: IRepository): readonly SharedWorkspace[] => {
  const { data, error } = repository.sharedWorkspaces();
  if (error !== undefined) {
    stdout.warn(
      `The change-scope hook could not read the workspace manifests: ${messageOf(error)}`,
    );
    return [];
  }
  return data;
};

/**
 * Defines a row of change-scope.md an edit crosses.
 */
export interface ScopeRow {
  /**
   * The sentinel key, claimed once per session, so a row reports once however many edits cross it.
   */
  readonly key: string;
  readonly message: string;
}

const isTestFile = (path: string): boolean => /\.(test|spec)\.[cm]?[jt]sx?$/.test(path);

/**
 * Resolves the path row a file crosses, if any: a shared library's surface first, then the shared
 * infrastructure the rule names.
 *
 * A spec inside a shared library is not its public surface, so it crosses nothing.
 *
 * @param {string} path The file's path, relative to the checkout root.
 * @param {readonly SharedWorkspace[]} shared
 *   The shared workspaces, as {@link sharedWorkspaces} derives them.
 */
export const pathRowFor = (path: string, shared: readonly SharedWorkspace[]): null | ScopeRow => {
  if (isTestFile(path)) {
    return null;
  }
  const library = shared.find(entry => entry.workspace.contains(path));
  if (library !== undefined) {
    return {
      key: `library-${library.workspace.name}`,
      message:
        `SCOPE: ${path} is inside ${library.workspace.name}, a shared library ` +
        `${library.dependents.length} workspaces depend on ` +
        `(${library.dependents.map(dependent => dependent.name).join(', ')}). ` +
        '.claude/rules/workflow/change-scope.md asks for the call sites to be found before a ' +
        'shared module changes, and for the change plan to be presented first once six or more ' +
        `import it: git grep -l "from '${library.workspace.name}" -- '*.ts' '*.tsx' '*.mts' | wc ` +
        '-l. Nothing here has checked whether that conversation happened.',
    };
  }
  const infrastructure = SharedInfrastructure.find(entry => entry.matches(path));
  if (infrastructure !== undefined) {
    return {
      key: `infrastructure-${infrastructure.kind.toLowerCase().replaceAll(/[^a-z]+/g, '-')}`,
      message:
        `SCOPE: ${path} is shared infrastructure, ${infrastructure.kind}. ` +
        '.claude/rules/workflow/change-scope.md asks for the scope to be confirmed before ' +
        'proceeding. Nothing here has checked whether it was.',
    };
  }
  return null;
};

interface TextReplacement {
  /**
   * The text written in its place.
   */
  readonly after: string;
  /**
   * The text the replacement is written in place of.
   */
  readonly before: string;
}

/**
 * Defines where {@link deletedLinesOf} reads the text a Write overwrites.
 */
export interface DeletedLinesOptions {
  /**
   * The absolute path the tool writes to.
   */
  readonly file: string;
}

/**
 * Counts the lines one Edit, MultiEdit or Write would remove beyond the lines it adds, before it
 * lands.
 *
 * @param {EditInput} input The tool input the harness hands the hook.
 * @param {DeletedLinesOptions} options The file a Write replaces.
 *
 * @returns {number}
 *   The lines removed beyond the lines added, with an empty text counting as no lines, taken per
 *   edit and summed across a MultiEdit's edits, and counting one occurrence of an Edit that
 *   replaces every occurrence.
 */
export const deletedLinesOf = (input: EditInput, { file }: DeletedLinesOptions): number => {
  const lineCountOf = (text: string): number => (text === '' ? 0 : text.split('\n').length);

  const netRemovedLineCount = ({ after, before }: TextReplacement): number =>
    Math.max(0, lineCountOf(before) - lineCountOf(after));

  if (input.content !== undefined) {
    return netRemovedLineCount({
      after: input.content,
      before: existsSync(file) ? readFileSync(file, 'utf8') : '',
    });
  }
  const replacements: TextReplacement[] =
    input.edits?.map(edit => ({ after: edit.new_string, before: edit.old_string })) ??
    (input.old_string !== undefined && input.new_string !== undefined
      ? [{ after: input.new_string, before: input.old_string }]
      : []);
  return replacements.reduce((total, replacement) => total + netRemovedLineCount(replacement), 0);
};

/**
 * Defines the file an edit writes and the checkout it sits in.
 */
export interface DeletionRowOptions extends DeletedLinesOptions {
  /**
   * The checkout root the notice names the file relative to.
   */
  readonly root: string;
}

/**
 * Resolves the deletion row an edit crosses, or null where it removes no more than
 * {@link DeletedLineThreshold} lines beyond the lines it adds.
 */
export const deletionRowFor = (
  input: EditInput,
  { file, root }: DeletionRowOptions,
): null | ScopeRow => {
  const deleted = deletedLinesOf(input, { file });
  if (deleted <= DeletedLineThreshold) {
    return null;
  }
  const path = relative(root, file);
  return {
    key: `deletion-${path}`,
    message:
      `SCOPE: this edit to ${path} removes ${deleted} more lines than it adds, past the ` +
      `${DeletedLineThreshold} at which .rule-library/workflow/change-scope.md asks for the ` +
      'deletion to be confirmed as intended. Nothing here has checked whether it was.',
  };
};

const isGateMode = (value: unknown): value is ChangeScopeMode =>
  ChangeScopeModes.includes(value as ChangeScopeMode);

const outcomeFor = (mode: ChangeScopeMode, message: string): HookOutcome =>
  mode === ChangeScopeMode.Deny ? denial(message) : advice(message);

interface PreEditOptions {
  readonly launchRoot: string;
  readonly mode: ChangeScopeMode;
  readonly session: string;
}

const preEdit = (
  payload: HookPayload,
  { launchRoot, mode, session }: PreEditOptions,
): HookOutcome => {
  if (payload.tool_input?.file_path === undefined || payload.tool_input.file_path === '') {
    return null;
  }
  const file = resolve(launchRoot, payload.tool_input.file_path);
  const root = checkoutRootOf(file);
  if (root === null || !Checkout.at(launchRoot).isSameRepositoryAs(root)) {
    return null;
  }
  if (isMachineWrittenPath(relative(root, file))) {
    return null;
  }
  const messages = [
    pathRowFor(relative(root, file), sharedWorkspaces(Repository.at(root))),
    deletionRowFor(payload.tool_input, { file, root }),
  ].flatMap(row =>
    row !== null &&
    claimOnce(row.key, {
      sessionId: session,
      stateDir: changeScopeStateDir(),
    })
      ? [row.message]
      : [],
  );
  return messages.length > 0 ? outcomeFor(mode, messages.join('\n\n')) : null;
};

/**
 * Warns the session when an edit crosses a path row of change-scope.md, or removes more lines
 * beyond those it adds than its deletion row allows, once per session for each shared library,
 * each kind of shared infrastructure and each file.
 *
 * A hook cannot tell whether the developer already approved the scope, and on this repository it
 * usually was, so the default reports and never holds. The file-count row is not checked: it asks
 * for a plan before the work starts, and a change's breadth is known only once the work exists.
 *
 * @param {unknown} payload The tool call, as the harness sent it.
 * @param {HookContext} context
 *   The run's context, carrying the trigger, the launch checkout and the session's file name
 *   segment.
 *
 * @returns {HookOutcome} The notice for the rows the edit crosses, or null for none.
 */
export const hook: Hook = (payload, context) => {
  const mode = isGateMode(context.mode) ? context.mode : ChangeScopeMode.Warn;
  if (context.args[0] !== 'pre-edit' || mode === ChangeScopeMode.Off) {
    return null;
  }
  const parsed = PayloadSchema.safeParse(payload);
  return parsed.success
    ? preEdit(parsed.data, {
        launchRoot: context.checkoutRoot,
        mode,
        session: context.session,
      })
    : null;
};
