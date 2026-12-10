/**
 * Defines the Conventional Commit types a commit header may open with.
 */
export const CommitType = Object.freeze({
  Build: 'build',
  Chore: 'chore',
  Ci: 'ci',
  Docs: 'docs',
  Feat: 'feat',
  Fix: 'fix',
  Perf: 'perf',
  Refactor: 'refactor',
  Revert: 'revert',
  Style: 'style',
  Test: 'test',
} as const);

export type CommitType = (typeof CommitType)[keyof typeof CommitType];

export const CommitTypes = Object.values(CommitType);

export const AiCodingTool = Object.freeze({
  Aider: 'aider',
  AmazonQDeveloper: 'amazon-q-developer',
  ClaudeCode: 'claude-code',
  Cursor: 'cursor',
  Devin: 'devin',
  GeminiCodeAssist: 'gemini-code-assist',
  GitHubCopilot: 'github-copilot',
  Jules: 'jules',
  OpenAiCodex: 'openai-codex',
} as const);

export type AiCodingTool = (typeof AiCodingTool)[keyof typeof AiCodingTool];

/**
 * Defines the AI coding tools a co-author trailer may not name, each identified by the email
 * address it writes into the trailer.
 *
 * A tool is matched by the exact address it writes, never by its name or its company's domain. A
 * person may share a tool's name, a contributor's own address can carry one as a plus tag, and the
 * company's staff commit from the same domain, so only the address a tool writes for itself
 * identifies the tool. Two review bots are listed beside the editors because GitHub writes their
 * trailer when a person accepts one of their suggestions, which credits the bot all the same.
 */
export const AiCodingTools = {
  [AiCodingTool.Aider]: { email: /^aider@aider\.chat$/i, label: 'Aider' },
  [AiCodingTool.AmazonQDeveloper]: {
    email: /^\d+\+amazon-q-developer\[bot\]@users\.noreply\.github\.com$/i,
    label: 'Amazon Q Developer',
  },
  [AiCodingTool.ClaudeCode]: {
    email: /^(?:noreply@anthropic\.com|claude@anthropic\.local)$/i,
    label: 'Claude Code',
  },
  [AiCodingTool.Cursor]: { email: /^(?:cursoragent|noreply)@cursor\.com$/i, label: 'Cursor' },
  [AiCodingTool.Devin]: {
    email: /^\d+\+devin-ai-integration\[bot\]@users\.noreply\.github\.com$/i,
    label: 'Devin',
  },
  [AiCodingTool.GeminiCodeAssist]: {
    email: /^\d+\+gemini-code-assist\[bot\]@users\.noreply\.github\.com$/i,
    label: 'Gemini Code Assist',
  },
  [AiCodingTool.GitHubCopilot]: {
    email: /^(?:\d+\+copilot@users\.noreply\.github\.com|copilot@github\.com)$/i,
    label: 'GitHub Copilot',
  },
  [AiCodingTool.Jules]: {
    email: /^\d+\+google-labs-jules\[bot\]@users\.noreply\.github\.com$/i,
    label: 'Jules',
  },
  [AiCodingTool.OpenAiCodex]: { email: /^noreply@openai\.com$/i, label: 'OpenAI Codex' },
} as const satisfies Record<AiCodingTool, { readonly email: RegExp; readonly label: string }>;
