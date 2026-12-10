<!-- Rule-sync: dda5a2623a3f -->

# Explicit Exports

Every key in a package's `exports` map names one public entry and targets one file, a folder's
`index` barrel or a single module, and no key or target carries a wildcard.

## Content

An `exports` map is the whole of what a package lets its consumers import. A wildcard such as
`"./*": "./src/*.mts"` hands that decision to the file system: every file under `src/` becomes
public the moment it is created, an internal helper is as importable as the module built to hide it,
and a barrel that narrows a folder's surface narrows nothing, because each file behind it is
reachable by its own path. Listing the entries makes the map the package's interface, so a consumer
importing something the map does not name fails at once rather than coupling to an internal.

### What Belongs Here

This page sets what a key in an `exports` map may name and what it may target.

### What Does Not

Three neighboring subjects have pages of their own:

- **Whether a package exports `./src/` or `./dist/`**: [Packages](./packages/contract.md)
- **What a tooling package's keys may spell**: [Tooling Packages](./packages/tooling/contract.md)
- **Whether a module deserves an entry at all**:
  [Module Depth](../../code-quality/code-organization/module-depth.md)

## One Key per Public Entry

Each key names one entry, and its target is one file: the `index` barrel of a folder, or a single
module. The barrel is the folder's interface, re-exporting what the folder offers and nothing it
uses internally:

```json
// Disallowed: every file under src/ is public, so the map hides nothing.
{
  "exports": {
    "./*": "./src/*.mts"
  }
}

// Correct: each key is a folder's barrel or a single module, and a file the map does not name stays
// internal.
{
  "exports": {
    "./agents": "./src/agents/index.mts",
    "./agents/rules": "./src/agents/rules/index.mts",
    "./constants": "./src/constants.mts"
  }
}
```

A submodule is reached one of two ways: its parent's barrel re-exports it, so `./agents` carries it,
or it takes a key of its own pointing at its own barrel, as `./agents/rules` does above. The second
suits a submodule a consumer imports without the rest of its parent.

## No Wildcard, at Any Depth

A folder pattern has the root wildcard's defect at a smaller scale. `"./hooks/*"` publishes every
file in `hooks/`, including a helper written for one hook, and the folder's barrel cannot narrow it:

```json
// Disallowed: the folder pattern publishes every file in hooks/.
{
  "exports": {
    "./hooks/*": "./src/hooks/*.ts"
  }
}

// Correct: the folder's barrel decides which hooks are public.
{
  "exports": {
    "./hooks": "./src/hooks/index.ts"
  }
}
```

A compiled package's conditions are held the same way: `import`, `require`, `types` and `default`
each target one file.

`yarn workspaces:check` fails a workspace whose `exports` map carries a key or a target with a
wildcard, so a map that gains one is refused in the change that adds it.
