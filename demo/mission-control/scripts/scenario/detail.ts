import type { CiFailure, ReviewComment, Severity } from '../../src/events.ts';

/**
 * Where a change lives in the Larder repository, from words in its title.
 */
interface Subject {
  source: string;
  spec: string;
  workspace: string;
}

const Subjects: [RegExp, Subject][] = [
  [
    /ounce|gram/i,
    {
      source: 'packages/units/src/quantity.mts',
      spec: 'packages/units/tests/quantity.test.mts',
      workspace: '@larder/units',
    },
  ],
  [
    /money/i,
    {
      source: 'packages/units/src/money.mts',
      spec: 'packages/units/tests/money.test.mts',
      workspace: '@larder/units',
    },
  ],
  [
    /stock level in the api|api|endpoint|shopping/i,
    {
      source: 'services/api/src/handlers.mts',
      spec: 'services/api/tests/handlers.test.mts',
      workspace: 'api',
    },
  ],
  [
    /stock level/i,
    {
      source: 'packages/pantry/src/stock-level.mts',
      spec: 'packages/pantry/tests/stock-level.test.mts',
      workspace: '@larder/pantry',
    },
  ],
  [
    /expir/i,
    {
      source: 'packages/pantry/src/expiry.mts',
      spec: 'packages/pantry/tests/expiry.test.mts',
      workspace: '@larder/pantry',
    },
  ],
  [
    /low-stock|threshold|case size|restock|reorder/i,
    {
      source: 'packages/pantry/src/reorder.mts',
      spec: 'packages/pantry/tests/reorder.test.mts',
      workspace: '@larder/pantry',
    },
  ],
  [
    /barcode|search|pantry|digest/i,
    {
      source: 'packages/pantry/src/pantry.mts',
      spec: 'packages/pantry/tests/pantry.test.mts',
      workspace: '@larder/pantry',
    },
  ],
];

export const subjectOf = (title: string): Subject =>
  Subjects.find(([pattern]) => pattern.test(title))?.[1] ?? {
    source: 'packages/pantry/src/item.mts',
    spec: 'packages/pantry/tests/item.test.mts',
    workspace: '@larder/pantry',
  };

/**
 * A review comment's place and the code it is on, written for each finding the scenarios post.
 */
const Places: [RegExp, { excerpt: string[]; file?: string; line: number }][] = [
  [
    /off-by-one/,
    {
      excerpt: [
        'export const expiresWithin = (item: PantryItem, today: string, days: number): boolean =>',
        '  item.expiresOn !== undefined && item.expiresOn < addDays(today, days);',
      ],
      file: 'packages/pantry/src/expiry.mts',
      line: 8,
    },
  ],
  [
    /unsafe cast/,
    {
      excerpt: [
        'const parsed = JSON.parse(raw) as { expiresOn: Date };',
        'return parsed.expiresOn.toISOString().slice(0, 10);',
      ],
      file: 'packages/pantry/src/expiry.mts',
      line: 14,
    },
  ],
  [
    /boundary test is skipped/,
    {
      excerpt: ["it.skip('counts an item that expires on the last day of the window', () => {"],
      file: 'packages/pantry/tests/expiry.test.mts',
      line: 31,
    },
  ],
  [
    /formatMoney's public return type/,
    {
      excerpt: [
        'export const format = (value: Money): FormattedMoney => {',
        "  const sign = value.minor < 0 ? '-' : '';",
      ],
      file: 'packages/units/src/money.mts',
      line: 28,
    },
  ],
  [
    /threshold compares/,
    {
      excerpt: [
        'export const needsReorder = (item: PantryItem): boolean => compare(item.stock, item.threshold) < 0;',
      ],
      file: 'packages/pantry/src/reorder.mts',
      line: 5,
    },
  ],
  [
    /zero stock/,
    {
      excerpt: [
        "describe('reorderQuantityOf', () => {",
        "  it('orders up to twice the threshold', () => {",
      ],
      file: 'packages/pantry/tests/reorder.test.mts',
      line: 12,
    },
  ],
  [
    /empty pantry/,
    {
      excerpt: [
        'const items = pantry.items();',
        'const low = items.filter(needsReorder)[0]!.name;',
      ],
      file: 'services/api/src/handlers.mts',
      line: 22,
    },
  ],
  [
    /list order is unstable/,
    {
      excerpt: ['return json(200, items.map(serializeItem));'],
      file: 'services/api/src/handlers.mts',
      line: 31,
    },
  ],
  [
    /empty week/,
    {
      excerpt: ['const digest = buildDigest(items, week);', 'await send(digest);'],
      file: 'services/api/src/handlers.mts',
      line: 40,
    },
  ],
  [
    /days are not sorted/,
    {
      excerpt: ['const days = Object.keys(byDay);'],
      file: 'services/api/src/handlers.mts',
      line: 44,
    },
  ],
  [
    /0\.005 oz/,
    {
      excerpt: ['return Math.round(grams / GramsPerOunce * 100) / 100;'],
      file: 'packages/units/src/quantity.mts',
      line: 36,
    },
  ],
  [
    /divides by zero/,
    {
      excerpt: ['return Math.ceil(shortfall / item.caseSize) * item.caseSize;'],
      file: 'packages/pantry/src/reorder.mts',
      line: 14,
    },
  ],
  [
    /accented names/,
    {
      excerpt: ['items.filter((item) => item.name.toLowerCase().includes(query.toLowerCase()));'],
      file: 'packages/pantry/src/pantry.mts',
      line: 19,
    },
  ],
  [
    /preview and order disagree/,
    {
      excerpt: [
        'const preview = Math.floor(shortfall / item.caseSize);',
        'const order = Math.ceil(shortfall / item.caseSize);',
      ],
      file: 'packages/pantry/src/reorder.mts',
      line: 21,
    },
  ],
  [
    /failed lookup is cached/,
    {
      excerpt: ['cache.set(barcode, await lookup(barcode));'],
      file: 'packages/pantry/src/item.mts',
      line: 27,
    },
  ],
  [
    /stockLevelOf/,
    {
      excerpt: ['compare(item.stock, item.threshold) < 0'],
      file: 'packages/pantry/src/reorder.mts',
      line: 5,
    },
  ],
  [
    /threshold constant/,
    {
      excerpt: ["return level < 0.25 ? 'low' : 'ok';"],
      file: 'packages/pantry/src/stock.mts',
      line: 9,
    },
  ],
];

