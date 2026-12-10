/**
 * Defines the names of the rows the status line can show, each of which a user can hide.
 */
export const StatuslineRows = [
  'model',
  'checkout',
  'branch',
  'git',
  'pr',
  'activity',
  'rules',
  'decisions',
  'unsaved',
] as const;

/**
 * Defines the name of one row of the status line, which a user can hide by that name.
 */
export type StatuslineRow = (typeof StatuslineRows)[number];

/**
 * Defines the color scheme the status line is drawn for.
 */
export type StatuslineTheme = 'dark' | 'light';

/**
 * Defines the environment variables the status line's toggles are read from.
 */
export type StatuslineEnvironment = Readonly<Partial<Record<string, string>>>;

/**
 * Defines the name of the environment variable that turns the status line off.
 */
export const StatuslineEnabledVariable = 'STATUSLINE';

/**
 * Defines the name of the environment variable that lists, separated by commas, the rows to hide.
 */
export const StatuslineHideVariable = 'STATUSLINE_HIDE';

/**
 * Defines the name of the environment variable that selects the theme.
 */
export const StatuslineThemeVariable = 'STATUSLINE_THEME';

const DisabledValues = ['off', '0', 'false'] as const;

/**
 * Decides whether the status line is enabled, which rows it shows and which theme it is drawn for,
 * from a set of environment values.
 */
export class StatuslineToggles {
  public get theme(): StatuslineTheme {
    return this.values[StatuslineThemeVariable]?.trim().toLowerCase() === 'light'
      ? 'light'
      : 'dark';
  }

  private readonly values: StatuslineEnvironment;

  constructor(values: StatuslineEnvironment) {
    this.values = values;
  }

  public isEnabled(): boolean {
    const value = this.values[StatuslineEnabledVariable]?.trim().toLowerCase();
    return (
      value === undefined || !DisabledValues.includes(value as (typeof DisabledValues)[number])
    );
  }

  public shows(row: StatuslineRow): boolean {
    const hidden = (this.values[StatuslineHideVariable] ?? '')
      .split(',')
      .map(name => name.trim().toLowerCase());
    return !hidden.includes(row);
  }
}
