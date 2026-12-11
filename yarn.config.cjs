/* Single Version Policy enforcement, run via `yarn constraints` (add --fix to
   auto-apply). Rules:
     1. Internal workspace packages must be referenced as `workspace:*`.
     2. Any package listed in the default catalog (.yarnrc.yml) must be referenced
        as `catalog:` — except documented per-workspace exceptions below.
     3. Packages listed in a named catalog must use `catalog:<name>` in the
        workspaces that opt into that catalog.
     4. A workspace declaring `typescript` outside `peerDependencies` must also
        declare `@typescript/native`.
   See docs/wiki/practices/monorepo/dependencies/single-version-policy.md.

   Every internal dependency also names a workspace that admits it: one whose
   `workspace.dependents` admits the declarer, or that lists none — see
   docs/wiki/practices/monorepo/dependencies/dependents.md — and follows the
   lines between tooling and the product in
   docs/wiki/practices/monorepo/dependencies/tooling-layers.md, where the root
   manifest declares only the packages a root config file may import. */

const fs = require('fs');
const path = require('path');

/**
 * Minimal parser for the flat `catalog:` / two-level `catalogs:` sections of
 * .yarnrc.yml. Only handles the shape used in this repo (quoted or bare keys,
 * one `name: range` pair per line); indentation width and quote style are
 * whatever prettier last decided, so neither is assumed. Throws if the default
 * catalog parses empty — a format drift must fail loudly, not turn every
 * constraint into a vacuous pass.
 */
function readCatalogs() {
  const yaml = fs.readFileSync(path.join(__dirname, '.yarnrc.yml'), 'utf8');
  const defaultCatalog = new Map();
  const namedCatalogs = new Map();
  const entryPattern = /^(\s*)['"]?([^'":]+)['"]?:\s*(.*)$/;
  // The section being read: "catalog", "catalogs" or null.
  /** @type {'catalog' | 'catalogs' | null} */
  let section = null;
  /** @type {Map<string, string> | null} */
  let currentNamed = null;
  let namedIndent = 0;
  for (const raw of yaml.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim() || line.trim().startsWith('#')) {
      continue;
    }
    const m = line.match(entryPattern);
    if (!m) {
      continue;
    }
    const [, ws, key, rawValue] = m;
    const value = rawValue.replace(/\s#.*$/, '').trim();
    if (ws.length === 0) {
      section = key === 'catalog' ? 'catalog' : key === 'catalogs' ? 'catalogs' : null;
      currentNamed = null;
      continue;
    }
    if (section === 'catalog') {
      if (value) {
        defaultCatalog.set(key, value);
      }
    } else if (section === 'catalogs') {
      if (!value) {
        currentNamed = new Map();
        namedIndent = ws.length;
        namedCatalogs.set(key, currentNamed);
      } else if (currentNamed && ws.length > namedIndent) {
        currentNamed.set(key, value);
      }
    }
  }
  if (defaultCatalog.size === 0) {
    throw new Error('yarn.config.cjs: parsed no entries from the catalog in .yarnrc.yml');
  }
  /* Same fail-loud rule for the named catalogs: if the `catalogs:` section
     exists but parses empty (or a named catalog has no members), the react18
     entries would silently fall through to the default catalog and the auth
     theme would be rewritten to React 19 — the exact break this file guards. */
  if (/^catalogs:/m.test(yaml)) {
    if (namedCatalogs.size === 0) {
      throw new Error(
        'yarn.config.cjs: .yarnrc.yml has a catalogs: section but no named catalogs parsed',
      );
    }
    for (const [name, entries] of namedCatalogs) {
      if (entries.size === 0) {
        throw new Error(`yarn.config.cjs: named catalog "${name}" parsed empty`);
      }
    }
  }
  return { defaultCatalog, namedCatalogs };
}

/**
 * Documented exceptions to the Single Version Policy, keyed by workspace name, each a set of the
 * dependencies that workspace pins directly. No workspace has one today.
 */
const EXCEPTIONS = {};

// Workspaces that consume the react18 named catalog for its members.
const REACT18_WORKSPACES = new Set([]);

const VITEST3_WORKSPACES = new Set([]);

