<!-- Generated from .rule-library/monorepo/structure/scripts.md by `yarn rules:build` — edit the library file, never this one. Rule body: a7723a9f7da2 -->

# Workspace Script Requirements

Every `package.json` in the repository (including the packages that are not yarn workspaces)
declares the formatting scripts. Every **yarn workspace** additionally declares the lint surface:
`lint`, `lint:errors` and the `eslint` scripts, and answers the test tiers below under their names.

- **A script ending in `:changed` covers the files the branch changed, against the branch its pull request targets or `origin/main` where none answers, plus the working tree.**
- **The same script without the suffix covers the whole package: for Prettier, every file git would carry under it and every local file beneath it, and for ESLint every file under it, whatever git makes of it.**
- **Only a full-scope script covers a local file, printing its findings under a heading of their own and never failing the run on them.**

## The Formatting Scripts: Every package.json
- **Every `package.json` declares the formatting scripts the table lists, `format` included, each defined as the table gives.**
- **Each definition is the same string in every workspace manifest but one.**
- **`@tooling/prettier`'s own Prettier scripts run the bins' files by path (`node src/scripts/prettier-all.mts`), because Yarn links no workspace as its own dependency.**
- **No workspace manifest names a path into the root: the bins pass both root ignore files and `--ignore-unknown` themselves.**
- **Declare `format` as a separate name from `prettier:format`: it is the stable entry point, composing the package's formatting passes so a pass can join or leave without any caller changing.**
- **A yarn workspace chains `yarn prettier:format && yarn eslint:format`; a package outside the lint fan-out composes only the passes it declares.**

## The Lint Surface: Every Yarn Workspace
- **Every yarn workspace declares the lint surface the table lists, each script defined as the table gives.**
- **The definitions are identical in every workspace, character for character.**
- **No script names a path into `tooling/eslint`.**
- **Declare the surface by copying a sibling workspace's block unchanged, never by renaming or redefining a script: the root fan-outs and CI invoke these by name.**

## The Test Tiers: Every Yarn Workspace
- **`test` is declared by every workspace, the harness and `@tooling/tsconfig` excepted, and runs the unit suite, which reaches nothing past its code.**
- **`test:cov` is declared by every workspace that declares `test`, and runs the same suite with coverage held at the workspace's bar.**
- **`test:integration` is declared only by a workspace with a suite whose subject is a running service's or a real tool's behavior, and runs that suite against the service or tool it exercises.**
- **`test` and `test:cov` run unit tests alone**, which reach no network, service, server, real tool or other real process and do no heavy work such as a real training run, render or model load, per `docs/wiki/practices/testing/unit-test-scope.md`, so their result can be cached.
- **A spec belongs to `test:integration`**, which is never cached, where its subject is the own behavior of a running database, identity provider or other service, of a real tool, or of a heavy computation, and no mock can stand in for it.
- **The suite that needs a service sits in a config of its own, never in a project of the default config, and no script but `test:integration` names that config.**
- **A workspace with no suite at a tier declares nothing for it, never a script that passes without running anything: the fan-outs skip an undeclared name, while a stub reports a suite as run that does not exist.**
- **Any other test script is the workspace's own, named on the workspace's page, and its name promises nothing about a script of the same name elsewhere.**
- **Never add an own name for a tier the three already name: a `test:unit` beside `test`, or a second name for a suite that needs a running service.**
- **A harness runs Playwright against the running apps, so it has no hermetic tier and declares none of the three.**
- **A harness's scripts name its Playwright projects and are its own,** and `docs/wiki/practices/monorepo/structure/apps/harness/contract.md` states what it declares instead.

## Packages Outside the Workspace Toolchain
- **Reach both root binaries by path rather than adding Prettier to that package's dependencies.**
- **Each of these scripts needs the path, unlike in a real workspace.**
- **These packages declare the formatting scripts and none of the lint surface, because they sit outside the ESLint fan-out.**

## A Script Names the Workspace Whose Script It Runs
- **A script runs a script its own manifest declares as `yarn <script>`, and any other manifest's script as `yarn workspace <workspace> <script>`, naming the workspace that declares it (the root's included, whose workspace name is `larder-monorepo`).**
- **A script never leaves Yarn to find another script by its name alone.**
- **The named form applies to a tooling command one workspace runs, such as `libs:check`; only a script every workspace declares identically reaches its command through a `bin`,** per `docs/wiki/practices/monorepo/structure/packages/tooling/contract.md`.

## A New Script Reaches Its Workspace Page
- **A script a package declares beyond the shared surface is named on that package's page under `docs/wiki/reference/workspaces/`, in the same change that adds it.**
- **The shared scripts are not repeated on that package's page; the page points at the glossary instead.**

Full rule: .rule-library/monorepo/structure/scripts.md
