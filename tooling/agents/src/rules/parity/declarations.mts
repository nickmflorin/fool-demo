import { Paths } from '@tooling/monorepo/config/paths';
import {
  BuiltInAgentTypes,
  DeclaredKind,
  MainContextName,
  ProseAudience,
  ReviewFocusStem,
  RuleFrontMatterKey,
  RuleOperations,
  RuleReviewers,
  RuleScopes,
  RuleTriggerKind,
  UniversalGlob,
} from '@tooling/monorepo/config/rules';
import type { DeclaredList } from '@tooling/monorepo/model';
import { isGatedStem } from '@tooling/monorepo/model';

import type { ParityContext } from './context.mts';
import type { Enforcers } from './enforcers.mts';

import {
  appliesWhenDefects,
  contentDefects,
  pathTokenDefects,
  reviewJudgmentDefects,
} from './defects.mts';

const PluginSeparator = ':';

interface ListDeclaration {
  readonly allowed: readonly string[];
  readonly declared: DeclaredList;
  readonly key: string;
  readonly path: string;
}

const listDefects = ({ allowed, declared, key, path }: ListDeclaration): string[] => {
  switch (declared.kind) {
    case DeclaredKind.Absent:
      return [
        `${path}: declares no "${key}" — every rule names its ${key}, as [] or as a block list ` +
          `drawn from ${allowed.join(', ')}`,
      ];
    case DeclaredKind.List:
      return [
        ...declared.values
          .filter(value => !allowed.includes(value))
          .map(
            value =>
              `${path}: names "${value}" under "${key}", which is not one — the values are ` +
              `${allowed.join(', ')}`,
          ),
        ...(new Set(declared.values).size === declared.values.length
          ? []
          : [`${path}: names a value twice under "${key}"`]),
      ];
    case DeclaredKind.Unreadable:
      return [
        `${path}: declares "${key}" but no value could be read from it — the reader understands ` +
          `[] or a list of strings drawn from ${allowed.join(', ')}`,
      ];
  }
};

/**
 * Reports every library rule that declares no frontmatter, no description, or a `paths` the reader
 * cannot take a glob out of, every token and fence declaration the rule cannot hold, and every
 * defect in its `content` key.
 *
 * Each check reads the library file alone, so it runs over every library rule rather than inside
 * the pair comparison, which skips a stem with no mirror.
 *
 * @param {ParityContext} context The corpus under check.
 *
 * @returns {string[]} One error per defect.
 */
export const libraryFrontMatterErrors = (context: ParityContext): string[] => {
  const errors: string[] = [];

  /* Each check here reads the library file alone, so it runs over every rule rather than inside the
     pair loop below, which skips a stem with no mirror, as a rule fenced whole for one agent
     has. */
  for (const stem of context.found.rules) {
    const rule = context.ruleFor(stem);
    if (rule.hasFrontMatter) {
      /* Present but unreadable is not the always-on tier. Admitting it there would answer a typo by
         demanding the Copilot twin widen to every file, which is the divergence the pair loop below
         reports. */
      errors.push(
        ...rule.frontMatter.pathTokens.unreadablePathKeys.map(
          key =>
            `${rule.path}: declares "${rule.keyNameOf(key)}" but no glob could be read from it ` +
            '— the reader ' +
            `needs a list of strings, so a scalar, a mapping or a list holding a non-string ` +
            `reads as no globs at all`,
        ),
        ...pathTokenDefects(rule),
        ...contentDefects(rule),
      );
    } else {
      errors.push(`${rule.path}: has no YAML frontmatter, so it never attaches`);
    }
    if (rule.attachment.onFence && rule.folderlessGlobs.length === 0) {
      errors.push(
        `${rule.path}: names "fence" but no glob in its "paths" names a file type outside a ` +
          "folder, so no code block's language can select it; a block has no path, so only a " +
          'glob such as **/*.tsx can match one',
      );
    }
    if (!rule.hasDescription) {
      errors.push(`${rule.path}: has no description`);
    }
  }
  errors.push(...audienceErrors(context));
  return errors;
};

/**
 * Reports every library rule whose `operations` and `review` lists are missing, unreadable,
 * repeated or draw on values no one declares, and every combination of them that contradicts the
 * rule's place in the library or leaves a named operation with no effect.
 *
 * @param {ParityContext} context The corpus under check.
 * @param {ReadonlySet<string>} hookDelivered
 *   The library paths a hook hands to the agent, which may load on no operation and sit in no
 *   review.
 *
 * @returns {string[]} One error per defect.
 */
