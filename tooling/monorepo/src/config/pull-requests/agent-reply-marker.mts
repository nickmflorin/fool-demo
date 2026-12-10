import { escapeRegExp } from '@tooling/lib/regexp';

/**
 * Defines the text that opens the hidden comment marking an agent's post.
 */
export const AgentReplyMarkerOpening = '<!-- pr-feedback agent-reply';

/**
 * Defines the text that closes the hidden comment marking an agent's post.
 */
export const AgentReplyMarkerClosing = ' -->';

/**
 * Defines the key that names, inside the marker, the feedback item an agent's post answers.
 */
export const AgentReplyMarkerAnswersKey = ' answers=';

/**
 * Defines the hidden comment that marks a pull request comment as an agent's post.
 */
export const AgentReplyMarkerText = `${AgentReplyMarkerOpening}${AgentReplyMarkerClosing}`;

/**
 * Defines the marker of an agent's post in either of its forms, the plain one or the one naming the
 * item the post answers.
 */
export const AgentReplyMarkerPattern = new RegExp(
  `${escapeRegExp(AgentReplyMarkerOpening)}(?:${escapeRegExp(AgentReplyMarkerAnswersKey)}(\\S+))?` +
    escapeRegExp(AgentReplyMarkerClosing),
  'gu',
);
