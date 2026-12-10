import { z } from 'zod';

import { AgentsJsonSessionState, RecordedToolUseKind } from './constants.mts';

/**
 * Defines one entry of `claude agents --json` as the CLI prints it, holding only the fields read
 * from it.
 *
 * The Claude Code CLI can add fields, entry kinds and field values in any release, so an entry is
 * checked only for the fields read from it, and an optional field holding a value of another kind
 * reads as absent rather than dropping the session.
 */
export const AgentsJsonSessionSchema = z.object({
  cwd: z
    .string()
    .optional()
    .catch(undefined)
    .describe(
      'The directory the session works in now, which Claude Code moves with the session when it ' +
        'enters or leaves a worktree. A value that is no string reads as absent, so it never ' +
        'drops the session.',
    ),
  id: z
    .string()
    .optional()
    .catch(undefined)
    .describe(
      'The short id of a background session, which `claude stop` and `claude rm` take in place ' +
        'of its name. The agents list gives one to a background session alone.',
    ),
  name: z.string(),
  pid: z.number().optional(),
  sessionId: z.string(),
  state: z.nativeEnum(AgentsJsonSessionState).optional().catch(undefined),
  status: z.string().optional().catch(undefined),
  waitingFor: z.string().optional().catch(undefined),
});

/**
 * Defines a session id as the claim releases accept it, the id that names the session's file.
 */
export const ClaimReleaseSessionIdSchema = z.string().regex(/^[\w-]+$/);

/**
 * Defines a session's claim releases as its file stores them, the time of each release keyed by the
 * branch released.
 */
export const StoredClaimReleasesSchema = z.record(
  z.string().min(1),
  z.string().datetime({ precision: 3 }),
);

const RecordedToolUseBaseSchema = z.object({
  latestTimestamp: z.string().nullable(),
  workingDirectory: z.string().nullable(),
});

/**
 * Defines one session record as the session record cache stores it.
 */
export const SessionRecordSchema = z
  .object({
    agentName: z.string().nullable(),
    currentDirectory: z
      .string()
      .nullable()
      .describe(
        'The directory the session last worked in, or null where none is known or the ' +
          "transcript is a subagent's. A finished subagent's transcript keeps the directory it " +
          'last worked in, and so goes on naming a worktree its parent session may since have ' +
          'left.',
      ),
    modifiedAt: z.string(),
    sessionId: z.string(),
    toolUses: z
      .array(
        z.discriminatedUnion('kind', [
          RecordedToolUseBaseSchema.extend({
            command: z.string(),
            kind: z.literal(RecordedToolUseKind.Command),
          }),
          RecordedToolUseBaseSchema.extend({
            kind: z.literal(RecordedToolUseKind.Write),
            path: z.string(),
          }),
        ]),
      )
      .readonly(),
  })
  .readonly();

/**
 * Defines one entry of the session record cache as its file stores it.
 */
export const StoredSessionRecordSchema = z.object({
  mtimeMs: z.number(),
  path: z.string(),
  record: SessionRecordSchema,
  size: z.number(),
});
