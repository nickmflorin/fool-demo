# The GitHub Surface and What the Fake Covers

Every way the demo, the tooling and the skills reach GitHub, grouped by caller, with whether the
local fake GitHub serves it. Marks:

- **yes**: the fake serves it, and a spec or a proof run exercised it.
- **served**: the fake implements it, but nothing in the proof runs called it.
- **partial**: served with a stated limit.
- **no**: not served. A call fails, says so, and is logged to `$FAKE_GITHUB_ROOT/gaps.log`. It never
  reaches github.com.

## Summary

| Caller                                                | How it reaches GitHub                                                  | Covered           |
| ----------------------------------------------------- | ---------------------------------------------------------------------- | ----------------- |
| `tooling/github` `GitHubClient` and the gh runner     | `gh` from PATH (`runner.mts` spawns the literal `gh`)                  | yes               |
| `tooling/github` review gate, files, checks           | `gh api` from PATH                                                     | yes (Actions: no) |
| `tooling/agents` local-verifying, statusline, improve | `gh pr view`, `gh pr checks`, `gh issue list`                          | yes               |
| `tooling/monorepo` models (status, feedback, plans)   | `GitHubClient` GraphQL documents, `GitClient` against origin           | yes               |
| `demo/clients` `DemoGitHubClient`                     | `gh api` REST and GraphQL, in-process in fake mode                     | yes               |
| `demo/ci` `GhCiGitHub` and runner                     | `gh pr list/view`, `gh api statuses`, `git fetch origin pull/<n>/head` | yes               |
| Skills' bash lines                                    | `gh api`, `gh pr ...`, `gh run ...`                                    | yes (runs: no)    |
| Skills' and agents' `mcp__github__*` tools            | The GitHub MCP server over HTTPS                                       | turned off        |
| git remote operations (fetch, push, ls-remote)        | ssh to `git@github.com:nickmflorin/fool-demo.git`                      | yes               |
| `tooling/github` annotate script                      | `fetch('https://api.github.com/...')` (CI only)                        | no                |

## How Each Side Is Faked

- **`gh`**: `$FAKE_GITHUB_ROOT/bin/gh` is a stand-in first on PATH. It serves the subcommands and
  `gh api` paths below from the store (`store/state.json`) and the bare remote, with `gh`'s exit
  statuses, error lines and `--json`/`--jq` output. Every caller spawns a literal `gh` from PATH, so
  this covers all of them with no seam in `tooling/`. A local HTTP server would have needed TLS for
  a custom `GH_HOST` and a host override in every caller. `help`, `completion`, `config` and `alias`
  pass to the real `gh` with no token. Every other unknown command fails and is logged.
