import type {
  CopilotMirrorReachSources,
  IMirrorReachFinding,
  MirrorGroup,
  MirrorGroupReach,
} from './types.mts';

import { RuleReviewer, UniversalGlob } from '../../config/rules.mts';
import { Lazy } from '../base/index.mts';

import { isCommittedRule } from './library-rule/index.mts';
import { MirrorReachFinding } from './mirror-reach-finding.mts';

/**
 * Totals, for each tracked path, the generated Copilot mirror bytes of every committed rule whose
 * mirror applies to it, and reports the largest total and every one over a ceiling.
 *
 * A rule Copilot does not review, a local rule and an agent-only rule are not counted. Paths that
 * match the same mirrors are reported as one finding.
 */
export class CopilotMirrorReach {
  readonly #sources: CopilotMirrorReachSources;
  readonly #findings = new Lazy((): readonly IMirrorReachFinding[] => {
    const groups = [
      ...this.#sources.rules
        .filter(
          rule =>
            isCommittedRule(rule) && rule.isReviewedBy(RuleReviewer.Copilot) && !rule.isAgentOnly,
        )
        .reduce((byApplyTo, rule) => {
          const group = byApplyTo.get(rule.frontMatter.mirrorApplyTo);
          return byApplyTo.set(rule.frontMatter.mirrorApplyTo, {
            applyTo: rule.frontMatter.mirrorApplyTo,
            bytes: (group?.bytes ?? 0) + rule.mirrorFile.bytes,
            representative: group?.representative ?? rule,
            stems: [...(group?.stems ?? []), rule.stem],
          });
        }, new Map<string, MirrorGroup>())
        .values(),
    ];
    const reaches = this.#sources.paths.toSorted().reduce((byMatches, path) => {
      const matched = groups.filter(
        ({ applyTo, representative }) =>
          applyTo === UniversalGlob || representative.attachesTo(path),
      );
      const key = matched.map(({ applyTo }) => applyTo).join('\n');
      const reach = byMatches.get(key);
      return matched.length === 0
        ? byMatches
        : byMatches.set(key, {
            matched,
            path: reach?.path ?? path,
            pathCount: (reach?.pathCount ?? 0) + 1,
          });
    }, new Map<string, MirrorGroupReach>());
    return [...reaches.values()]
      .map(({ matched, path, pathCount }) =>
        MirrorReachFinding.of({
          bytes: matched.reduce((total, group) => total + group.bytes, 0),
          path,
          pathCount,
          stems: matched.flatMap(group => group.stems).toSorted(),
        }),
      )
      .toSorted((left, right) => right.bytes - left.bytes || left.path.localeCompare(right.path));
  });

  private constructor(sources: CopilotMirrorReachSources) {
    this.#sources = sources;
  }

  /**
   * The finding for the set of paths whose matched mirrors total the most bytes, or null where no
   * path matches a mirror.
   */
  public get largest(): IMirrorReachFinding | null {
    return this.#findings.value.at(0) ?? null;
  }

  public static of(sources: CopilotMirrorReachSources): CopilotMirrorReach {
    return new CopilotMirrorReach(sources);
  }

  /**
   * Lists the findings whose matched mirrors total more bytes than a ceiling, largest first.
   */
  public exceeding(ceilingBytes: number): readonly IMirrorReachFinding[] {
    return this.#findings.value.filter(({ bytes }) => bytes > ceilingBytes);
  }
}
