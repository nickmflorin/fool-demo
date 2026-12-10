// cspell:ignore remov glanc bglanc btak bhandl ging bpok bcircl bqueu examin vett
/**
 * Defines the verdict the workflow reads: whether a comment claims the review, releases it, or
 * changes nothing.
 */
export type Verdict = 'claim' | 'ignore' | 'release';

/**
 * Defines what {@link decideVerdict} returns: the verdict, and the reason a reader of the log can
 * check against the phrase that produced it.
 */
export interface VerdictResult {
  readonly reason: string;
  readonly verdict: Verdict;
}

/**
 * Defines the ASCII punctuation class POSIX `[:punct:]` names in the C locale: `!"#$%&'()*+,-./`,
 * `:;<=>?@`, `` [\]^_` ``, and `{|}~`.
 *
 * GNU grep under a UTF-8 locale also matches Unicode punctuation, while this class narrows to the
 * ASCII set the port's corpus exercises.
 */
const PunctOrSpace = '!-/:-@\\[-`{-~ ';

/**
 * Joins pattern fragments into one case-insensitive, multiline regex, mirroring `grep -qiEf`
 * reading a file of alternatives: the match succeeds where any one fragment matches any one line.
 */
const anyOf = (patterns: readonly string[]): RegExp => new RegExp(patterns.join('|'), 'im');

const CommandRelease = anyOf([String.raw`(^| )/remove-me([ ,.;:!?]|$)`]);

const CommandClaim = anyOf([String.raw`(^| )/reviewing([ ,.;:!?]|$)`]);

/**
 * Defines the phrases that give a review up.
 *
 * Withdrawal outranks a negated claim, because "can't review this" both declines and gives up, so
 * withdrawal is checked first.
 */
const Withdraw = anyOf([
  String.raw`\b(remov|unassign|reassign)(e|ed|ing)? +(me|myself)\b`,
  String.raw`\b(tak|pull)(e|ing)? +(me|myself) +off\b`,
  String.raw`\bunassign(ing)? +(this|it|myself)\b`,
  String.raw`\breassign(ing)? +(this|it)\b`,
  String.raw`\bdrop(ping|ped)? +(this|it|off|out)\b`,
  String.raw`\bhand(ing|ed)? +(this +|it +)?(off|over|back)\b`,
  String.raw`\bpass(ing)? +(this|it) +(off|on|over|back)\b`,
  String.raw`\bpassing +on +(this|it)\b`,
  String.raw`\byield(ing)? +(this +|it +)?to\b`,
  String.raw`\bstepping +(back|away|aside|out|off)\b`,
  String.raw`\bback(ing)? +off +(this|it)\b`,
  String.raw`\bsitting +(this|it) +(one +)?out\b`,
  String.raw`\b(i.?m|im) +out +(on|of) +(this|it)\b`,
  String.raw`\bno +longer +(review|look|work)(ing)?\b`,
  String.raw`\b(can.?t|cannot|won.?t|unable +to) +(review|look|get +to)\b`,
  String.raw`\bwon.?t +(be +able +to|get +to)\b`,
  String.raw`\bnot +the +right +(person|reviewer|one)\b`,
  String.raw`\bnot +my +(area|wheelhouse|expertise|call)\b`,
  String.raw`\b(someone|somebody) +else +(should|can|could|will|needs)\b`,
]);

/**
 * Defines a negated claim, which withholds the label without taking one away: the commenter is
 * declining to start, not giving up a review they had already claimed.
 *
 * Three choices shape the patterns:
 *
 * 1. The contraction stems are spelled out, because a bare `n.?t` also matches inside "want"
 * 2. The verbs end open, so a stem reaches its inflections
 * 3. The window between the two excludes a comma, so that "not sure, reviewing now" stays a claim
 *
 * The command `grep -f` tests one line at a time, so the four `[^.!?;,]{0,16}` windows below never
 * cross a line break in the shell original. A single JS regex tested against the whole body would
 * let `\n` through that class, so `\n` is added to each to keep the port's cross-line behavior
 * identical to the line-oriented original.
 */
const Negated = anyOf([
  String.raw`\bnot\b[^.!?;,\n]{0,16}\b(review|look|check|read|start|glanc|tak)`,
  String.raw`\bnever\b[^.!?;,\n]{0,16}\b(review|look|check|read)`,
  String.raw`\b(do|does|did|is|are|was|were|has|have|had)n.?t\b[^.!?;,\n]{0,16}` +
    String.raw`\b(review|look|read)`,
  String.raw`\b(ca|can|could|will|would|wo|should|ai)n.?t\b[^.!?;,\n]{0,16}\b(review|look|get)`,
  String.raw`\bno +(time|bandwidth|capacity|chance)\b`,
  String.raw`\bhaven.?t +(had +a +chance|gotten|started)\b`,
  String.raw`\bout +of +(office|town)\b`,
]);

