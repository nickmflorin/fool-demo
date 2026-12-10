<!-- Generated from .rule-library/ui/components/replacement.md by `yarn rules:build` — edit the library file, never this one. Rule body: 9e16f69c28bc -->

# Replacing a Component Under Its Own Name

- **A shared component that is rebuilt rather than edited in place keeps its name and its export path for the replacement.**
- **The component being replaced moves to a temporary `legacy` subpath, and its call sites migrate to the replacement one at a time.**
- **Never give the replacement a new name or a versioned folder.**

## The Legacy Component Moves Into a Folder of Its Own
- **The component being replaced moves into a `legacy/` folder inside its group, with its own index, exported as `./components/<group>/legacy`.**
- **Deleting the folder and its export is the whole of retiring it.**
- **Only an export whose name collides moves: the replaced component, its props type and anything named for it go under `legacy`, and everything else in the group stays at the permanent path from the first commit.**

## The Legacy Component Is Deprecated When Its Replacement Exists
- **Marks each legacy export `@deprecated`, naming the replacement.**
- **Adds the `legacy` subpath to the `larder/no-deprecated-imports` entry of every workspace that imports it, grandfathering the rule through `withGrandfatheredRules` in each workspace that does not already, so each remaining import is reported as migration debt.**
- **A legacy subpath that exists before its replacement is not deprecated yet.**
- **The migration ends by deleting `legacy/`, its export and every workspace's entry for it, once a search for the subpath returns nothing.**

Full rule: .rule-library/ui/components/replacement.md
