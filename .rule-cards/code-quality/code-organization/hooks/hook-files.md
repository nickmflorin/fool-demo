<!-- Generated from .rule-library/code-quality/code-organization/hooks/hook-files.md by `yarn rules:build` — edit the library file, never this one. Rule body: 6966fcdd7654 -->

# Hook Files

This rule sets what a file may export as hooks, how related hooks are grouped, and what to check
before adding a hook. What a hook file is named is
`docs/wiki/practices/code-quality/code-organization/file-names.md`, and where a module's hooks sit
is `docs/wiki/practices/code-quality/code-organization/modularization.md`.

## A File Exports at Most One Hook
- **A file exports at most one hook.**
- **A file may keep a module-local hook**, which it declares and does not export, as a component file may keep a module-local component.
- **An `index` barrel that re-exports a folder's hooks passes**, because it declares none of them.
- **Apply _A Value Derived From One Source Is a Property of That Source's Hook_ while the hook is written**, because `larder/one-hook-per-file` counts a file's exported hooks and cannot judge whether two hooks should have been one.

## Related Hooks That Cannot Be Consolidated Share a Folder
- **Hooks that are related and cannot be consolidated are grouped in a hyphen-case folder**, one file each.
- **A hook cannot be consolidated with another where it reads a different source of data.**

## A Value Derived From One Source Is a Property of That Source's Hook
- **Before adding a hook, check whether it derives from what an existing hook already reads.**
- **A value that several small hooks would each derive from one source of data belongs on one hook for that source**, returned as a property, rather than on a hook per value.

Full rule: .rule-library/code-quality/code-organization/hooks/hook-files.md
