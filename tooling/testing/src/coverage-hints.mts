const CoverageHint =
  /(\/\*\s*istanbul\s+ignore\s+(?:if|else|next|file)\b)((?:(?!\*\/)[\s\S])*?\*\/)/g;

/**
 * Marks every istanbul hint in a module as legal, so Vite's oxc transform keeps it.
 *
 * The oxc transform discards every comment except a legal one, and the coverage provider
 * instruments after that transform, so a hint written the way `escape-hatches.md` prescribes never
 * reaches the instrumenter and silently does nothing. A comment carrying `@preserve` is legal, and
 * istanbul only requires its text to open with `istanbul ignore`, so appending the marker satisfies
 * both.
 *
 * The oxc transform keeps a marked hint placed before a statement or a class member, and can still
 * drop one placed inside an expression or at an `else`.
 *
 * @param {string} code The module's source.
 *
 * @returns {string} The source with each hint marked, or the source unchanged where none is.
 */
export const withPreservedHints = (code: string): string =>
  code.replace(CoverageHint, (hint: string, opening: string, rest: string) =>
    hint.includes('@preserve') ? hint : `${opening} @preserve${rest}`,
  );

/**
 * Defines the transform a bundler plugin exposes, as much of it as a caller needs.
 */
export interface CoverageHintPlugin {
  readonly enforce: 'pre';
  readonly name: string;
  readonly transform: (code: string, id: string) => null | { code: string; map: null };
}

/**
 * Builds the Vite plugin that carries istanbul's ignore hints through Vite's oxc transform.
 *
 * Doing it in a plugin rather than in each comment keeps the house form intact at every site, and
 * keeps a hint from being inert because someone wrote it as documented.
 *
 * A hint sharing its line with code shifts the code after it right by the marker's width, so a
 * report cites a column on that line that is off by ten. Istanbul counts statements and branches
 * rather than columns, so thresholds and hit counts are unaffected and only that line's
 * highlighting drifts.
 *
 * @returns {CoverageHintPlugin} The plugin, for a Vitest config's `plugins` array.
 */
export const preserveCoverageHints = (): CoverageHintPlugin => ({
  enforce: 'pre',
  name: 'preserve-coverage-hints',
  transform: (code: string, id: string) => {
    if (!/\.[cm]?tsx?($|\?)/.test(id) || !code.includes('istanbul ignore')) {
      return null;
    }
    const preserved = withPreservedHints(code);
    return preserved === code ? null : { code: preserved, map: null };
  },
});
