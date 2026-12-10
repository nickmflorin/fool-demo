/**
 * Defines the findings the image check reports on `main` and holds back until fixed, by key.
 */
export const PendingImageFindings: ReadonlySet<string> = new Set([
  'deploy/api/cloudbuild.trigger.yaml: packages/api-contract',
  'deploy/api/cloudbuild.trigger.yaml: packages/capture/contract',
  'deploy/bridge/cloudbuild.trigger.yaml: packages/capture/contract',
]);
