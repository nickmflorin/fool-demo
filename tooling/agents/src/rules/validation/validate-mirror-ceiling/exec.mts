#!/usr/bin/env node
import { runValidator } from '@tooling/lib/validator';
import { CopilotMirrorCeilingBytes } from '@tooling/monorepo/config/rules';
import { CopilotMirrorReach, Repository } from '@tooling/monorepo/model';

const repository = Repository.current();
const findings = CopilotMirrorReach.of({
  paths: repository.trackedPaths,
  rules: repository.committedRules,
}).exceeding(CopilotMirrorCeilingBytes);

process.exitCode = runValidator({
  errors: findings.map(finding => finding.describe(CopilotMirrorCeilingBytes)),
  success: "every changed path's matched mirrors fit the Copilot review ceiling",
  summary: count =>
    `${count} path(s) load more Copilot mirror bytes than a review can take. Split or trim the ` +
    'rule that added the mirror, or narrow its `paths`, and run `yarn rules:build`.',
});