export const operationErrors = (
  { found, ruleFor }: ParityContext,
  hookDelivered: ReadonlySet<string>,
): string[] => {
  const errors: string[] = [];

  /* Neither `operations` nor `review` has a default: an absent key is a defect rather than a value.
     Either list may be empty but not both, since a rule that loads on nothing and that no review
     applies is read by nothing, unless a hook hands it to the agent at a command, such as a commit,
     that no file marks. A file under the lens directory loads on no operation and is reached
     through its reviewers alone. */
  for (const stem of found.rules) {
    const rule = ruleFor(stem);
    if (!rule.hasFrontMatter) {
      continue;
    }
    errors.push(
      ...listDefects({
        allowed: RuleOperations,
        declared: rule.frontMatter.declaredOperations,
        key: rule.keyNameOf(RuleFrontMatterKey.Operations),
        path: rule.path,
      }),
      ...listDefects({
        allowed: RuleReviewers,
        declared: rule.frontMatter.declaredReview,
        key: rule.keyNameOf(RuleFrontMatterKey.Review),
        path: rule.path,
      }),
    );
    if (
      rule.frontMatter.declaredOperations.kind === DeclaredKind.List &&
      rule.frontMatter.declaredReview.kind === DeclaredKind.List &&
      rule.loadsOnNoOperation &&
      !rule.isReviewed &&
      !hookDelivered.has(rule.path)
    ) {
      errors.push(
        `${rule.path}: loads on no operation and no review applies it, so nothing ever reads it ` +
          `— name the operations it loads on, or the reviews that apply it, or have a hook hand ` +
          `it over by adding it to ReminderRuleIds in tooling/monorepo/src/config/rules.mts`,
      );
    }
    if (rule.isReviewLens && !rule.loadsOnNoOperation) {
      errors.push(
        `${rule.path}: sits under ${ReviewFocusStem}/, which is what makes it a lens, so it ` +
          `loads on no operation — empty "${rule.keyNameOf(RuleFrontMatterKey.Operations)}", ` +
          'or move it out of the lens ' +
          'directory',
      );
    }
    if (rule.attachment.namesCreateBesideWrite) {
      errors.push(
        `${rule.path}: names "create" beside "write", but "create" is the narrower of the two — ` +
          `a rule naming "write" already attaches when a matching file is created, so name ` +
          `"create" alone where the rule has nothing to say about a later edit`,
      );
    }
    if (rule.isUnselectableLens) {
      errors.push(
        `${rule.path}: is a review lens with no "paths", so nothing selects it — a lens that ` +
          `applies to every review declares '${UniversalGlob}' and says so`,
      );
    }
  }
  return errors;
};

/**
 * Reports every library rule whose `audience` is empty, unreadable, repeated or names a context
 * nothing runs in, and every rule declaring one beside `read`, and none where a rule declares no
 * audience, which is what most do, unless the rule is scoped to `jsdoc` or `comment`.
 *
 * A rule naming `read` is attached by the harness through its index link, which no audience can
 * restrict, so the combination is refused rather than silently ignored.
 *
 * @param {ParityContext} context The corpus under check.
 *
 * @returns {string[]} One error per defect.
 */
export const audienceErrors = ({ found, repository, ruleFor }: ParityContext): string[] => {
  const allowed = [MainContextName, ...repository.subagentTypes];
  return [...found.rules].flatMap(stem => {
    const rule = ruleFor(stem);
    const declared = rule.frontMatter.declaredAudience;
    const key = rule.keyNameOf(RuleFrontMatterKey.Audience);
    if (declared.kind === DeclaredKind.Absent) {
      return rule.isProseScoped
        ? [
            `${rule.path}: is scoped to jsdoc or comment and declares no "${key}", so the ` +
              `write gate would hold it on every code-writing agent; declare the prose audience ` +
              `(${ProseAudience.join(', ')})`,
          ]
        : [];
    }
    return [
      ...(declared.kind === DeclaredKind.List && declared.values.length === 0
        ? [
            `${rule.path}: declares an empty "${key}", which loads the rule in no context — ` +
              `omit the key to load it in every context`,
          ]
        : []),
      ...(rule.isProseScoped && declared.kind === DeclaredKind.List && declared.values.length > 0
        ? ProseAudience.filter(member => !declared.values.includes(member)).map(
            member =>
              `${rule.path}: is scoped to jsdoc or comment and its "${key}" omits "${member}", ` +
              `so the write gate would not hold that agent on it; declare the whole prose ` +
              `audience (${ProseAudience.join(', ')})`,
          )
        : []),
      ...listDefects({ allowed, declared, key, path: rule.path }),
      ...(rule.loadsOnRead
        ? [
            `${rule.path}: declares "${key}" beside "read", but the harness attaches a ` +
              `read-attached rule through its index link, which no audience restricts — drop ` +
              `"read" or drop "${key}"`,
          ]
        : []),
    ];
  });
};

