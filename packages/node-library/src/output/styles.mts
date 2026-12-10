import { styleText } from 'node:util';

/**
 * Defines the semantic roles the CLI colors text by.
 *
 * A call site names the meaning rather than the color, so the palette is decided in one place and a
 * change to it cannot be applied inconsistently.
 */
export type StyleRole = 'emphasis' | 'error' | 'heading' | 'muted' | 'success' | 'warning';

/**
 * Defines the roles that carry an icon.
 *
 * An icon marks how a run went, so only the three outcome roles carry one: the presentational roles
 * have no result to report.
 */
export type IconRole = Extract<StyleRole, 'error' | 'success' | 'warning'>;

type StyleFormat = Parameters<typeof styleText>[0];

const RoleFormats = {
  emphasis: 'bold',
  error: 'red',
  heading: ['bold', 'cyan'],
  muted: 'gray',
  success: 'green',
  warning: 'yellow',
} as const satisfies Record<StyleRole, StyleFormat>;

/**
 * Defines the icon each {@link IconRole} prefixes its line with.
 *
 * The object is keyed by {@link IconRole} rather than by {@link StyleRole}, so adding an outcome
 * role is a compile error on this constant rather than a line that silently loses its marker.
 */
export const RoleIcons = {
  error: '❌',
  success: '✅',
  warning: '⚠️',
} as const satisfies Record<IconRole, string>;

/**
 * Narrows a role to one of the three that carry an icon.
 */
export const isIconRole = (role: StyleRole): role is IconRole => role in RoleIcons;

/**
 * Styles text for one of the CLI's {@link StyleRole semantic roles}.
 *
 * The function accepts text rather than an arbitrary value, because rendering is a separate
 * decision from coloring, and a `String()` call inside the function would quietly turn an object
 * into `[object Object]` at the one point where the caller can no longer tell that it did.
 */
export const styled = (role: StyleRole, text: string): string => styleText(RoleFormats[role], text);