const CompilerApiPackage = 'typescript';
/**
 * Defines the name of the dependency that supplies the TypeScript 7 `tsc` binary.
 *
 * The TypeScript 6 compatibility package names its binary `tsc6`, and Yarn exposes the binaries of
 * a workspace's direct dependencies. A workspace declaring that package without this dependency
 * therefore declares no TypeScript 7 `tsc` of its own.
 */
const NativeCompilerPackage = '@typescript/native';

/**
 * The foundation workspace, which is the root of the product dependency graph: every other
 * package may depend on it and it depends on no product workspace in the repository. Which tooling
 * packages it may declare is the product line below, which binds every product workspace alike.
 *
 * See docs/wiki/practices/monorepo/dependencies/dependency-direction.md.
 */
const FOUNDATION_WORKSPACE = '@larder/lib';

/**
 * Defines the page the errors between tooling and the product point at.
 */
const LayersPage = 'docs/wiki/practices/monorepo/dependencies/tooling-layers.md';

/**
 * Defines the page the `workspace.dependents` errors point at.
 */
const DependentsPage = 'docs/wiki/practices/monorepo/dependencies/dependents.md';

/**
 * Defines the sub-type of the tooling packages.
 */
const ToolingSubtype = 'tooling';

/**
 * @typedef {object} WorkspaceSubtype
 *
 * @property {readonly string[]} deliveryModels The delivery models a package of the sub-type may
 *   declare.
 * @property {string} group The folder group its target must sit in.
 * @property {string | null} scope The scope its target name must carry, or null where unscoped.
 */

/**
 * Defines the toolchain, read from the one declaration two import boundary rules also read: the
 * tooling packages a tool reads while developing, which any workspace may declare as a
 * devDependency whether or not the toolchain package lists it as a dependent. Beside it sit the
 * packages a product workspace's scripts may take, and the only ones the root manifest may declare.
 */
const {
  ProductScriptPackages,
  RootConfigPackages,
  ToolchainPackages,
  ToolingProductPackages,
} = require('@tooling/eslint/constants');
/**
 * The package-name scopes a workspace carries, each with its separator, read from the one
 * declaration the import order also reads.
 */
const INTERNAL_SCOPES = require('@tooling/monorepo/config/workspaces').InternalScopes.map(
  scope => `${scope}/`,
);
/**
 * Defines the sub-types each workspace type admits, keyed by type then by sub-type, each naming the
 * folder group its target must sit in, the scope its target name must carry and the delivery models
 * a package of it may declare.
 *
 * The declaration is read from the module that declares the taxonomy. Node strips the module's
 * types on `require`, so the constraint validates against the one declaration every other checker
 * reads rather than against a rendered copy of it.
 *
 * @type {Partial<Record<string, Partial<Record<string, WorkspaceSubtype>>>>}
 */
const WorkspaceSubtypes = require('@tooling/monorepo/config/workspaces').WorkspaceTaxonomy;
/**
 * Defines the resolver every reader of `workspace.dependents` shares, so the constraint admits
 * exactly the workspaces `larder/no-unlisted-workspace-imports` and `yarn workspaces:check`
 * resolve a list to, selectors included.
 */
const {
  admittedDependentsOf,
  dependentsText,
  isDependentsList,
} = require('@tooling/monorepo/workspaces/dependents');

/**
 * Defines the tooling packages a product workspace may declare, each as a devDependency: the
 * toolchain its config files read, and the packages its scripts and tests import.
 */
const ProductToolingDependencies = new Set([...ToolchainPackages, ...ProductScriptPackages]);

/**
 * Defines the workspaces not yet at the location, or under the name, their `workspace.target`
 * records, keyed by where each sits today.
 *
 * It is the folder-group migration's burn-down list rather than a list of exceptions: a new
 * workspace never joins it, and an entry leaves it when its workspace moves.
 */
const PendingWorkspaceMigrations = new Set([]);

