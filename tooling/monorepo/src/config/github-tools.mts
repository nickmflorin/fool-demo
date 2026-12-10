/**
 * Defines the GitHub MCP server's tools the hooks watch, under the names the server gives them.
 */
export const GitHubTool = Object.freeze({
  AddCommentToPendingReview: 'mcp__github__add_comment_to_pending_review',
  AddIssueComment: 'mcp__github__add_issue_comment',
  AddReplyToPullRequestComment: 'mcp__github__add_reply_to_pull_request_comment',
  CreateOrUpdateFile: 'mcp__github__create_or_update_file',
  CreatePullRequest: 'mcp__github__create_pull_request',
  CreatePullRequestWithCopilot: 'mcp__github__create_pull_request_with_copilot',
  DeleteFile: 'mcp__github__delete_file',
  IssueWrite: 'mcp__github__issue_write',
  MergePullRequest: 'mcp__github__merge_pull_request',
  PullRequestReviewWrite: 'mcp__github__pull_request_review_write',
  PushFiles: 'mcp__github__push_files',
  UpdateIssueComment: 'mcp__github__update_issue_comment',
  UpdatePullRequest: 'mcp__github__update_pull_request',
  UpdatePullRequestBranch: 'mcp__github__update_pull_request_branch',
} as const);

export type GitHubTool = (typeof GitHubTool)[keyof typeof GitHubTool];

/**
 * Defines the groups a GitHub MCP tool can belong to.
 *
 * The groups overlap, so a pull request tool sits in the prose group beside its create or update
 * group.
 *
 * The `PullRequestBranchUpdate` group holds the tool that moves a pull request's head branch. Its
 * input carries only an owner, a repository and a pull request number, so it cannot sit in the
 * `BranchWrite` group, whose tools name a `branch` input.
 *
 * The `PullRequestWrite` group holds the tools that can change a pull request they name by number.
 * `update_issue_comment` names only a comment id, so it sits outside the group.
 */
export const GitHubToolGroup = Object.freeze({
  BranchWrite: 'branch-write',
  ProseWrite: 'prose-write',
  PullRequestBranchUpdate: 'pull-request-branch-update',
  PullRequestCreate: 'pull-request-create',
  PullRequestUpdate: 'pull-request-update',
  PullRequestWrite: 'pull-request-write',
} as const);

export type GitHubToolGroup = (typeof GitHubToolGroup)[keyof typeof GitHubToolGroup];

/**
 * Defines the groups each GitHub MCP tool belongs to.
 *
 * The prose group holds every tool whose input carries a body GitHub renders.
 */
export const GitHubTools = Object.freeze({
  [GitHubTool.AddCommentToPendingReview]: { groups: [GitHubToolGroup.ProseWrite] },
  [GitHubTool.AddIssueComment]: {
    groups: [GitHubToolGroup.ProseWrite, GitHubToolGroup.PullRequestWrite],
  },
  [GitHubTool.AddReplyToPullRequestComment]: {
    groups: [GitHubToolGroup.ProseWrite, GitHubToolGroup.PullRequestWrite],
  },
  [GitHubTool.CreateOrUpdateFile]: { groups: [GitHubToolGroup.BranchWrite] },
  [GitHubTool.CreatePullRequest]: {
    groups: [GitHubToolGroup.ProseWrite, GitHubToolGroup.PullRequestCreate],
  },
  [GitHubTool.CreatePullRequestWithCopilot]: {
    groups: [GitHubToolGroup.ProseWrite, GitHubToolGroup.PullRequestCreate],
  },
  [GitHubTool.DeleteFile]: { groups: [GitHubToolGroup.BranchWrite] },
  [GitHubTool.IssueWrite]: {
    groups: [GitHubToolGroup.ProseWrite, GitHubToolGroup.PullRequestWrite],
  },
  [GitHubTool.MergePullRequest]: { groups: [GitHubToolGroup.PullRequestWrite] },
  [GitHubTool.PullRequestReviewWrite]: { groups: [GitHubToolGroup.ProseWrite] },
  [GitHubTool.PushFiles]: { groups: [GitHubToolGroup.BranchWrite] },
  [GitHubTool.UpdateIssueComment]: { groups: [GitHubToolGroup.ProseWrite] },
  [GitHubTool.UpdatePullRequest]: {
    groups: [
      GitHubToolGroup.ProseWrite,
      GitHubToolGroup.PullRequestUpdate,
      GitHubToolGroup.PullRequestWrite,
    ],
  },
  [GitHubTool.UpdatePullRequestBranch]: { groups: [GitHubToolGroup.PullRequestBranchUpdate] },
} as const satisfies Record<GitHubTool, { readonly groups: readonly GitHubToolGroup[] }>);
