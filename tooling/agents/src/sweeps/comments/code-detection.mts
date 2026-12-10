const StrongCodePatterns: readonly RegExp[] = [
  /^(import|export)\s+(\{|\*|type\s|default\s|const\s|function\s|class\s|[\w$]+\s*(,|from\s))/,
  /^(const|let|var)\s+[\w${[\]\s,]+\s*(:[^=]+)?=\s*\S/,
  /^return\b.*;$/,
  /^(if|for|while|switch)\s*\(.*\)\s*\{?$/,
  /^\}\s*(else\b.*|catch\b.*|finally\b.*)?[{;,)]?$/,
  /^<\/?[A-Z][\w.]*(\s[^>]*)?\/?>$/,
  /^(await\s+)?[\w$.]+\(.*\);$/,
  /^function\s*\*?\s*[\w$]*\s*\(.*\)\s*\{$/,
  /^[\w$.[\]]+\s*=\s*.+;$/,
  /=>\s*\{$/,
];

const HashStrongPatterns: readonly RegExp[] = [
  /^-?\s*[a-z_][\w.-]*:(\s+\S.*)?$/,
  /^[a-z_][\w.-]*\s*=\s*\S/,
  /^\[[\w.-]+\]$/,
];

const IgnoreStrongPatterns: readonly RegExp[] = [/^!?[\w./*-]*[/*.][\w./*-]*$/];

const LooseCodePatterns: readonly RegExp[] = [/[;{}]\s*$/, /^[\w$.]+\s*[=(]/];

const strongPatternsFor = (lang: string): readonly RegExp[] => {
  if (lang === 'yaml' || lang === 'toml') {
    return [...StrongCodePatterns, ...HashStrongPatterns];
  }
  return lang === 'ignore' ? [...StrongCodePatterns, ...IgnoreStrongPatterns] : StrongCodePatterns;
};

/**
 * Judges whether the lines read as code in the given language: at least one strongly code-shaped
 * row, and half or more of the rows code-shaped.
 */
export const looksLikeCode = (lines: readonly string[], lang: string): boolean => {
  const rows = lines.map(line => line.trim()).filter(Boolean);
  if (rows.length === 0) {
    return false;
  }
  const strongPatterns = strongPatternsFor(lang);
  let strong = 0;
  let loose = 0;
  for (const row of rows) {
    const isStrong = strongPatterns.some(pattern => pattern.test(row));
    if (isStrong) {
      strong++;
    }
    if (isStrong || LooseCodePatterns.some(pattern => pattern.test(row))) {
      loose++;
    }
  }
  return strong >= 1 && loose * 2 >= rows.length;
};
