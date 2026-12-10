import { GrandfatherRuleSeverity } from '../../constants.mjs';

/**
 * Applies the workspace-level migration severity to a composed configuration by rewriting each
 * named rule to {@link GrandfatherRuleSeverity} exactly where the configuration already enables it.
 *
 * This is a transform rather than an appended config entry, and the difference is load-bearing: an
 * appended severity-only entry re-enables the rule everywhere it matches, silently overriding any
 * earlier scoped 'off' (a config-file exemption, a test-only relaxation) because flat config
 * resolves last-wins per file. Rewriting in place demotes only the enabled occurrences, so scoped
 * disables stay disabled and no entry ever references a rule outside the files its plugin is
 * registered for.
 *
 * The rule list is a workspace's measured migration surface, as the severity policy in
 * docs/wiki/practices/monorepo/guardrails/eslint.md sets out. No entry records a count, because a
 * number in a comment is wrong the first time anyone fixes or adds a violation and nothing reports
 * that it has drifted, so the linter is what says how large an entry is.
 *
 * @param {import('eslint').Linter.Config[]} config The composed configuration to transform.
 * @param {string[]} ruleIds The rules the workspace measurably violates post-autofix.
 *
 * @returns {import('eslint').Linter.Config[]} The configuration with the listed rules demoted.
 */
export const withGrandfatheredRules = (config, ruleIds) => {
  const ids = new Set(ruleIds);
  return config.map(entry => {
    if (!entry || typeof entry !== 'object' || !entry.rules) {
      return entry;
    }
    let changed = false;
    const rules = { ...entry.rules };
    for (const id of ids) {
      if (!(id in rules)) {
        continue;
      }
      const value = rules[id];
      const severity = Array.isArray(value) ? value[0] : value;
      if (severity === 'off' || severity === 0) {
        continue;
      }
      rules[id] = Array.isArray(value)
        ? [GrandfatherRuleSeverity, ...value.slice(1)]
        : GrandfatherRuleSeverity;
      changed = true;
    }
    return changed ? { ...entry, rules } : entry;
  });
};
