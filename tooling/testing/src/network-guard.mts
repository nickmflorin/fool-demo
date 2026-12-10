import { fileURLToPath } from 'node:url';

/**
 * Defines the absolute path of the setup module that bars a unit test from the network, for a
 * workspace's Vitest `setupFiles`.
 */
export const NetworkGuardSetupFile = fileURLToPath(
  new URL('./network-guard-setup.mts', import.meta.url),
);