- **git**: the sandbox's origin is still `git@github.com:nickmflorin/fool-demo.git`, so
  `GitHubRemotePattern` and every origin parser read the same owner and name. `core.sshCommand` (and
  `GIT_SSH_COMMAND` in fake mode's environment) is `$FAKE_GITHUB_ROOT/bin/ssh`, which runs
  `git-upload-pack` or `git-receive-pack` on the local bare remote and refuses anything else. An
  explicit `https://github.com/nickmflorin/fool-demo.git` (the scenario's teammate pushes) maps to
  the ssh URL through `url.<ssh>.insteadOf`. LFS points at the bare remote, with lock checks off.
- **MCP**: the sandbox's `.claude/settings.local.json` sets `disabledMcpjsonServers: ["github"]`, so
  no `mcp__github__` tool loads (checked in the live session's init message), and clears
  `GITHUB_PAT`. With no `mcp__github__` tool in the session, the repository's tool-selection rule
  counts the server as unavailable and sends every GitHub action to the API. pr-merging and
  issues-implementing name that fallback themselves. Pointing the server at the fake was rejected:
  it is GitHub's hosted HTTPS server, so the fake would have to speak MCP over TLS too.
- **Telling agents**: the sandbox's `CLAUDE.local.md` says GitHub here is a fake and pushes stay
  local. Without it, the live session saw a github.com origin beside a fake `gh` and held its push.
- **Identity**: `GH_TOKEN=fake:<login>` acts as that login, then `FAKE_GITHUB_ACTOR`, else the
  presenter `nickmflorin`. The scenario's teammate acts as `fake:nicksfriend-ai`, with no token.

## 1. `gh` Subcommands

| Subcommand and flags                                                                                                                    | Used by                                                       | Covered                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------- |
| `pr view [<n>\|<branch>] --json <fields> [--jq]`                                                                                        | GitHubClient, references.mts, local-verifying, statusline, ci | yes                                                               |
| `pr list [--author] [--state] [--base] [--head] [--search] [--limit] --json`                                                            | GitHubClient, ci, pr-writer agent                             | yes                                                               |
| `pr checks <n> [--json bucket,description,link,name] [--required]`                                                                      | local-verifying, pr-watching-ci                               | yes                                                               |
| `pr checks --watch [--interval]`                                                                                                        | pr-addressing, pr-fixing-ci                                   | served (polls the store)                                          |
| `pr merge <n> --squash\|--merge\|--rebase [--match-head-commit] [--delete-branch] [--admin]`                                            | pr-merging fallback                                           | served                                                            |
| `pr merge --auto`                                                                                                                       | none found                                                    | no (says so)                                                      |
| `pr create`, `pr edit`, `pr ready [--undo]`, `pr close`, `pr reopen`, `pr comment`, `pr review`, `pr diff [--name-only]`, `pr checkout` | skills, by hand                                               | served                                                            |
| `issue view/list/create/edit/close/reopen/comment`                                                                                      | improve search, skills                                        | served                                                            |
| `repo view --json`                                                                                                                      | pr-submitting-review                                          | served                                                            |
| `auth status`, `auth token`; `auth refresh/login` (no-ops)                                                                              | pr-merging (`auth refresh -s workflow`)                       | served                                                            |
| `run list --json` (always `[]`)                                                                                                         | GitHubClient `getCiRuns`                                      | partial: the simulated CI posts commit statuses, not Actions runs |
| `run view [--log-failed]`, `run watch`                                                                                                  | pr-fixing-ci, pr-watching-ci                                  | no: fails with a message naming `gh pr checks`                    |
| `workflow list`, `label list/create`, `--version`                                                                                       | demo                                                          | served                                                            |

## 2. `gh api` REST

Pagination (`--paginate`, `--slurp`, `per_page`/`page` with a `Link` header), `-f`/`-F` typing
(`@file`, `{owner}`/`{repo}`/`{branch}`, `key[]`), `--input`, `-H` (a diff `Accept`), `--jq`,
`--include` (with `X-Oauth-Scopes`) and `--silent` are served.

| Caller                   | Paths                                                                                                                                                                                                                                                                                        | Covered                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| GitHubClient reads       | `user`, `repos/../pulls[/n]` (`state`, `head`), `pulls/n/reviews/id`, `pulls/comments/id`, `issues/comments/id`, `compare/a...b`                                                                                                                                                             | yes                                              |
| GitHubClient writes      | POST `issues/n/comments`, `pulls/n/comments/id/replies`, `pulls/n/reviews`, `pulls/n/reviews/id/events`; PATCH `issues/comments/id`, `pulls/comments/id`; PUT `pulls/n/reviews/id`; DELETE `issues/comments/id`, `pulls/comments/id`, `pulls/n/reviews/id`; reactions (accepted, not stored) | served                                           |
| Review gate              | `pulls/n/reviews` GET and POST, `reviews/id/dismissals` PUT, `pulls/n` (and as a diff), `issues/n`                                                                                                                                                                                           | served                                           |
| tooling files and checks | `pulls/n/files`                                                                                                                                                                                                                                                                              | yes                                              |
| tooling checks           | `actions/jobs/<id>`                                                                                                                                                                                                                                                                          | no: 404 with an explanation, since no job exists |
| DemoGitHubClient         | `issues` GET/POST/PATCH, `labels`, `milestones`, `pulls` GET, `git/refs` POST/PATCH/DELETE, `git/matching-refs`, `branches`, `collaborators`, `compare`, `users/x`, `user` (`--include`)                                                                                                     | yes                                              |
| DemoGitHubClient         | `actions/runs` (empty), `actions/workflows` (the CI workflow)                                                                                                                                                                                                                                | partial                                          |
| Simulated CI             | POST `statuses/<sha>`                                                                                                                                                                                                                                                                        | yes                                              |
| Skills                   | `pulls?state&base&head`, `issues?state&labels`, `compare`, PATCH `pulls/comments/id`, `contents/path`, `search/issues`                                                                                                                                                                       | served                                           |
| Also served              | `commits/ref[/status\|statuses\|check-runs\|check-suites\|pulls]`, `commits`, `branches/x/protection` (404, as the real main is unprotected), `requested_reviewers`, `pulls/n/merge` GET/PUT, `collaborators/x/permission`, `rate_limit`                                                     | served                                           |
| Not served               | `pulls/n/update-branch` (422), `check-runs` writes, anything outside `nickmflorin/fool-demo`                                                                                                                                                                                                 | no                                               |

## 3. GraphQL

`gh api graphql` runs on a GraphQL executor with its own parser (operations, variables with
defaults, aliases, fragments, inline fragments, `@include`/`@skip`), against a schema over the
store. `--paginate` follows the first `pageInfo.endCursor`. A field the schema lacks comes back as a
GraphQL error and is logged to `gaps.log`.

| Document                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Caller                                                 | Covered                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------ |
| `ReviewThreadsQuery`, `ReviewThreadCommentsQuery`, `SubmittedReviewsQuery`, `ConversationCommentsQuery`, `PendingReviewsQuery`, `PullRequestHeaderQuery`                                                                                                                                                                                                                                                                                                                                                                                                  | tooling feedback reader (collect-feedback, merge gate) | yes                                  |
| `ReviewStateHeaderQuery`, `ReviewRequestsQuery`, `ViewerReviewsQuery`, `ViewerReviewCommentsQuery`                                                                                                                                                                                                                                                                                                                                                                                                                                                        | review state                                           | served                               |
| `PullRequestStatusQuery`, `CommitCheckContextsQuery` (`statusCheckRollup`, `mergeable`, `reviewDecision`, `latestOpinionatedReviews`)                                                                                                                                                                                                                                                                                                                                                                                                                     | merge gate, pr-attention                               | yes                                  |
| `PlanOpenPullRequestsQuery`, `PlanPullRequestChangesQuery`, `PlanIssueSearchQuery`, `PlanMilestoneIssuesQuery`, `issueOrPullRequest` aliases                                                                                                                                                                                                                                                                                                                                                                                                              | plan skills                                            | served (`subIssues` is always empty) |
| `OpenPullRequestsQuery`, blob texts (`object(oid) ... on Blob`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | GitHubClient                                           | served                               |
| `RunSnapshotQuery`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | demo recorder                                          | served                               |
| Mutations: `addComment`, `addPullRequestReview`, `addPullRequestReviewThread`, `addPullRequestReviewThreadReply`, `submitPullRequestReview`, `deletePullRequestReview`, `deletePullRequestReviewComment`, `updatePullRequestReview(Comment)`, `dismissPullRequestReview`, `resolveReviewThread`, `unresolveReviewThread`, `minimizeComment`, `updateIssueComment`, `deleteIssueComment`, `requestReviews`, `markPullRequestReadyForReview`, `convertPullRequestToDraft`, `mergePullRequest`, `closePullRequest`, `reopenPullRequest`, `updatePullRequest` | posting route, skills                                  | served                               |
| `enablePullRequestAutoMerge`, project boards (`projectsV2`), `subIssues` writes                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | named by hooks only                                    | no                                   |

## 4. git Against Origin

| Operation                                                                    | Caller                                                   | Covered                                                                  |
| ---------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------ |
| `fetch origin [--prune]`, `fetch origin <refspecs>` (incl. `+pull/<n>/head`) | GitClient, review pins, status, worktree sync, ci runner | yes                                                                      |
| `push` (plain, `--force-with-lease`, `--force-if-includes`), `ls-remote`     | GitClient, rebase, rescue, writers, scenario             | yes                                                                      |
| `remote get-url origin` (parsed by `GitHubRemotePattern`)                    | every origin reader                                      | yes: the URL is unchanged                                                |
| The teammate's `https://github.com/...` pushes with a token header           | scenario                                                 | yes (insteadOf to the fake ssh)                                          |
| `refs/pull/<n>/head`                                                         | ci runner, review pins                                   | yes: kept on create, on every read and by the remote's post-receive hook |

## 5. The GitHub MCP Server

Turned off in the sandbox. The tools named by skills and agents, and the fallback each has with the
server gone:

| Tool                                                                                      | Named by                                                                   | With the server off                                                                                    |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `pull_request_read`, `issue_read`, `get_me`, `search_pull_requests`, `list_pull_requests` | pr-reviewing, pr-watching-ci, pr-merging, pr-addressing, pr-reviewer agent | the general rule: no `mcp__github__` tool, so reads go through `gh api`                                |
| `merge_pull_request`                                                                      | pr-merging; integration-batch                                              | pr-merging: `gh pr merge --squash --match-head-commit` (explicit); integration-batch: the general rule |
| `create_pull_request`                                                                     | issues-implementing; integration-branch                                    | issues-implementing: `gh api` (explicit); integration-branch: the general rule                         |
| `update_pull_request`, `issue_write`                                                      | integration-\*, pr-managing landing, docs-syncing-plan                     | the general rule (`gh api` PATCH)                                                                      |

## 6. Not Covered Yet

- **Actions**: no workflow runs, jobs or logs. `gh run view --log-failed` and `actions/jobs/<id>`
  fail with a message. The simulated CI's failure detail lives in the status description, which
  pr-fixing-ci already reads when a status has no log.
- **Check runs**: the fake holds commit statuses only. The annotate script posts check runs with
  `fetch` to api.github.com, and it runs only in GitHub Actions.
- **Branch protection and auto-merge**: the real `main` is unprotected, so `required approvals`
  is 0. `ci-success` is the one required context, which makes `mergeStateStatus` `BLOCKED` until it
  passes. `BEHIND` is never reported.
- **Projects, milestones' due dates, sub-issues, reactions' storage, notifications, webhooks, forks
  and cross-repository pull requests.**
- **Review comments' `diff_hunk`** is the commented file's lines up to the commented one, not the
  diff's own hunk.
- **Hosts other than github.com**, and repositories other than `nickmflorin/fool-demo`.
