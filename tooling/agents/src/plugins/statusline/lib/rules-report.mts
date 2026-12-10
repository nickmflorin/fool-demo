import type { RulesUsageFigures, RulesUsageTotals } from './rules-usage.mts';

const LocalRulePattern = /\.local\.|\/\.claude\/local\//u;
const ClaudeDirectoryPrefix = /^.*\/\.claude\/|^.*\/(?=\.rule-library\/)/u;
const CharactersPerToken = 4;

const RuleKinds = ['loaded', 'read'] as const;

type RuleKind = (typeof RuleKinds)[number];

const RuleOrigins = ['committed', 'local'] as const;

type RuleOrigin = (typeof RuleOrigins)[number];

const RuleTableTitles = {
  loaded: 'Loaded without a read',
  read: 'Read',
} as const satisfies Record<RuleKind, string>;

const RuleOriginMarks = {
  committed: '✓',
  local: 'local',
} as const satisfies Record<RuleOrigin, string>;

const RuleOriginSummaryNames = {
  committed: 'Committed',
  local: 'Local',
} as const satisfies Record<RuleOrigin, string>;

interface RuleFileOptions {
  readonly characters: number;
  readonly kind: RuleKind;
  readonly path: string;
}

interface RuleContextOptions {
  readonly files: RuleFiles;
  readonly label: null | string;
}

interface RuleContextsOptions {
  readonly primary: RuleContext;
  readonly subagents: readonly RuleContext[];
}

interface SummaryRowOptions {
  readonly isBold: boolean;
}

export class RuleFile {
  public readonly characters: number;
  public readonly kind: RuleKind;
  public readonly path: string;

  public get origin(): RuleOrigin {
    return LocalRulePattern.test(this.path) ? 'local' : 'committed';
  }

  public get tableRow(): string {
    const relativePath = this.path.replace(ClaudeDirectoryPrefix, '');
    const tokens = String(Math.trunc(this.characters / CharactersPerToken));
    return `| \`${relativePath}\` | ${tokens} | ${RuleOriginMarks[this.origin]} |`;
  }

  constructor({ characters, kind, path }: RuleFileOptions) {
    this.characters = characters;
    this.kind = kind;
    this.path = path;
  }

  public asLoaded(): RuleFile {
    return new RuleFile({ characters: this.characters, kind: 'loaded', path: this.path });
  }
}

export class RuleFiles {
  public readonly files: readonly RuleFile[];

  public get characters(): number {
    return this.files.reduce((sum, file) => sum + file.characters, 0);
  }

  public get count(): number {
    return this.files.length;
  }

  private get truncatedTokens(): string {
    return String(Math.trunc(this.characters / CharactersPerToken));
  }

  constructor(files: readonly RuleFile[]) {
    this.files = files;
  }

  public figures(): RulesUsageFigures {
    const loaded = this.ofKind('loaded');
    const read = this.ofKind('read');
    return {
      loadedFiles: loaded.count,
      loadedTokens: Math.trunc(loaded.characters / CharactersPerToken),
      readFiles: read.count,
      readTokens: Math.trunc(read.characters / CharactersPerToken),
    };
  }

  public ofKind(kind: RuleKind): RuleFiles {
    return new RuleFiles(this.files.filter(file => file.kind === kind));
  }

  public summaryRow(name: string, { isBold }: SummaryRowOptions): string {
    const loaded = this.ofKind('loaded');
    const read = this.ofKind('read');
    const loadedTokens = loaded.characters / CharactersPerToken;
    const readTokens = read.characters / CharactersPerToken;
    const cells = [
      loaded.count,
      loadedTokens,
      read.count,
      readTokens,
      loadedTokens + readTokens,
    ].map(cell => (isBold ? `**${String(Math.trunc(cell))}**` : String(Math.trunc(cell))));
    return `| ${isBold ? `**${name}**` : name} | ${cells.join(' | ')} |`;
  }

  public tableLines(kind: RuleKind): readonly string[] {
    const files = this.ofKind(kind);
    if (files.count === 0) {
      return [];
    }
    const committed = files.withOrigin('committed');
    const local = files.withOrigin('local');
    return [
      `### ${RuleTableTitles[kind]}`,
      '',
      '| Rule | Tokens | Committed |',
      '| ---- | -----: | :-------: |',
      ...files.files.map(file => file.tableRow),
      `| **Total (${String(files.count)} rules)** | **${files.truncatedTokens}** | |`,
      `| **Committed (${String(committed.count)} rules)** | **${committed.truncatedTokens}** | ✓ |`,
      `| **Local (${String(local.count)} rules)** | **${local.truncatedTokens}** | local |`,
      '',
    ];
  }

  public withOrigin(origin: RuleOrigin): RuleFiles {
    return new RuleFiles(this.files.filter(file => file.origin === origin));
  }
}

export class RuleContext {
  public readonly files: RuleFiles;
  public readonly label: null | string;

  public get summaryRow(): string {
    return this.files.summaryRow(this.label ?? 'Primary session', { isBold: false });
  }

  constructor({ files, label }: RuleContextOptions) {
    this.files = files;
    this.label = label;
  }

  public sectionLines(): readonly string[] {
    return [
      `## ${this.label === null ? 'Primary session' : `Subagent: ${this.label}`}`,
      '',
      ...RuleKinds.flatMap(kind => this.files.tableLines(kind)),
      ...(this.files.count === 0 ? ['No rule files.', ''] : []),
    ];
  }
}

export class RuleContexts {
  private readonly primary: RuleContext;
  private readonly subagents: readonly RuleContext[];

  private get allFiles(): RuleFiles {
    return new RuleFiles(this.contexts.flatMap(context => context.files.files));
  }

  private get contexts(): readonly RuleContext[] {
    return [this.primary, ...this.subagents];
  }

  private get distinctFiles(): RuleFiles {
    const distinct = new Map<string, RuleFile>();
    for (const file of this.allFiles.files) {
      const known = distinct.get(file.path);
      if (known === undefined) {
        distinct.set(file.path, file);
      } else if (file.kind === 'loaded') {
        distinct.set(file.path, known.asLoaded());
      }
    }
    return new RuleFiles([...distinct.values()]);
  }

  constructor({ primary, subagents }: RuleContextsOptions) {
    this.primary = primary;
    this.subagents = subagents;
  }

  public reportMarkdown(): string {
    return [
      '# Rules in this session',
      '',
      '## Summary',
      '',
      '| Context | Loaded | Loaded tokens | Read | Read tokens | Total tokens |',
      '| ------- | -----: | ------------: | ---: | ----------: | -----------: |',
      ...this.contexts.map(context => context.summaryRow),
      this.allFiles.summaryRow('Total (summed over contexts)', { isBold: true }),
      ...RuleOrigins.map(origin =>
        this.allFiles
          .withOrigin(origin)
          .summaryRow(RuleOriginSummaryNames[origin], { isBold: true }),
      ),
      '',
      ...this.contexts.flatMap(context => context.sectionLines()),
    ]
      .map(line => `${line}\n`)
      .join('');
  }

  public totals(): RulesUsageTotals {
    return {
      distinct: this.distinctFiles.figures(),
      primary: this.primary.files.figures(),
      subagents: this.subagents.length,
      summed: this.allFiles.figures(),
    };
  }
}
