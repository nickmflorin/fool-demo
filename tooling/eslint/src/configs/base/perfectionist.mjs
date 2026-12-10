import perfectionistPlugin from 'eslint-plugin-perfectionist';

/**
 * Defines the ordering for everything whose order carries no semantic meaning: object literals,
 * interface and type members, enums, union types and JSX props.
 *
 * The 'recommended-natural' preset is extended wholesale, and every rule in it is auto-fixable,
 * which is what makes this module a pure sweep and produces the "paste it in any order, hit save,
 * it lands sorted" behavior. Natural sort places 'item2' before 'item10', which is what a human
 * would do.
 *
 * The preset's defaults are overridden for five rules:
 *
 * 1. `perfectionist/sort-exports` Sorts a module's export statements. It is alphabetical rather
 *    than natural and case-insensitive, because an export list is read as a name index, where
 *    'Item10' next to 'Item2' costs nothing and case-sensitive order splits it into two runs.
 *    Partitioning by comment or blank line is off so one list sorts as one list.
 *
 * 2. `perfectionist/sort-imports` Sorts import statements. It is off because 'import-x/order' owns
 *    import ordering. That rule understands architectural layers, which this one does not, and two
 *    sorters on one target would fight forever.
 *
 * 3. `perfectionist/sort-maps` Sorts the entries of a `new Map([...])` literal. It is off because a
 *    Map iterates in insertion order, so the literal's order is observable rather than cosmetic.
 *
 * 4. `perfectionist/sort-modules` Sorts module-level declarations. It is rejected rather than
 *    deferred: declaration order is runtime-significant here, because Nest/GraphQL decorators
 *    evaluate referenced classes at import time and vi.mock hoisting pairs with its const mocks.
 *    Alphabetizing declarations therefore changes behavior, raising ReferenceErrors and leaving
 *    suites unable to load.
 *
 * 5. `perfectionist/sort-sets` Sorts the members of a `new Set([...])` literal. It is rejected
 *    rather than deferred for the same reason as sort-maps: a Set iterates in INSERTION order, so
 *    spreading it, running Array.from over it or iterating it all observe the literal's order.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  perfectionistPlugin.configs['recommended-natural'],
  {
    rules: {
      'perfectionist/sort-exports': [
        'error',
        {
          ignoreCase: true,
          order: 'asc',
          partitionByComment: false,
          partitionByNewLine: false,
          specialCharacters: 'keep',
          type: 'alphabetical',
        },
      ],
      'perfectionist/sort-imports': 'off',
      'perfectionist/sort-maps': 'off',
      'perfectionist/sort-modules': 'off',
      'perfectionist/sort-sets': 'off',
    },
  },
];
