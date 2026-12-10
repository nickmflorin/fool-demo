import { z } from 'zod';
import { stdout } from '@larder/node-lib/output/stdout';

/**
 * Defines the status line's input as Claude Code sends it, in JSON on standard input.
 */
export const StatusInputSchema = z.object({
  cwd: z.string().optional(),
  model: z.object({ display_name: z.string().optional() }).optional(),
  session_id: z.string().optional(),
  transcript_path: z.string().optional(),
  workspace: z.object({ current_dir: z.string().optional() }).optional(),
});

export type StatusInput = z.infer<typeof StatusInputSchema>;

/**
 * Reads the fields of a status line input, giving each a fallback when the input leaves it out.
 */
export class StatusInputReader {
  public get directory(): string {
    return this.input.workspace?.current_dir ?? this.input.cwd ?? '';
  }

  public get model(): string {
    return this.input.model?.display_name ?? '?';
  }

  public get sessionId(): string {
    return this.input.session_id ?? '';
  }

  public get transcriptPath(): string {
    return this.input.transcript_path ?? '';
  }

  private readonly input: StatusInput;

  constructor(input: StatusInput) {
    this.input = input;
  }

  /**
   * Parses the raw text of a status line input, returning an empty input rather than raising an
   * error where the text is not valid JSON or does not match {@link StatusInputSchema}.
   */
  public static parse(raw: string): StatusInput {
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch (error) {
      const message = 'The status line input is not valid JSON, rendering with an empty input';
      stdout.warn(message, { cause: error });
      return {};
    }
    const parsed = StatusInputSchema.safeParse(json);
    if (!parsed.success) {
      const message = 'The status line input does not match its schema, rendering empty';
      stdout.warn(message, { cause: parsed.error });
      return {};
    }
    return parsed.data;
  }
}
