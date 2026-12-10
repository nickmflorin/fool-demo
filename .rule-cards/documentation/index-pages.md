<!-- Generated from .rule-library/documentation/index-pages.md by `yarn rules:build` — edit the library file, never this one. Rule body: 19b013ca3cfd -->

# Index Page Structure

Every `index.md` in the repository follows one shape, in every tree and at every depth:

An index names and links its children and never carries content a child page should own. It may
carry only the **contract its children share**: a terminology every page depends on, an invariant
every leaf answers to, the thresholds and the taxonomy the leaves are filed under. Content moves to
the index when moving it to any child would leave its siblings citing that child for something the
whole module decided, and it sits after `## Content`.

A workspace's reference module is the one exception: its `index.md` is also the workspace's primary
page, so after `## Content` it carries the workspace's stack, commands, boundary, source layout and
consumers, as `docs/wiki/practices/documentation/workspace-documentation.md` states. It names its
source arrangement `## Source Layout`, because `## Structure` is this rule's heading for the axis of
child modules.

- **The title is the module's name, not a sentence.**
- **The description is one short paragraph directly under the title, with no heading of its own.**
- **`## Sections` comes before any boundary statement or argument and lists every child page and child module as a numbered list, never bulleted, each entry a link and a brief description joined by a colon.**
- **`## Structure` names the axis the child modules are organized on.**
- **`## Content` carries a brief explanation, then `### What Belongs Here` and `### What Does Not` as third-level headings beneath it.**
- **Under `docs/`, every `index.md` carries both boundary headings, and `yarn docs:boundaries:check` fails a directory without them; `docs/assets/design/` is exempt.**
- **Outside `docs/`, include both boundary headings whenever the boundary is relevant to the module, which is nearly always.**
- **Everything else opens a new second-level heading after `## Content`.**
- **An index names and links its children and never carries content a child page should own.**
- **An index carries only the contract its children share: a terminology every page depends on, an invariant every leaf answers to, the thresholds and the taxonomy the leaves are filed under.**
- **Move content to the index when moving it to any child would leave its siblings citing that child for something the whole module decided, and place it after `## Content`.**
- **A workspace's reference module `index.md` carries, after `## Content`, the workspace's stack, commands, boundary, source layout and consumers.**
- **Name a workspace reference module's source arrangement `## Source Layout`, because `## Structure` is this rule's heading for the axis of child modules.**

## Declaring the Axis
- **Name the slot, and never list the children that have filled it.**
- **Write the placeholder in backticks, in lowercase hyphen-case, with the trailing slash that marks a module: `[zone]/`, `[workspace]/`, `[procedure-family]/`.**
- **Declare an axis at every level, and state a shift at both ends**: `docs/wiki/` is organized on `[division]/` and `docs/wiki/practices/` beneath it on `[domain]/`, so the parent says its children re-organize below and the child says what it re-organized onto.
- **State the negative case**: name the thing that looks like a sibling and is really a page, or a directory one level further down.
- **The axis describes the children, never the module itself.**
- **Delete an entry from the `AxisRolloutPending` array as each subtree complies.**

Full rule: .rule-library/documentation/index-pages.md
