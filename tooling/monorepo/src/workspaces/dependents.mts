export const ExclusionMark = '!';

/**
 * Defines the fields an entry may select by, each spelled as the prefix of a selector, such as
 * `subtype:reusable`. An entry with no such prefix names a workspace.
 */
export const DependentSelector = Object.freeze({
  Subtype: 'subtype',
  Type: 'type',
} as const);

/**
 * Defines one field a selector entry matches a workspace by.
 */
export type DependentSelector = (typeof DependentSelector)[keyof typeof DependentSelector];

/**
 * Defines what an entry matches a workspace by: its name, or the field its selector names.
 */
export type DependentEntryKind = 'name' | DependentSelector;

export interface DependentEntry {
  /**
   * Whether the entry removes what it selects rather than adding it.
   */
  readonly exclude: boolean;
  readonly kind: DependentEntryKind;
  /**
   * The name, type or sub-type the entry matches.
   */
  readonly value: string;
}

/**
 * Defines a workspace as an entry matches it.
 */
export interface SelectableWorkspace {
  readonly name: string;
  /**
   * The sub-type its manifest declares, or null where it declares none.
   */
  readonly subtype: null | string;
  /**
   * The type its manifest declares, or null where it declares none.
   */
  readonly type: null | string;
}

const Selectors = Object.values(DependentSelector);

/**
 * Narrows a manifest's `workspace.dependents` to a list of entries the resolver can read.
 */
export const isDependentsList = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every(entry => typeof entry === 'string');

/**
 * Parses one entry of a `workspace.dependents` list.
 *
 * @param {string} entry The entry, as the manifest spells it.
 */
export const parseDependentEntry = (entry: string): DependentEntry => {
  const exclude = entry.startsWith(ExclusionMark);
  const body = exclude ? entry.slice(ExclusionMark.length) : entry;
  const kind = Selectors.find(selector => body.startsWith(`${selector}:`));
  return kind === undefined
    ? { exclude, kind: 'name', value: body }
    : { exclude, kind, value: body.slice(kind.length + 1) };
};

/**
 * Defines what an entry selects a workspace by, apart from whether the entry adds or removes it.
 */
export type DependentSelection = Pick<DependentEntry, 'kind' | 'value'>;

/**
 * Reports whether a selection matches a workspace by the name, type or sub-type its kind names.
 */
export const selectsWorkspace = (
  selection: DependentSelection,
  workspace: SelectableWorkspace,
): boolean => workspace[selection.kind] === selection.value;

/**
 * Renders a selection as an entry of a `workspace.dependents` list spells it.
 */
export const dependentSelectionText = (selection: DependentSelection): string => {
  switch (selection.kind) {
    case DependentSelector.Subtype:
    case DependentSelector.Type:
      return `${selection.kind}:${selection.value}`;
    case 'name':
      return selection.value;
  }
};

/**
 * Resolves the workspaces a `workspace.dependents` list admits: every workspace an entry selects,
 * less every workspace an exclusion selects, and never the listing workspace itself.
 *
 * @param {string} listing The name of the workspace declaring the list.
 * @param {readonly string[]} dependents The list, as the manifest spells it.
 * @param {readonly SelectableWorkspace[]} workspaces Every declared workspace, the root excluded.
 *
 * @returns {string[]} The names of the admitted workspaces, in the order the workspaces are given.
 */
export const admittedDependentsOf = (
  listing: string,
  dependents: readonly string[],
  workspaces: readonly SelectableWorkspace[],
): string[] => {
  const entries = dependents.map(parseDependentEntry);
  const included = entries.filter(entry => !entry.exclude);
  const excluded = entries.filter(entry => entry.exclude);
  return workspaces
    .filter(
      workspace =>
        workspace.name !== listing &&
        included.some(entry => selectsWorkspace(entry, workspace)) &&
        !excluded.some(entry => selectsWorkspace(entry, workspace)),
    )
    .map(workspace => workspace.name);
};

/**
 * Lists the entries of a `workspace.dependents` list that select no workspace at all.
 *
 * @param {readonly string[]} dependents The list, as the manifest spells it.
 * @param {readonly SelectableWorkspace[]} workspaces Every declared workspace, the root excluded.
 *
 * @returns {string[]} Each entry naming or selecting nothing, in list order.
 */
export const unmatchedDependentsOf = (
  dependents: readonly string[],
  workspaces: readonly SelectableWorkspace[],
): string[] =>
  dependents.filter(entry => {
    const parsed = parseDependentEntry(entry);
    return !workspaces.some(workspace => selectsWorkspace(parsed, workspace));
  });

/**
 * Renders a `workspace.dependents` list for a report, as the manifest spells it.
 *
 * @returns {string} The entries, comma-separated, or `no workspace` where the list is empty.
 */
export const dependentsText = (dependents: readonly string[]): string =>
  dependents.length === 0 ? 'no workspace' : dependents.join(', ');
