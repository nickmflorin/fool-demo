import type { PrWorkflowConfig } from '@tooling/agents/public-surface-types/pr-workflow';

export default {
  afterPush: {
    ci: 'auto',
    conflicts: 'auto',
    feedback: { 'own-notes': 'ask', 'peer-review': 'never', 'self-review': 'ask' },
    stacked: { feedback: 'never', rebase: 'auto' },
  },
  review: {
    checks: {
      correctness: { effort: { code: 'high', prose: 'skipped' }, run: true, tests: 'all' },
      lenses: { mode: 'inline', run: true, tests: 'triggered' },
      rules: { run: true, tests: 'triggered' },
    },
    files: {
      deleted: {
        reviewed: [
          '.rule-library/**',
          '.claude/skills/**',
          '.claude/agents/**',
          '**/CLAUDE.md',
          '.claude/settings.json',
          '.mcp.json',
          '.husky/**',
          'checks.config.mts',
          'pr-workflow.config.mts',
          'tooling/agents/src/**/hooks/**',
          'tooling/agents/src/**/scripts/**',
        ],
      },
      formattingOnly: {
        exclude: [
          '**/*.py',
          '**/*.pyi',
          '**/*.yml',
          '**/*.yaml',
          '**/Makefile',
          '**/*.mk',
          '**/*.pug',
          '**/*.haml',
          '**/*.sass',
          '**/*.styl',
          '**/*.coffee',
          '**/*.sql',
        ],
      },
      prose: ['**/*.{md,mdx}'],
      tests: {
        match: [
          '**/*.test.*',
          '**/*.spec.*',
          '**/*.e2e-spec.*',
          '**/*.integration-spec.*',
          '**/tests/**',
        ],
        triggers: {
          integration: {
            paths: ['**/*.integration.test.*'],
          },
          'lint-suppression': {
            addedLines: [/eslint-disable/],
          },
          'type-coercion': {
            addedLines: [
              /^(?!\s*(?:import\b(?!\s*[.(])|export\s*(?:\*|\{|type\s*\{))).*\bas\s+(?:unknown|any|never|string|number|boolean|object|readonly|typeof|keyof|[A-Z{[(])/,
              /@ts-(expect-error|ignore|nocheck)/,
            ],
          },
          'weakened-test': {
            addedLines: [/\b(it|test|describe)\.(skip|todo)\b/],
          },
        },
      },
      unreviewable: [
        '**/generated/**',
        '**/*.generated.*',
        '**/*.gen.*',
        '.github/instructions/**',
        '.rule-cards/**',
        '.claude/rules/**',
        '.claude/skills/rule-cards-*/**',
        '**/*.lock',
        '**/package-lock.json',
        '**/__snapshots__/**',
        '**/*.snap',
        '**/*.{png,jpg,jpeg,gif,webp,avif,bmp,tiff,ico}',
        '**/*.{woff,woff2,ttf,otf,eot}',
        '**/*.{mp3,wav,ogg,flac,m4a}',
        '**/*.{mp4,mov,webm,mkv}',
        '**/*.{zip,gz,tgz,tar,7z}',
        '**/*.pdf',
        '**/*.splat',
        '**/*.ply',
        '**/*.onnx',
        '**/*.bin',
        '**/fixtures/**',
        '**/__fixtures__/**',
      ],
    },
    parallel: { maxSessions: 4, maxSubagents: 6, mode: 'auto' },
    presets: {
      /* A preset is a named selection of classification tags, applied with `--preset <name>`:
       
       substance: {
         include: ['security', 'correctness', 'architecture', 'build'],
         exclude: ['correctness.react'],
       }, */
      react: {
        include: [
          'correctness.react',
          'architecture.components',
          'architecture.state',
          'performance.render',
        ],
      },
    },
    refutation: false,
  },
} satisfies PrWorkflowConfig;
