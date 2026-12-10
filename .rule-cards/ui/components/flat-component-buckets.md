<!-- Generated from .rule-library/ui/components/flat-component-buckets.md by `yarn rules:build` — edit the library file, never this one. Rule body: 1fe55ec46234 -->

# Flat Component Buckets

Which bucket or group a component takes is `docs/wiki/practices/ui/components/placement.md`. This
rule sets how the folders that hold them nest.

- **Every bucket, and every group that is neither a large component's pieces nor a UI package's submodule, is a direct child of a `components/` folder, and a bucket never holds another bucket.**
- **A folder under a bucket or a group holds component files alone**, with four exceptions: - a folder named for a single large component, which is the group of that component's pieces per `docs/wiki/practices/code-quality/code-organization/component-files.md`; - the `legacy/` folder `docs/wiki/practices/ui/components/replacement.md` sets; - the `index.ts` a UI package exports a folder through; - in a UI package, a submodule of a group the package exports, the submodules of a bucket split into separately exported submodules included, per `docs/wiki/practices/code-quality/code-organization/component-files.md`
- **A consumer's bucket never holds submodules.**
- **A folder that holds buckets is disallowed.**
- **Where the subject the folder names has components, hooks or types of its own that the rest of the feature does not read, that subject is a feature of its own**: a folder under `features/` with its own flat `components/`, never a layer of nesting inside the first feature.

## Applying the Convention
- **The legacy form is a folder under `components/` that holds buckets, and it converts in a change that already edits those components**, per `docs/wiki/practices/workflow/change-scope.md`.

Full rule: .rule-library/ui/components/flat-component-buckets.md