function checkWorkspaceTaxonomy(workspace) {
  const field = workspace.manifest.workspace;
  const subtypes = field?.type === undefined ? undefined : WorkspaceSubtypes[field.type];
  if (field === undefined || subtypes === undefined) {
    workspace.error(
      `package.json must declare "workspace.type" as one of ` +
        `${Object.keys(WorkspaceSubtypes).join(', ')} — see ` +
        `docs/wiki/practices/monorepo/structure/taxonomy.md`,
    );
    return;
  }

  const subtype = field.subtype === undefined ? undefined : subtypes[field.subtype];
  if (subtype === undefined) {
    workspace.error(
      `package.json declares "workspace.type": "${field.type}", whose sub-types are ` +
        `${Object.keys(subtypes).join(', ')} — "${String(field.subtype)}" is not one of them`,
    );
    return;
  }

  if (subtype.deliveryModels.length === 0 && field.delivery !== undefined) {
    workspace.error(
      `"workspace.delivery" is declared by a package alone — a ${field.subtype} is an app, and ` +
        `delivers nothing to a consumer`,
    );
    return;
  }
  if (subtype.deliveryModels.length > 0 && !subtype.deliveryModels.includes(field.delivery)) {
    workspace.error(
      `package.json must declare "workspace.delivery" as one of ` +
        `${subtype.deliveryModels.join(', ')}, the delivery models of a ${field.subtype} — see ` +
        `docs/wiki/practices/monorepo/structure/packages/contract.md`,
    );
    return;
  }

  if (typeof field.docs !== 'string') {
    workspace.error(
      `package.json must declare "workspace.docs", the repository-relative path of this ` +
        `workspace's reference module — it is what every check resolves a workspace's page ` +
        `through, so nothing derives it from the prose on the page`,
    );
    return;
  }

  const targetPath = field.target?.path;
  const targetName = field.target?.name;
  // <--- DEMO ONLY ---> demo: a root-level group is its workspace
  const isInGroup =
    typeof targetPath === 'string' &&
    (targetPath === subtype.group || targetPath.startsWith(`${subtype.group}/`));
  if (!isInGroup) {
    workspace.error(
      `"workspace.target.path" must sit under ${subtype.group}/, the folder group of a ` +
        `${field.subtype}`,
    );
    return;
  }
  const scopeMatches =
    typeof targetName === 'string' &&
    (subtype.scope === null
      ? !targetName.startsWith('@')
      : targetName.startsWith(`${subtype.scope}/`));
  if (!scopeMatches) {
    workspace.error(
      subtype.scope === null
        ? `"workspace.target.name" must be unscoped, since nothing imports a ${field.subtype}`
        : `"workspace.target.name" must carry the ${subtype.scope}/ scope of a ${field.subtype}`,
    );
    return;
  }

  const atTarget = workspace.cwd === targetPath && workspace.ident === targetName;
  if (PendingWorkspaceMigrations.has(workspace.cwd)) {
    if (atTarget) {
      workspace.error(
        `${workspace.cwd} has reached its target — remove it from PendingWorkspaceMigrations ` +
          `in yarn.config.cjs`,
      );
    }
    return;
  }
  if (!atTarget) {
    workspace.error(
      `a workspace is created at its target: expected ${targetName} at ${targetPath}, found ` +
        `${workspace.ident} at ${workspace.cwd}`,
    );
  }
}

/**
 * Returns the commands a workspace's `bin` declares, each as its name and its entry.
 *
 * A lone command named for its package is written in npm's string shorthand, and Yarn rewrites the
 * object form to it on every install, so a string declares the package's own command.
 */
function commandsOf(workspace) {
  const { bin } = workspace.manifest;
  if (typeof bin === 'string') {
    return [[workspace.ident, bin]];
  }
  return bin !== null && typeof bin === 'object' ? Object.entries(bin) : [];
}

/**
 * Fails a cli whose command, name and directory do not read the same: it declares exactly one `bin`
 * entry, keyed by its name and pointing into `./src/`, and its directory is its name.
 *
 * See docs/wiki/practices/monorepo/structure/apps/cli/contract.md.
 */
