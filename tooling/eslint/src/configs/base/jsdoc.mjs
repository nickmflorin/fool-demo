import jsdocPlugin from 'eslint-plugin-jsdoc';

/**
 * Defines the legacy tag vocabulary, disabled wholesale so a documentation block cannot accrete tag
 * soup. The vocabulary is closed deliberately: an open tag set is only useful if every block uses
 * the same handful of tags the same way, which is what makes the layer predictable enough to
 * generate against rather than merely present.
 */
const DisabledLegacyTags = Object.fromEntries(
  [
    'access',
    'alias',
    'async',
    'augments',
    'author',
    'borrows',
    'callback',
    'class',
    'classdesc',
    'constant',
    'constructs',
    'copyright',
    'description',
    'event',
    'exports',
    'external',
    'file',
    'fires',
    'function',
    'generator',
    'global',
    'hideconstructor',
    'ignore',
    'implements',
    'inheritdoc',
    'inner',
    'instance',
    'interface',
    'kind',
    'lends',
    'license',
    'listens',
    'member',
    'memberof',
    'memberof!',
    'mixes',
    'mixin',
    'module',
    'name',
    'namespace',
    'override',
    'package',
    'private',
    'protected',
    'public',
    'readonly',
    'requires',
    'since',
    'static',
    'summary',
    'this',
    'todo',
    'tutorial',
    'variation',
    'version',
    'yields',
  ].map(tag => [tag, false]),
);

/**
 * Defines the shape of documentation comments, wherever they appear. Presence stays a judgment call
 * and nothing here ever requires a block; everything about a block that exists is enforced,
 * including that it spans several lines, with an inline `@type` cast as the one exception.
 *
 * Types do appear in these comments, which is deliberate rather than an oversight in a TypeScript
 * codebase: a block is read in two places the annotations do not reach identically, editor hover
 * and agent context, and an explicit brace-wrapped type is unambiguous in both.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  {
    plugins: {
      jsdoc: jsdocPlugin,
    },
    rules: {
      'jsdoc/check-alignment': 'error',
      'jsdoc/check-line-alignment': [
        'error',
        'never',
        { customSpacings: { postDelimiter: 1, postTag: 1, postType: 1 }, wrapIndent: '  ' },
      ],
      'jsdoc/check-tag-names': ['error', { enableFixer: true }],
      'jsdoc/empty-tags': 'error',
      /* Rejects a description that restates the name it sits above, which AI-written documentation
         defaults to. */
      'jsdoc/informative-docs': 'error',
      'jsdoc/lines-before-block': ['error', { checkBlockStarts: true, lines: 0 }],
      'jsdoc/match-description': [
        'error',
        {
          mainDescription: {
            match: /^\n?([A-Z`\d_][\s\S]*[.?!`]\s*)?$/.toString(),
            message: 'The description must begin with a capital letter and end with a period.',
          },
          tags: {
            deprecated: true,
            param: true,
            property: true,
            returns: true,
            throws: true,
          },
        },
      ],
      'jsdoc/multiline-blocks': [
        'error',
        {
          noFinalLineText: true,
          noMultilineBlocks: false,
          noSingleLineBlocks: true,
          noZeroLineText: true,
          singleLineTags: ['type'],
        },
      ],
      'jsdoc/no-blank-blocks': ['error', { enableFixer: true }],
      'jsdoc/no-multi-asterisks': [
        'error',
        { allowWhitespace: false, preventAtEnd: true, preventAtMiddleLines: true },
      ],
      /* The description lives in the block body, never in a '@description' tag, so tooling and
         readers always find it in one place. */
      'jsdoc/require-description': ['error', { descriptionStyle: 'body' }],
      'jsdoc/require-hyphen-before-param-description': ['error', 'never'],
      'jsdoc/require-param-type': ['error', { contexts: ['any'] }],
      'jsdoc/require-property-type': 'error',
      'jsdoc/require-returns-type': ['error', { contexts: ['any'] }],
      'jsdoc/sort-tags': [
        'error',
        {
          linesBetween: 1,
          /* The rule `tag-lines` below requires one blank line after every `@example`, and this
             rule's intra-group spacing check would otherwise report that same line as unexpected
             whitespace between two tags of one group, so the two fixers undo each other. The
             exception is what lets consecutive examples separate as the format rule requires. */
          tagExceptions: { example: 1 },
          /* The tag `see` leads because a citation is read as part of the description it qualifies
             rather than as a structural tag, and `template` follows the declaration-level tags
             because a type parameter is declared before the value parameters that use it. The rule
             sorts every tag it is given and offers no per-tag exemption, so a `@see` written lower
             in a block (inside a parameter's description, say) is hoisted here rather than left
             where it was written. */
          tagSequence: [
            { tags: ['see'] },
            { tags: ['type', 'typedef'] },
            { tags: ['template'] },
            { tags: ['param'] },
            { tags: ['property'] },
            { tags: ['example'] },
            { tags: ['throws'] },
            { tags: ['returns'] },
            { tags: ['deprecated'] },
          ],
        },
      ],
      'jsdoc/tag-lines': [
        'error',
        'any',
        {
          applyToEndTag: false,
          endLines: 0,
          startLines: 1,
          tags: { example: { count: 1, lines: 'always' } },
        },
      ],
    },
    settings: {
      jsdoc: {
        tagNamePreference: DisabledLegacyTags,
      },
    },
  },
];
