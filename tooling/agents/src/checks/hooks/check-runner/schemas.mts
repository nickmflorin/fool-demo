import { z } from 'zod';

export const PayloadSchema = z
  .object({
    cwd: z.string().optional(),
    session_id: z.string().optional(),
    stop_hook_active: z.boolean().optional(),
    tool_input: z.object({ file_path: z.string().optional() }).passthrough().optional(),
  })
  .passthrough();
