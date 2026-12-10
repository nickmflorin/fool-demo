import { code } from '@tooling/lib/markdown';

import type { ClassificationCode } from '../classifications.mts';

import { ClassificationRegistry } from '../../model/github/reviews/classifications/index.mts';
import { Vocabulary } from '../../model/vocabulary/index.mts';
import { GeneratedPageId, GeneratedPages } from '../pages.mts';

const ClassificationsPage = GeneratedPages.get(GeneratedPageId.ReviewClassifications);

const ClassificationMeanings = {
  ai: 'Anything that governs how AI sessions, agents and skills operate or what they load',
  'ai.agents': 'Agent definitions, subagent dispatch, plugins, hooks and agent settings',
  'ai.context': 'The rule library, how rules are loaded, and what they cost a session',
  'ai.skills': 'Skill definitions, their names and their structure',
  architecture: 'How code is structured and where it sits',
  'architecture.boundaries': 'The boundaries between workspaces and between modules',
  'architecture.components': 'How components are designed and composed',
  'architecture.dependencies': 'Which dependencies code takes and which way they point',
  'architecture.modules': 'The depth and the interface of a module',
  'architecture.nestjs': 'Structure within the NestJS API',
  'architecture.placement': 'Where a declaration or a file is placed',
  'architecture.react-router': 'Structure within a React Router frontend',
  'architecture.server-first': 'Decisions kept on the service that owns the fact',
  'architecture.state': 'Where state lives and how it is derived',
  build: 'CI pipelines, tooling configuration and developer-experience concerns',
  'build.ci': 'CI pipelines and their jobs',
  'build.config': 'Tool configuration',
  'build.guardrails': 'Escape hatches and changes to the guardrail configuration',
  'build.versions': 'Dependency and toolchain versions',
  'build.workspace': 'Workspace manifests, layout and taxonomy',
  correctness: 'Code that behaves wrongly',
  'correctness.async': 'Asynchronous code, promises and concurrency',
  'correctness.contract': 'API surfaces and error codes',
  'correctness.data': 'Migrations, time and mutation',
  'correctness.errors': 'How errors are raised, handled and surfaced',
  'correctness.react': 'React effects, hooks and lifecycle',
  'correctness.typing': 'Types that admit a wrong value',
  'correctness.typing.exhaustiveness': 'Branching over a finite type that the compiler must check',
  documentation: 'Documentation that does not affect how anything operates',
  'documentation.bookkeeping':
    "A plan's or a journal entry's own bookkeeping: a ticked or unticked item, a landing note, a " +
    'status cell, a Files tree, or a rewording that changes no fact about the code or the design',
  'documentation.comments': 'Comments in source',
  'documentation.examples': 'Code examples in documentation',
  'documentation.jsdoc': 'JSDoc blocks',
  'documentation.placement': 'Where a document goes',
  'documentation.prose': 'How documentation prose is written',
  'documentation.structure': 'How a page is organized',
  'documentation.truth':
    "Whether a statement in documentation is true, never a plan's own bookkeeping, which is " +
    '`documentation.bookkeeping`',
  performance: 'A measurable cost in time, size or resources',
  'performance.bundle': 'The size of a shipped bundle',
  'performance.compute': 'Computation',
  'performance.network': 'Network requests and the order they run in',
  'performance.render': 'Rendering',
  process: 'Rules about sessions, commits and skill procedures',
  'process.commits': 'Commits and their messages',
  'process.session': 'How a session works',
  'process.skills': 'Skill procedures',
  security: 'Security problems',
  'security.auth': 'Authentication and authorization',
  'security.exposure': 'Server-only code or state reaching a client',
  'security.input': 'Trust boundaries and untrusted input',
  'security.secrets': 'Secrets',
  'security.supply-chain': 'Third-party packages and the supply chain',
  simplicity: 'Code harder to read than it needs to be, with no tangible consequence',
  'simplicity.complexity':
    'Deep nesting, long conditional chains and branching that could be flattened',
  'simplicity.consistency':
    'House conventions such as import style, destructuring and declaration form',
  'simplicity.economy': 'Unnecessary or aliased variables and needless calls',
  'simplicity.indirection': 'Wrappers that only forward, and roundabout logic',
  'simplicity.naming': 'Names',
  'simplicity.redundancy':
    'Checks a loose type makes necessary, dead branches and a fact declared twice',
  testing: 'Tests that are missing, wrong or weak',
  'testing.assertions': 'What a test asserts',
  'testing.scope': 'What a test covers',
  'testing.setup': 'Test setup and fixtures',
  'testing.structure': 'How a spec is organized',
  ux: 'What a user sees and does',
  'ux.accessibility': 'Landmarks and ARIA state',
  'ux.copy': 'User-facing text and localization',
  'ux.feedback': 'What a user is shown in answer to an action',
  'ux.layout': 'Layout',
} as const satisfies Record<ClassificationCode, string>;

/**
 * Defines the vocabulary of committed classification codes, rendered into the classification tree
 * region of the classifications page.
 */
export const ClassificationTreeVocabulary = Vocabulary.define({
  columns: [
    {
      field: 'band',
      format: ({ max, min }) => (min === max ? code(min) : `${code(min)} to ${code(max)}`),
      header: 'Band',
    },
    { field: 'mode', format: code, header: 'Mode' },
    {
      field: 'floor',
      format: floor => (floor === null ? 'None' : code(floor)),
      header: 'Floor',
    },
    {
      field: 'isDefaultExcluded',
      format: isDefaultExcluded => (isDefaultExcluded ? 'Yes' : 'No'),
      header: 'Excluded by default',
    },
  ],
  entries: ClassificationRegistry.committed.classifications.map(classification => ({
    band: classification.band,
    docs: { meaning: ClassificationMeanings[classification.code] },
    floor: classification.floor,
    id: classification.code,
    isDefaultExcluded: classification.isDefaultExcluded,
    mode: classification.mode,
  })),
  ids: Object.freeze(
    Object.fromEntries(
      ClassificationRegistry.committed.codes.map(
        (classificationCode): readonly [ClassificationCode, ClassificationCode] => [
          classificationCode,
          classificationCode,
        ],
      ),
    ),
  ),
  keyHeader: 'Code',
  meaningHeader: 'What it covers',
  page: GeneratedPageId.ReviewClassifications,
  region: ClassificationsPage.regions.classificationTree,
});