/**
 * Reports every library rule whose `select.triggers` names a skill or an agent that no session can
 * run.
 *
 * A local skill's folder carries a `.local` suffix while the Skill tool is called with the bare
 * name, so a bare name matches either folder. A name with a colon belongs to a plugin outside the
 * repository, so it is not looked up.
 */
export const triggerErrors = ({ found, repository, ruleFor }: ParityContext): string[] => {
  const subagentTypes = new Set(repository.subagentTypes);
  return [...found.rules].flatMap(stem => {
    const rule = ruleFor(stem);
    const key = rule.keyNameOf(RuleFrontMatterKey.Triggers);
    return [
      ...rule.frontMatter.triggers.flatMap(({ [RuleTriggerKind.Skill]: skill }) =>
        skill !== undefined &&
        !skill.includes(PluginSeparator) &&
        repository.skill(skill) === null &&
        repository.skill(`${skill}.local`) === null
          ? [
              `${rule.path}: names the skill "${skill}" under ` +
                `"${key}", but no folder under ${Paths.skills.path} holding a SKILL.md carries ` +
                'that name, with or without the .local suffix, so the rule would load at a skill ' +
                'that never runs',
            ]
          : [],
      ),
      ...rule.frontMatter.triggers.flatMap(({ [RuleTriggerKind.Agent]: agent }) =>
        agent !== undefined && !agent.includes(PluginSeparator) && !subagentTypes.has(agent)
          ? [
              `${rule.path}: names the agent "${agent}" under ` +
                `"${key}", which is neither a built-in agent type ` +
                `(${BuiltInAgentTypes.join(', ')}) nor a definition under ${Paths.agents.path}, ` +
                'so the rule would load at an agent that is never dispatched',
            ]
          : [],
      ),
    ];
  });
};

/**
 * Reports every library rule whose `scope` names a value the vocabulary does not hold, repeats a
 * value, or cannot be read, and none where a rule declares no scope, which is what most do.
 *
 * @param {ParityContext} context The corpus under check.
 *
 * @returns {string[]} One error per defect.
 */
export const scopeErrors = ({ found, ruleFor }: ParityContext): string[] =>
  [...found.rules].flatMap(stem => {
    const rule = ruleFor(stem);
    switch (rule.frontMatter.declaredScope.kind) {
      case DeclaredKind.Absent:
        return [];
      case DeclaredKind.List:
      case DeclaredKind.Unreadable:
        return listDefects({
          allowed: RuleScopes,
          declared: rule.frontMatter.declaredScope,
          key: rule.keyNameOf(RuleFrontMatterKey.Scope),
          path: rule.path,
        });
    }
  });

/**
 * Reports every way a library rule's `review` list contradicts the judgment its frontmatter records
 * beside it, and every defect in the {@link RuleHeader} derived from that frontmatter.
 *
 * @param {ParityContext} context The corpus under check.
 * @param {Enforcers} [enforcers] The checkers every `enforced-by` entry is verified against.
 *
 * @returns {string[]} One error per defect.
 */
export const reviewJudgmentErrors = (
  { found, ruleFor }: ParityContext,
  enforcers?: Enforcers,
): string[] =>
  [...found.rules].flatMap(stem => {
    const rule = ruleFor(stem);
    return rule.hasFrontMatter
      ? [
          ...appliesWhenDefects(rule, { hasGate: isGatedStem(stem) }),
          ...reviewJudgmentDefects(rule, { enforcers }),
          ...rule.header.defects,
        ]
      : [];
  });
