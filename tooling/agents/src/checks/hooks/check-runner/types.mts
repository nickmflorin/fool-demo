import type { PayloadSchema } from './schemas.mts';
import type { z } from 'zod';

export type HookPayload = z.infer<typeof PayloadSchema>;