/**
 * The finding `text` as a comment on a file and line of the change titled `title`.
 */
export const commentFor = (
  id: string,
  title: string,
  severity: Severity,
  text: string,
  index: number,
): ReviewComment => {
  const place = Places.find(([pattern]) => pattern.test(text))?.[1];
  const subject = subjectOf(title);
  return {
    body: text.charAt(0).toUpperCase() + text.slice(1),
    excerpt: place?.excerpt ?? [],
    file: place?.file ?? subject.source,
    id,
    line: place?.line ?? 12 + index * 9,
    severity,
  };
};

/**
 * The typed failures a CI summary such as "1 failing spec, 1 lint error" stands for, in the change titled `title`.
 */
export const failuresFor = (
  detail: string,
  title: string,
): { failures: CiFailure[]; step: string }[] => {
  const subject = subjectOf(title);
  const out: { failures: CiFailure[]; step: string }[] = [];
  const specs = /(\d+) failing spec/.exec(detail);
  if (specs !== null) {
    const names = [
      ['flags stock at the threshold', 'true', 'false'],
      ['rounds a part case up to a whole one', '12', '11'],
    ];
    out.push({
      failures: Array.from({ length: Number(specs[1]) }, (_, index) => {
        const [name, expected, received] = names[index % names.length]!;
        return {
          expected: expected!,
          file: subject.spec,
          kind: 'test',
          message: `expected ${expected} to be ${received}`,
          name: name!,
          received: received!,
        };
      }),
      step: 'Tests',
    });
  }
  if (detail.includes('lint')) {
    out.push({
      failures: [
        {
          file: subject.source,
          kind: 'lint',
          line: 7,
          message: "'convert' is defined but never used",
          rule: '@typescript-eslint/no-unused-vars',
        },
      ],
      step: 'ESLint',
    });
  }
  if (detail.includes('type')) {
    out.push({
      failures: [
        {
          file: subject.source,
          kind: 'type',
          line: 11,
          message:
            "TS2345: Argument of type 'string' is not assignable to parameter of type 'Quantity'.",
        },
      ],
      step: 'Typecheck',
    });
  }
  if (out.length === 0) {
    out.push({ failures: [{ kind: 'error', message: detail }], step: 'Tests' });
  }
  return out;
};

/**
 * The steps of job `checks`, as `.github/workflows/ci.yml` declares them.
 */
export const CheckSteps = [
  'Check out the repository',
  'Set up Node and Yarn, and install',
  'Prettier',
  'ESLint',
  'CSpell',
  'Typecheck',
  'Tests',
];

/**
 * Seconds each step of `checks` takes, as a share of the job.
 */
export const StepShares = [0.04, 0.22, 0.06, 0.16, 0.05, 0.17, 0.3];

/**
 * What a passing step prints.
 */
export const passOutput = (step: string, specs: number, workspace: string): string[] => {
  switch (step) {
    case 'Check out the repository':
      return ['HEAD is now at the pushed commit'];
    case 'CSpell':
      return ['CSpell: Files checked: 214, Issues found: 0'];
    case 'ESLint':
      return [`${workspace}: 0 problems`];
    case 'Prettier':
      return ['All matched files use Prettier code style!'];
    case 'Set up Node and Yarn, and install':
      return ['➤ YN0000: · Done in 9s'];
    case 'Tests':
      return [`Test Files  ${Math.ceil(specs / 12)} passed`, `Tests  ${specs} passed`];
    case 'Typecheck':
      return ['tsc --noEmit: no errors'];
    default:
      return [];
  }
};