function checkCliCommand(workspace) {
  const commands = commandsOf(workspace);
  const [command, entry] = commands.length === 1 ? commands[0] : [];
  if (command !== workspace.ident || typeof entry !== 'string' || !entry.startsWith('./src/')) {
    workspace.error(
      `a cli declares one "bin" entry, named "${workspace.ident}" and pointing into ./src/ — ` +
        `see docs/wiki/practices/monorepo/structure/apps/cli/contract.md`,
    );
    return;
  }
  if (path.posix.basename(workspace.cwd) !== workspace.ident) {
    workspace.error(
      `a cli's directory reads the same as its name and its command: expected ` +
        `${workspace.ident}, found ${path.posix.basename(workspace.cwd)}`,
    );
  }
}

/**
 * Checks whether a workspace is a tooling package, by the sub-type its manifest declares.
 *
 * @param {{ manifest: { workspace?: { subtype?: unknown } } }} workspace The Yarn workspace whose
 *   manifest is read.
 *
 * @returns {boolean} True where its sub-type is `tooling`.
 */
function isTooling(workspace) {
  return workspace.manifest.workspace?.subtype === ToolingSubtype;
}

/**
 * Resolves the error an internal dependency earns, or null where the workspace it names admits it.
 *
 * A workspace listing `workspace.dependents` admits only the workspaces the list resolves to, and
 * one listing none admits every workspace; the toolchain also admits any workspace's
 * devDependencies. Two lines sit beside that for tooling alone: a tooling workspace declares no
 * product workspace, and a product workspace declares tooling only as devDependencies, and only the
 * toolchain and the packages its scripts and tests import.
 *
 * @param {string} type The block the dependency sits in, such as `devDependencies`.
 * @param {{ ident: string; manifest: { workspace?: { subtype?: unknown } } }} declarer The
 *   workspace declaring the dependency, which is not the root.
 * @param {{ ident: string; manifest: { workspace?: { dependents?: unknown; subtype?: unknown } } }}
 *   target The workspace it names.
 * @param {readonly { name: string; subtype: null | string; type: null | string }[]} members Every
 *   workspace but the root, as a selector in the list resolves against it.
 *
 * @returns {null | string} The error, or null.
 */
function boundaryErrorOf(type, declarer, target, members) {
  if (isTooling(declarer) && !isTooling(target) && !ToolingProductPackages.includes(target.ident)) {
    return (
      `${declarer.ident} may not depend on ${target.ident}, a product workspace: nothing in ` +
      `tooling depends on the product but ${ToolingProductPackages.join(', ')} — see ${LayersPage}`
    );
  }
  // <--- DEMO ONLY ---> demo: the demo workspace runs on the tooling, so it may depend on any of it
  if (declarer.manifest.workspace?.subtype === 'demo' && isTooling(target)) {
    return null;
  }
  if (!isTooling(declarer) && isTooling(target)) {
    return type === 'devDependencies' && ProductToolingDependencies.has(target.ident)
      ? null
      : `${declarer.ident}, a product workspace, may not declare ${target.ident} in ${type}: a ` +
          `product workspace declares tooling only as devDependencies, and only ` +
          `${[...ProductToolingDependencies].join(', ')} — see ${LayersPage}`;
  }
  const dependents = target.manifest.workspace?.dependents;
  if (
    !isDependentsList(dependents) ||
    admittedDependentsOf(target.ident, dependents, members).includes(declarer.ident)
  ) {
    return null;
  }
  if (type === 'devDependencies' && ToolchainPackages.includes(target.ident)) {
    return null;
  }
  return (
    `${declarer.ident} may not depend on ${target.ident} in ${type}: ${target.ident} admits ` +
    `${dependentsText(dependents)} as workspace.dependents — see ${DependentsPage}`
  );
}

/**
 * Resolves the error a dependency the root manifest declares on a workspace earns, or null where a
 * root config file may import that workspace.
 *
 * No `workspace.dependents` list names the root, so the root is held to a line of its own: it
 * declares only what a config file a root tool looks for imports, since a workspace declared there
 * is one nothing at the root is allowed to import.
 *
 * @param {{ ident: string }} target The workspace the root manifest names.
 *
 * @returns {null | string} The error, or null.
 */
function rootDependencyErrorOf(target) {
  return RootConfigPackages.includes(target.ident)
    ? null
    : `the root manifest may not declare ${target.ident}: nothing outside a workspace imports ` +
        `it, since the root scope imports only ${RootConfigPackages.join(', ')}, and only from ` +
        `its config files — see ${LayersPage}`;
}

