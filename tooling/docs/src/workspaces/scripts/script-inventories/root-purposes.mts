/**
 * Defines what each root script that is not part of the shared lint and formatting vocabulary does,
 * keyed by the script's name.
 *
 * The shared scripts and their root forms are described by {@link SharedScriptPurposes}, so this
 * table holds only the scripts that exist at the root alone.
 */
export const RootScriptPurposes: Readonly<Record<string, string>> = {
  'agents:check':
    'Checks that every agent definition under `.claude/agents/` parses and declares valid tiers.',
  build:
    'Compiles the shared libraries in dependency order, ' +
    'then builds the other workspaces its `--exclude` flags leave in.',
  'ci:tooling':
    'Runs the lint, tests and typecheck of the tooling workspaces the branch reaches, as CI does.',
  'context-budget:compare':
    'Measures two checkouts and prints each figure that differs between them.',
  'context-budget:record': 'Measures what the rule corpus costs a session and writes the ledger.',
  'context-budget:report': 'Measures what the rule corpus costs a session and prints the figures.',
  dev:
    'Starts the workspaces its `--exclude` flags leave in, in development mode in parallel, ' +
    'after the library check.',
  'dictionary:audit': 'Names the dictionary entries that no longer cover anything.',
  'dictionary:check':
    'Checks that every project dictionary is sorted, deduplicated and one lowercase word per line.',
  'dictionary:fix': 'Rewrites every project dictionary sorted, deduplicated and lowercased.',
  'docs:axes:check':
    'Checks that every index page whose directory holds child modules names the axis they sit on.',
  'docs:boundaries:check':
    'Checks that every index page under `docs/` carries both boundary headings.',
  'docs:check-schedule': 'Regenerates the check schedule reference page from the check catalog.',
  'docs:check-schedule:check': 'Fails when the committed check schedule page is stale.',
  'docs:diagram:flows':
    'Regenerates the pull request, issue and milestone flow diagrams from flow.yaml.',
  'docs:examples:check':
    'Checks that every code example ruled in has a disallowed example answering it.',
  'docs:feedback-rubric': 'Regenerates the feedback rubric from the classification vocabularies.',
  'docs:feedback-rubric:check': 'Fails when the committed feedback rubric is stale.',
  'docs:hook-overrides':
    'Regenerates the hook overrides reference page from the override registry.',
  'docs:hook-overrides:check': 'Fails when the committed hook overrides page is stale.',
  'docs:hooks': 'Regenerates the hook registration tables from the settings and the agents.',
  'docs:hooks:check': 'Fails when the committed hook registration tables are stale.',
  'docs:index': 'Regenerates the codebase index from the manifests.',
  'docs:index:check': 'Fails when the committed codebase index is stale.',
  'docs:inventories': 'Regenerates the script tables of the monorepo reference pages.',
  'docs:inventories:check': 'Fails when a committed script table is stale.',
  'docs:layers': 'Regenerates the tooling layers graph from the tooling manifests.',
  'docs:layers:check': 'Fails when the committed tooling layers graph is stale.',
  'docs:links:check':
    'Checks that every link in the documentation resolves, heading anchors included.',
  'docs:paths:check':
    'Checks that every repository path the documentation names exists, and that every workspace ' +
    'name the wiki and the rule library cite is declared.',
  'docs:plugins-cli': 'Regenerates the improve plugin CLI reference page from its help output.',
  'docs:plugins-cli:check': 'Fails when the committed improve CLI reference page is stale.',
  'docs:plugins-index':
    'Regenerates the committed plugins table from the marketplace and plugin manifests.',
  'docs:plugins-index:check': 'Fails when the committed plugins table is stale.',
  'docs:references:check':
    'Checks that no tracked markdown file outside the engineering journal names an issue or ' +
    'pull request by number or link.',
  'docs:rule-scope': 'Regenerates the rule scope page from every workspace ESLint configuration.',
  'docs:rule-scope:check': 'Fails when the committed rule scope page is stale.',
  'docs:skills-index': 'Regenerates the committed skills table from each skill frontmatter.',
  'docs:skills-index:check': 'Fails when the committed skills table is stale.',
  'docs:structure:check':
    'Checks that no changed markdown section adds or worsens a section-structure finding.',
  'docs:touchpoints:check':
    'Checks that every file naming several workspaces has a row on the adding-a-workspace page.',
  'docs:trees:check': 'Checks the structure trees of documentation pages against the disk.',
  'docs:vocabulary':
    'Regenerates the review vocabulary tables from the feedback and classification constants.',
  'docs:vocabulary:check': 'Fails when a committed review vocabulary table is stale.',
  'eslint:rule-census':
    'Counts the findings of one ESLint rule in every workspace, by message and severity, ' +
    'each workspace in a process of its own.',
  'generated:marks:check':
    'Checks that .gitattributes marks linguist-generated every file a header or ' +
    'RegeneratedFiles names generated.',
  'jsdoc:changed': 'Checks every JSDoc block the branch changed against the shape its leaf takes.',
  'libs:check':
    'Checks that every compiled library a workspace depends on is built from its current sources.',
  'libs:compile':
    'Compiles the compiled shared libraries that are unbuilt or stale, in dependency order, with ' +
    'the full build.',
  'libs:compile:fast':
    'Compiles the compiled shared libraries that are unbuilt or stale, in dependency order, with ' +
    'the fast build.',
  'move:paths':
    'Moves files and folders with `git mv` and repoints the references the move breaks.',
  postinstall: 'Checks the Node version, installs the git hooks and seeds the worktree.',
  'rules:build': 'Generates the Copilot mirror of the rule library, and the local index links.',
  'rules:build:check': 'Fails when the committed Copilot mirror is stale.',
  'rules:bundle': 'Prints the rules that attach to a changed-file list, as one stream.',
  'rules:check': 'Checks the rule library, its index and its mirrors against each other.',
  'rules:cost': 'Lists every committed rule, largest first, with what it costs a session.',
  'rules:coverage':
    'Checks that each reader of a pull request review read every chunk file its plan assigns it ' +
    'whole, and records complete coverage in the review procedure log of the session.',
  'rules:diff:dismiss':
    'Dismisses a rule-diff finding until the file is committed, in the dismissal log kept apart ' +
    'from the verdict cache.',
  'rules:doc-debt':
    'Lists the declarations a context outside the prose audience touched whose JSDoc block may ' +
    'be stale, and with --clear removes the entries of an agent once the blocks are current.',
  'rules:governing':
    'Lists the rules a write to the named files can be held or advised on, and with --held the ' +
    'rules the gate holds a whole-file write on, and with --agent the rules for that agent type.',
  'rules:loading':
    'Measures how many rules sessions load over a date range, and with replay counts the rules a ' +
    'set of proposed gate changes would have held.',
  'rules:mirror-ceiling:check':
    'Checks that the Copilot mirrors a review of any one changed path loads fit a byte ceiling.',
  'rules:preserve': 'Lists what a rule lost against its version at a git ref.',
  'rules:reach:check':
    'Checks that every rule a file read attaches counts toward the context budget.',
  'rules:repin':
    'Sets a wiki page pin to the digest of its rule body, after the page is reconciled.',
  'rules:scaffold': 'Creates every face of a new rule, or reports the parity findings by rule.',
  'settings:check':
    'Holds the Claude settings files to the override registry and the hook grammar.',
  'spelling:check': 'Runs CSpell across the repository.',
  'spelling:check:cached': 'Runs CSpell with its content-addressed cache.',
  'spelling:suggest': 'Runs CSpell with candidate corrections beside each finding.',
  'split:branches': "Splits one branch into several through git's object store, checking none out.",
  'symlinks:check': 'Checks that every symlink in the working tree resolves.',
  test:
    'Runs the test script of the workspaces its `--exclude` flags leave in, in parallel, ' +
    'after the library check.',
  'test:cov':
    'Runs the coverage script of the workspaces its `--exclude` flags leave in, in parallel, ' +
    'after the library check.',
  typecheck:
    'Type checks the workspaces its `--exclude` flags leave in, in parallel, ' +
    'after the library check.',
  'typecheck:root': 'Type checks the configuration files that sit outside every workspace.',
  'workspaces:check':
    'Checks every workspace against the structure the practices pages state it carries.',
  'workspaces:globs:check':
    'Checks that each rule bound by the manifests binds exactly the workspaces its basis names.',
  'workspaces:table': 'Checks the sub-type table in the taxonomy rule and its wiki page.',
  'worktrees:prune':
    'Reports the worktrees whose branch has merged, and removes them when asked; ' +
    '`--discard-ignored` beside `--remove` also removes one holding ignored files ' +
    'nothing restores.',
  'worktrees:sync':
    "Levels every worktree's local corpus with the primary's, and carries an edited copy back.",
};
