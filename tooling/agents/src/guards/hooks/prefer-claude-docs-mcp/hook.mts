import type { Hook } from '@tooling/lib/claude-hooks';
import { advice, denial, field } from '@tooling/lib/claude-hooks';

/**
 * Defines where the Claude Code documentation is served.
 *
 * The `docs.claude.com` and `docs.anthropic.com` paths redirect to `code.claude.com`, so a fetch of
 * either reaches the same page.
 */
const DocsLocations: readonly { readonly host: string; readonly pathPrefix: string }[] = [
  { host: 'code.claude.com', pathPrefix: '/docs' },
  { host: 'docs.claude.com', pathPrefix: '/en/docs/claude-code' },
  { host: 'docs.anthropic.com', pathPrefix: '/en/docs/claude-code' },
];

const isClaudeCodeDocsUrl = (value: string): boolean => {
  if (!URL.canParse(value)) {
    return false;
  }
  const url = new URL(value);
  return DocsLocations.some(
    location =>
      url.hostname === location.host &&
      (url.pathname === location.pathPrefix || url.pathname.startsWith(`${location.pathPrefix}/`)),
  );
};

/**
 * Returns the reason a call is refused, or null where it is not a WebFetch of the Claude Code
 * documentation.
 *
 * @param {unknown} payload The hook's payload, carrying the tool's name and its input.
 *
 * @returns {string | null} The reason, naming the agent and the server that answer instead.
 */
export const reasonFor = (payload: unknown): null | string => {
  const url = field(field(payload, 'tool_input'), 'url');
  if (
    field(payload, 'tool_name') !== 'WebFetch' ||
    typeof url !== 'string' ||
    !isClaudeCodeDocsUrl(url)
  ) {
    return null;
  }
  return (
    `prefer-claude-docs-mcp: ${url} is a page of the Claude Code documentation, and a WebFetch ` +
    'returns a summary of it where the claude-code-docs MCP server returns its text. Launch the ' +
    'claude-code-guide agent with the question, or search the server yourself through ' +
    'mcp__claude-code-docs__search_claude_code_docs and read the page through ' +
    'mcp__claude-code-docs__query_docs_filesystem_claude_code_docs.'
  );
};

/**
 * Answers a WebFetch of a Claude Code documentation page by the registry mode:
 *
 * 1. **`off`**: the call passes with nothing attached
 * 2. **`deny`**: the call is refused
 * 3. **Any other mode**: the call passes with the reason attached.
 */
export const hook: Hook = (payload, context) => {
  if (context.mode === 'off') {
    return null;
  }
  const reason = reasonFor(payload);
  if (reason === null) {
    return null;
  }
  return context.mode === 'deny' ? denial(reason) : advice(reason);
};
