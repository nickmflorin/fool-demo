# Sourced by the git hooks that install after an operation moves `yarn.lock`, which husky runs as
# `sh -e`: it defines `install_if_lockfile_moved`, and running this file on its own does nothing.
#
# An operation that moves `yarn.lock` can rename, add or remove a workspace, and every Claude Code
# hook resolves the tooling packages by name through `node_modules`. Until someone installs, a hook
# whose package moved cannot load, and a hook fails open, so the guardrail it carries is silently
# off. Installing here, on the operation that moved the lockfile, closes that window.
#
# Every git answer is guarded and a missing `yarn` is only reported, so the function returns non-zero
# only when the install fails, which it reports and leaves for the developer to rerun. The git
# operation has already happened, so a caller with nothing to skip after that failure ends the call
# with `|| true`, and a caller with a step to skip tests the call.
install_if_lockfile_moved() {
  before="${1-}"
  if [ -z "$before" ] || ! git rev-parse -q --verify "${before}^{commit}" >/dev/null 2>&1; then
    return 0
  fi
  if git diff --quiet "$before" HEAD -- yarn.lock; then
    return 0
  fi
  if ! command -v yarn >/dev/null 2>&1; then
    printf >&2 '\nyarn.lock changed and yarn is not on your path. Run yarn install.\n\n'
    return 0
  fi
  printf >&2 '\nyarn.lock changed, so running yarn install to relink node_modules.\n\n'
  if ! yarn install; then
    printf >&2 '\nyarn install failed. Run it again before the next session or commit.\n\n'
    return 1
  fi
}