module.exports = {
  async constraints({ Yarn }) {
    for (const workspace of Yarn.workspaces()) {
      if (workspace.cwd !== '.') {
        checkWorkspaceTaxonomy(workspace);
      }
      if (workspace.manifest.workspace?.subtype === 'cli') {
        checkCliCommand(workspace);
      }
    }

    const { defaultCatalog, namedCatalogs } = readCatalogs();
    const react18 = namedCatalogs.get('react18') ?? new Map();
    const vitest3 = namedCatalogs.get('vitest3') ?? new Map();
    const internalNames = new Set(Yarn.workspaces().map(w => w.ident));
    const members = Yarn.workspaces()
      .filter(workspace => workspace.cwd !== '.')
      .map(workspace => ({
        name: workspace.ident,
        subtype: workspace.manifest.workspace?.subtype ?? null,
        type: workspace.manifest.workspace?.type ?? null,
      }));

    /* Rule 2's front half ("shared by 2+ workspaces ⇒ catalog"): tally
       which workspaces use each uncataloged external ident so we can flag
       the ones that should have been promoted to the catalog. */
    // Maps each ident to the set of workspace names that use it.
    const uncatalogedUsage = new Map();

    for (const dep of Yarn.dependencies({ ident: CompilerApiPackage })) {
      if (
        dep.type !== 'peerDependencies' &&
        Yarn.dependencies({ ident: NativeCompilerPackage, workspace: dep.workspace }).length === 0
      ) {
        dep.workspace.set([dep.type, NativeCompilerPackage], 'catalog:');
      }
    }

    for (const dep of Yarn.dependencies()) {
      if (dep.type === 'peerDependencies') {
        continue;
      }
      const workspaceName = dep.workspace.ident;
      const ident = dep.ident;

      if (internalNames.has(ident)) {
        const target = Yarn.workspace({ ident });
        const boundaryError =
          dep.workspace.cwd === '.'
            ? rootDependencyErrorOf(target)
            : boundaryErrorOf(dep.type, dep.workspace, target, members);
        if (boundaryError !== null) {
          dep.error(boundaryError);
          continue;
        }
        if (workspaceName === FOUNDATION_WORKSPACE && !isTooling(target)) {
          dep.error(
            `${FOUNDATION_WORKSPACE} is the root of the workspace dependency graph and may not ` +
              `depend on ${ident} — see ` +
              `docs/wiki/practices/monorepo/dependencies/dependency-direction.md`,
          );
          continue;
        }
        dep.update('workspace:*');
        continue;
      }
      /* A scope match that is NOT a real workspace is almost certainly a
         typo'd internal name. Rewriting it to `workspace:*` (as we do
         above) would surface later as a baffling yarn resolution failure;
         fail here with the actual problem instead. */
      if (INTERNAL_SCOPES.some(scope => ident.startsWith(scope))) {
        dep.error(
          `${ident} matches an internal scope but no such workspace exists — ` +
            `typo, or a non-workspace package (Python/Go) that cannot be a dependency`,
        );
        continue;
      }

      if (EXCEPTIONS[workspaceName]?.has(ident)) {
        continue;
      }

      if (REACT18_WORKSPACES.has(workspaceName) && react18.has(ident)) {
        dep.update('catalog:react18');
        continue;
      }

      if (VITEST3_WORKSPACES.has(workspaceName) && vitest3.has(ident)) {
        dep.update('catalog:vitest3');
        continue;
      }

      if (defaultCatalog.has(ident)) {
        dep.update('catalog:');
        continue;
      }

      let users = uncatalogedUsage.get(ident);
      if (!users) {
        uncatalogedUsage.set(ident, (users = new Set()));
      }
      users.add(workspaceName);
    }

    for (const [ident, users] of uncatalogedUsage) {
      if (users.size < 2) {
        continue;
      }
      const names = [...users].sort().join(', ');
      for (const workspaceName of users) {
        Yarn.workspace({ ident: workspaceName }).error(
          `${ident} is used by 2+ workspaces (${names}) with direct versions — ` +
            `move the version to the catalog in .yarnrc.yml and reference it as "catalog:"`,
        );
      }
    }
  },
};
