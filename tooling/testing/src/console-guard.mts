import { fileURLToPath } from 'node:url';

export const ConsoleGuardSetupFile = fileURLToPath(
  new URL('./console-guard-setup.mts', import.meta.url),
);