const Claim = anyOf([
  String.raw`\breview(ing|ed)\b`,
  String.raw`\b(in|under) +review\b`,
  String.raw`\breview +in +progress\b`,
  String.raw`\b(start|starting|started) +(my +|a +|the +)?review\b`,
  String.raw`\bdoing +(a|another|one +more|the) +(review|pass|read|look)\b`,
  String.raw`\b(second|another|final|first|quick) +(pass|read|look)\b`,
  String.raw`\blook(ing|ed)\b`,
  String.raw`\b(take|taking|took|takes) +(another +)?a? *(look|peek|glance|gander)\b`,
  String.raw`\b(take|taking|took|takes) +(another +)?a? *(pass|crack|stab|run)\b`,
  String.raw`\b(have|having|had|has) +a +(look|peek|glance|gander|read)\b`,
  String.raw`\b(give|giving|gave) +(this|it|these|them) +a +(look|read|pass|glance|go|shot)\b`,
  String.raw`\bonce.?over\b`,
  String.raw`\beyes +on +(this|it|these)\b`,
  String.raw`\b(putting|got|have) +eyes +on\b`,
  String.raw`\bglanc(e|ing|ed) +(at|over|through)\b`,
  String.raw`\bpeek(ing|ed)? +at\b`,
  String.raw`\bcheck(ing|ed)? +(this +|it +|these +|them +)?(out|over|through|now)\b`,
  String.raw`\bread(ing)? +(this|it|through|over)\b`,
  String.raw`\b(go|going|went|gone) +(through|over)\b`,
  String.raw`\b(walk|walking|run|running|comb|combing|scan|scanning) +(through|over)\b`,
  String.raw`\b(i|i.?ll|i +(will|can|could|should)) +(review|look|check|read)\b`,
  String.raw`\b(i|i.?ll|i +(will|can|could|should)) +(take|grab|handle|cover|do)\b`,
  String.raw`\b(happy|glad|able|willing) +to +(review|look|check|take|help)\b`,
  String.raw`\blet +me +(review|look|check|read|take|dig|see)\b`,
  String.raw`\b(will|gonna|going +to) +(be +)?(review|look|check)(ing)?\b`,
  String.raw`\b(will|gonna|going +to) +(be +)?(read|dig|dive|start)(ing)?\b`,
  String.raw`\btak(e|ing|en) +(this|it|these|that)\b`,
  String.raw`\bgrab(bing|bed)? +(this|it|these)\b`,
  String.raw`\bclaim(ing|ed)? +(this|it)\b`,
  String.raw`\bpick(ing|ed)? +(this|it) +(up|back +up)\b`,
  String.raw`\bown(ing)? +(this|it)\b`,
  String.raw`\bhandl(e|ing) +(this|it)\b`,
  String.raw`\b(assigning|assigned) +myself\b`,
  String.raw`\b(assigning|assigned) +(this|it) +to +me\b`,
  String.raw`\bself.?assign(ing|ed)?\b`,
  String.raw`\bi.?(ve +)?got +(this|it)\b`,
  String.raw`\bdig(ging)? +(in|into)\b`,
  String.raw`\bdiv(e|ing) +(in|into)\b`,
  String.raw`\b(jump|jumping|hop|hopping) +(on|in|into)\b`,
  String.raw`\bpok(e|ing) +(at|around)\b`,
  String.raw`\b(get|getting) +(to|into) +(this|it)\b`,
  String.raw`\bcircl(e|ing) +back +(on|to)\b`,
  String.raw`\bback +on +(this|it)\b`,
  String.raw`\bwork(ing)? +(on|through) +(this|it)\b`,
  String.raw`\bqueu(e|ing|ed) +(this|it) +up\b`,
  String.raw`\b(examin|inspect|audit|assess|vet|vett)(e|ed|ing)? +(this|it|the)\b`,
  String.raw`\b(testing|qa.?ing|verifying) +(this|it)\b`,
]);

/**
 * Defines the phrases that stand alone as a whole comment and nowhere else: "on it" inside a longer
 * sentence is almost always incidental, as in "depends on it being merged first".
 */
const Terse = anyOf([
  `^ *(i.?m +)?on +it[${PunctOrSpace}]*$`,
  `^ *(i.?(ve|ll)? *)?got +(this|it)[${PunctOrSpace}]*$`,
  `^ *(this +is +)?mine[${PunctOrSpace}]*$`,
  `^ *me[${PunctOrSpace}]*$`,
  `^ *(i.?ll +)?(take|do) +(this|it)[${PunctOrSpace}]*$`,
]);

/**
 * Reports whether a comment stands alone as a single line reading as a terse claim.
 *
 * A multi-line comment ending "got it" is an acknowledgement of what came before it, not a claim,
 * so only a comment of one line counts once the trailing newline GitHub always appends is stripped.
 */
const isStandaloneClaim = (body: string): boolean => {
  const trimmed = body.endsWith('\n') ? body.slice(0, -1) : body;
  return !trimmed.includes('\n') && Terse.test(trimmed);
};

/**
 * Decides the verdict for one comment.
 *
 * @param {string} body The comment body, as GitHub delivered it.
 * @param {string} event The webhook event name, `issue_comment` for a conversation comment.
 */
export const decideVerdict = (body: string, event: string): VerdictResult => {
  const text = body.replace(/\r/g, '');
  if (CommandRelease.test(text)) {
    return { reason: '/remove-me', verdict: 'release' };
  }
  if (CommandClaim.test(text)) {
    return { reason: '/reviewing', verdict: 'claim' };
  }
  if (event !== 'issue_comment') {
    return { reason: event, verdict: 'claim' };
  }
  if (Withdraw.test(text)) {
    return { reason: 'withdrawal phrase', verdict: 'release' };
  }
  if (Negated.test(text)) {
    return { reason: 'negated claim', verdict: 'ignore' };
  }
  if (Claim.test(text) || isStandaloneClaim(text)) {
    return { reason: 'claim phrase', verdict: 'claim' };
  }
  return { reason: 'ordinary discussion', verdict: 'ignore' };
};

type Environment = Readonly<Partial<Record<string, string>>>;

/**
 * Reads `BODY` and `EVENT` from the environment, decides the verdict, and prints it.
 */
export const main = (
  env: Environment,
  print: (line: string) => void = line => process.stdout.write(`${line}\n`),
): void => {
  const { reason, verdict } = decideVerdict(env.BODY ?? '', env.EVENT ?? '');
  print(`${verdict} ${reason}`);
};
