---
name: list
description: >-
  Lists the observations in the ledger, or the focus areas. Use when the developer says "what have
  we noticed", "show the improvement list", "list focus areas", "what is open", or invokes
  /improve:list.
argument-hint:
  '[focus] [--focus <id>] [--status
  open|handled|logged|resolved|suppressed|researching|findings|all] [--brief]'
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/improve" *)
---

# List

This skill shows what the ledger holds and changes nothing.

1. If the first argument is `focus`, run `node "${CLAUDE_PLUGIN_ROOT}/bin/improve" focus list`.
2. Otherwise run `node "${CLAUDE_PLUGIN_ROOT}/bin/improve" list` with the arguments passed through.
   The default shows `open` and `logged` observations.
3. Show the table the command prints. Do not summarize it away.
4. If the output names a skipped file, tell the developer that `/improve:clean` offers to repair it.
5. For a count across statuses, run `node "${CLAUDE_PLUGIN_ROOT}/bin/improve" status` and show that
   instead.
