// <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
import type { AskedQuestion, AutopilotVerdict } from './types.mts';
import type { AutopilotRefusal as Refusal } from '../../config/autopilot.mts';

import {
  AutopilotRefusal,
  ForeignBranchPattern,
  NamedPullRequestPattern,
  RecommendedMarker,
  RefusedAnswerPatterns,
} from '../../config/autopilot.mts';
import { Lazy } from '../base/lazy.mts';
import { Model } from '../base/model.mts';

import { AskedQuestionsInputSchema } from './schemas.mts';

const AnswerJoiner = ', ';

/**
 * Reads the questions of one `AskUserQuestion` call and decides, for each, the answer autopilot
 * gives or the reason it gives none.
 */
export class AskedQuestions extends Model<readonly AskedQuestion[]> {
  readonly #takeovers: ReadonlySet<number>;
  readonly #verdicts = new Lazy(() => this.raw.map(question => this.verdictOf(question)));

  private constructor(questions: readonly AskedQuestion[], takeovers: readonly number[]) {
    super(questions);
    this.#takeovers = new Set(takeovers);
  }

  /**
   * The answer of each question keyed by its text, as the dialog returns a person's answers.
   */
  public get answers(): Readonly<Record<string, string>> {
    return Object.fromEntries(
      this.verdicts.flatMap(({ question, recommended }) =>
        recommended === null ? [] : [[question, recommended]],
      ),
    );
  }

  /**
   * Whether autopilot answers the call, which it does only where it refuses none of its questions.
   */
  public get isAnswered(): boolean {
    return this.verdicts.every(verdict => verdict.refusal === null);
  }

  /**
   * The words a denial of the call gives the session: each question with the answer autopilot
   * takes or the reason it takes none, and what the session does next.
   */
  public get refusal(): string {
    return [
      'AUTOPILOT: this call is not answered, because autopilot never answers a question with no ' +
        'recommended option, or one whose recommended answer deletes data, merges, or writes to ' +
        'a branch of another author that no takeover names.',
      ...this.verdicts.map(({ pullRequests, question, recommended, refusal }) => {
        const named = pullRequests.map(number => `#${String(number)}`).join(', ');
        return refusal === null
          ? `- Taken: "${question}" is answered "${recommended ?? ''}". Act on it as chosen by ` +
              'autopilot, and do not ask it again.'
          : `- Not answered: "${question}" (${refusal})` +
              (named === '' ? '.' : `. It names ${named}.`);
      }),
      'For each question not answered: park the pull request it decides (drop its queued units ' +
        'and record one status line whose event starts with "parked:" and carries the question), ' +
        'start nothing the question would decide, carry on with every other pull request, never ' +
        'put the question again in other words, and list it with its recommended answer in the ' +
        'final reply.',
    ].join('\n');
  }

  public get verdicts(): readonly AutopilotVerdict[] {
    return this.#verdicts.value;
  }

  private static pullRequestsIn(text: string): readonly number[] {
    return [...new Set([...text.matchAll(NamedPullRequestPattern)].map(match => Number(match[1])))];
  }

  private refusalOf(question: string, recommended: AskedQuestion['options']): null | Refusal {
    if (recommended.length === 0) {
      return AutopilotRefusal.NoRecommendation;
    }
    const answer = recommended
      .map(option => `${option.label}. ${option.description ?? ''}`)
      .join(' ')
      .replaceAll(RecommendedMarker, '');
    const refused = RefusedAnswerPatterns.find(({ pattern }) => pattern.test(answer))?.refusal;
    if (refused !== undefined) {
      return refused;
    }
    const named = AskedQuestions.pullRequestsIn(`${question} ${answer}`);
    return ForeignBranchPattern.test(`${question} ${answer}`) &&
      !(named.length > 0 && named.every(number => this.#takeovers.has(number)))
      ? AutopilotRefusal.ForeignBranch
      : null;
  }

  private verdictOf({ multiSelect, options, question }: AskedQuestion): AutopilotVerdict {
    const marked = options.filter(option => option.label.includes(RecommendedMarker));
    const recommended = multiSelect === true ? marked : marked.slice(0, 1);
    return {
      pullRequests: AskedQuestions.pullRequestsIn(question),
      question,
      recommended:
        recommended.length === 0
          ? null
          : recommended.map(option => option.label).join(AnswerJoiner),
      refusal: this.refusalOf(question, recommended),
    };
  }

  /**
   * Reads the questions of a call's input.
   *
   * @returns {AskedQuestions | null} The questions, or null where the input is not that of an
   *   `AskUserQuestion` call.
   */
  public static read(input: unknown, takeovers: readonly number[]): AskedQuestions | null {
    const parsed = AskedQuestionsInputSchema.safeParse(input);
    return parsed.success ? new AskedQuestions(parsed.data.questions, takeovers) : null;
  }
}
