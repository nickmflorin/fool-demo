import ts from 'typescript';
import type { ChangeRole } from '@tooling/testing/suite-files/roles';
import { roleOf } from '@tooling/testing/suite-files/roles';

import type { Detector, ScannedText } from './types.mts';
import type { TextGatedRule } from '../../../../config/rules.mts';

import {
  isJsxPath,
  isMarkdownPath,
  isScriptPath,
  isStylesheetPath,
  isTypeScriptPath,
} from '../../../../config/extensions.mts';
import { Paths } from '../../../../config/paths.mts';
import { RuleId } from '../../../../config/rules.mts';
import { sourceFileOf } from '../../../../source/statements.mts';

import { manifestGate } from './manifest.mts';

const hasClassListConstant = (code: string): boolean =>
  /^\s*(?:export\s+)?const\s+[\w$]+\s*(?::\s*string\s*)?=\s*(?:['"`]|(?:cn|cva|clsx)\()|=\s*(?:cn|cva|clsx)\(/m.test(
    code,
  );

const hasStylesheetComment = (text: string): boolean => /\/\*|(?<!:)\/\//.test(text);

const ToolingSourcePath = /^tooling\/(?:agents|docs|github|monorepo)\/src\//;

const ToolingConfigPath = /\/config\/|\.config\.[cm]?[jt]s$/;

/**
 * Defines a parameter or a destructured binding typed as one of the repository's model classes or
 * interfaces.
 *
 * The name alternation lists the model classes and interfaces `tooling/monorepo/src/model/`
 * exports, so a model class added there has to be added here by hand, or a write taking it escapes
 * the gate.
 */
const ModelParameter =
  /(?:[(,]\s*[\w$]+\??|\})\s*:\s*(?:Readonly<\s*|Pick<\s*|readonly\s+)?(?:I?(?:Workspace|Repository|AgentDefinition|LibraryRule|Skill|SkillMetadata(?:File)?|ClaudeHook|HookRegistration|ClaudeSettings(?:File)?|RuleFile|RuleFrontMatter|RuleAttachment|RepoPath|Tsconfig|CheckoutLocator|(?:Root|Workspace)?PackageJson[\w$]*)\b|[A-Z][\w$]*(?:Definition|Model)\b)/;

const HookDeclaration = /\b(?:const|let|var|function)\s+use[A-Z]|\bexport\s*\{[^}]*\buse[A-Z]/;

const StateSetterCall = /\bset[A-Z][\w$]*\s*\(|\bdispatch\s*\(|\buse(?:State|Reducer)\b/;

const ContextPublisher = /\bcreateContext\b|Context\b[^>]*?\bvalue\s*=|\.Provider\b/;

const NonPrimitiveDefault =
  /[{,([]\s*[\w$]+\s*(?::[^\n]*?)?(?<![!<>=])=(?![=>])\s*(?!-?\d|['"`]|(?:true|false|null|undefined)\b)[^\s,)}\]]/;

const BrowserOnlyConstruct =
  /\b(?:window|document|navigator|localStorage|sessionStorage|matchMedia|requestAnimationFrame|IntersectionObserver|ResizeObserver|MutationObserver)\b|\bsuppressHydrationWarning\b|\bClientOnly\b|\buse(?:Hydrated|IsClient|IsMounted)\b|\.client(?:\.tsx?)?['"]/;

const ModuleMutableState =
  /^(?:export\s+)?(?:let|var)\s|^(?:export\s+)?const\s[^\n]*\bnew\s+(?:Map|Set|WeakMap|WeakSet)\b/m;

const ClassDeclaration = /\bclass\s+[\w$]/;

const RecordTable = /\bRecord\s*</;

const GraphqlClientCall =
  /\b(?:queries|mutations|query|mutate|__unsafeQuery__|__unsafeMutate__|graphql|ApiGqlClient)\b/;

const GraphqlFragment = /\bfragment\b|\breadFragment\b|\bFragmentOf\b|@_unmask\b/;

const RestClientRead =
  /\.\s*(?:get|post|put|delete)\s*[<(]|\bjson\s*:|\bApiRestClient\b|(?:result|Result)\??\.data\b|\bdata\b[^{}]*\}\s*=\s*[\w$]*(?:result|Result)\b|\bdata\s+as\b/;

const hasProse = ({ code, repoPath, text }: ScannedText): boolean =>
  isMarkdownPath(repoPath) ||
  (isScriptPath(repoPath) && /\/\/|\/\*/.test(code)) ||
  (/\.(?:py|ya?ml)$/.test(repoPath) && /(?:^|\s)#|"""|'''/m.test(text));

/**
 * Defines the length past which a string literal on one line exercises the strings rule.
 *
 * The rule bites at the 100-character line, and a literal reaches it with its indentation, its
 * quotes and whatever precedes it on the line; seventy is where a literal starts to need the wrap
 * without the gate firing on every short string a file carries.
 */
const LongStringLength = 70;

const hasLongString = (text: string): boolean =>
  new RegExp(`(['"\`])[^'"\`\\n]{${String(LongStringLength)},}\\1`).test(text);

const hasStringConstruct = (text: string): boolean =>
  hasLongString(text) ||
  /['"`]\s*\+|\+\s*['"`]/.test(text) ||
  text.includes('’') ||
  /\\\r?$/m.test(text) ||
  /&&\s*['"`]/.test(text);

const declaresComponent = ({ repoPath, syntax }: ScannedText): boolean =>
  repoPath.endsWith('.tsx') &&
  /^\s*(?:export\s+(?:default\s+)?)?(?:(?:async\s+)?function\s+[A-Z][\w$]*\s*[(<]|const\s+[A-Z][\w$]*\s*(?::\s*[\w$.]*FC\b|=\s*(?:\(|<|async\b|memo\b|forwardRef\b)))/m.test(
    syntax,
  );

/**
 * Builds the gate for a rule about a React construct: a script or markup file that carries the
 * construct. The rule's own `paths` pick the files, and a gate narrower than they are would turn a
 * rule that was held into a silent skip.
 *
 * Each pattern over-matches on purpose. A gate that misses a write the rule governs is a silent
 * skip, and one that matches a write it does not govern costs one read per session.
 */
const reactGate =
  (construct: RegExp): Detector =>
  ({ repoPath, text }) =>
    isScriptPath(repoPath) && construct.test(text);

const ListedSetConstruct =
  /\benum\b|Object\.freeze|\bas\s+const\b|\bnew\s+Set\b|\bSet<|\bfrozenset\b|\biota\b|\bIntEnum\b|\bEnum\b|\bHashSet\b|\bBTreeSet\b|\[\s*['"][^'"\n]*['"]\s*,|\[\]string\s*\{/;

const StringLiteralSource = String.raw`(?:'[^'\n]*'|"[^"\n]*")`;

const StringLiteralUnionSource =
  String.raw`${StringLiteralSource}\s*\|\s*${StringLiteralSource}|` +
  String.raw`^[ \t]*\|\s*${StringLiteralSource}`;

const ObjectMemberUnionSource = String.raw`\}\s*\|\s*\{|^[ \t]*\|\s*\{`;

/**
 * Defines what declares a set of identifiers, in any language the set-naming rules reach: an enum,
 * a frozen object, a constant tuple, a set type, a list of string literals, or a union of string
 * literals or of object types; a list or a union of literals is the case the rules exist to
 * correct.
 */
const IdentifierSetConstruct = new RegExp(
  `${ListedSetConstruct.source}|${StringLiteralUnionSource}|${ObjectMemberUnionSource}`,
  'm',
);

/**
 * Defines a constant bound to a member of another declaration, the alias the enum-aliases rule
 * governs.
 */
const MemberAlias = /=\s*[A-Z][\w$]*\.[A-Z][\w$]*\s*[;,\n]/;

const specGate =
  (construct: RegExp): Detector =>
  ({ repoPath, text }) =>
    roleOf(repoPath) === 'spec' && construct.test(text);

/**
 * Defines which suite-file roles are specs, so a role added to `ChangeRole` fails the type check
 * until it is classified here.
 */
const IsSpecRole = {
  other: false,
  snapshot: false,
  source: false,
  spec: true,
  'suite-input': false,
  'test-support': false,
} as const satisfies Record<ChangeRole, boolean>;

const ErrorConstruct = /\bthrow\b|\b[\w$]*Error\b/;

const InformalComment = /\/\/|\/\*(?!\*)/;

const InspectionCall = /\bconsole\s*\.\s*\w+\s*\(|\bdebugger\b|\blogger\s*\.\s*debug\s*\(/;

const EnvFile = /(?:^|\/)\.env(?:\.[\w-]+)?$/;

const FrontMatterBlock = /^---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$)/;

const frontMatterOf = (text: string): string | undefined => FrontMatterBlock.exec(text)?.[0];

/**
 * Reports whether a write to a markdown file under `.claude/agents/` creates the file, leaves it
 * with no frontmatter, or changes its frontmatter block in any byte.
 *
 * The test holds the write wherever it cannot show the frontmatter unchanged, because a missed
 * change lets the write skip the rule silently, while a false match costs one read.
 */
const changesFrontMatter = ({ before, repoPath, text }: ScannedText): boolean => {
  const after = frontMatterOf(text);
  return (
    isMarkdownPath(repoPath) &&
    Paths.agents.contains(repoPath) &&
    (before === undefined || after === undefined || frontMatterOf(before) !== after)
  );
};

/**
 * Defines the shape of a live credential: a provider key prefix, a private key block, or a key,
 * secret, token or password assigned a quoted literal of eight or more characters.
 */
const CredentialShape =
  // cspell:disable-next-line
  /\b(?:sk|pk|rk)_(?:live|test)_\w{8,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b|\bgh[opsu]_[A-Za-z0-9]{20,}|\bxox[abpr]-[\w-]{10,}|(?:api[_-]?key|secret|token|password)\s*[:=]\s*['"][^'"\s]{8,}['"]/i;

const EscapeDirective =
  /eslint-(?:disable|enable)|@ts-(?:expect-error|ignore|nocheck)|istanbul\s+ignore|c8\s+ignore|v8\s+ignore/;

const ScriptComment = /\/\/|\/\*/;

const HashCommentPath = /\.(?:py|ya?ml|toml|sh)$|(?:^|\/)Dockerfile$/;

const MarkdownComment = /<!--|\]:\s*(?:#|<>)|\{\s*\/\*|^[ \t]*(?:```|~~~)|\bcomments?\b/im;

const AnyCommentToken = /\/\/|\/\*|--|#|<!--/;

const writesComment = ({ repoPath, text }: ScannedText): boolean => {
  if (isScriptPath(repoPath) || isStylesheetPath(repoPath)) {
    return ScriptComment.test(text);
  }
  if (HashCommentPath.test(repoPath)) {
    return text.includes('#');
  }
  if (isMarkdownPath(repoPath)) {
    return MarkdownComment.test(text);
  }
  return AnyCommentToken.test(text);
};

const ContentDictionaryPath = /\.content\.[cm]?[jt]sx?$/;

const MenuItemToken = /Menu[\w$]*Item|MenuItems|SubTrigger|ContextMenu|Menubar|\bmenuitem/i;

const ToolingLayersPath = /(?:^|\/)tooling\/|eslint\.config|vitest\.config|yarn\.config/;

const ToolingFolderPath = /(?:^|\/)tooling\//;

const ToolingLayersConstruct =
  /\bfrom\s*['"`]|\bimport\s*['"`(]|\brequire\s*\(|\b(?:git|gh)\b|\b(?:exec|execFile|execFileSync|execSync|execa|execaSync|fork|spawn|spawnSync)\s*\(|"(?:dependents|dependencies|devDependencies|workspace)"\s*:|\b(?:ToolchainPackages|ToolingProductPackages|RootConfigPackages|RootConfigTypeSurfaces|BootstrapEdges)\b/;

/**
 * Defines the test each rule gated on the text holds a write by. Most are a rule about a construct
 * a pattern can find, so a write that carries or changes the construct is held on the rule.
 *
 * Every entry is built from its rule's construct and holds a write wherever it cannot rule the
 * construct out, because a gate that misses a write its rule governs skips the rule silently, while
 * one that holds a write the rule does not govern costs one read. A rule whose detector cannot be
 * shown never to miss a write it governs has no entry, and stays held on its `paths`.
 *
 * The two button patterns match whole words and the navigation and fetcher states rather than
 * `Loader` or `.state`, which every route file carries, so an unbounded match would hold every
 * route file on the button rules.
 */
export const TextDetectors = {
  [RuleId.AgentFrontmatter]: changesFrontMatter,
  [RuleId.AssertionStyle]: specGate(/\bexpect\b|\bassert\b/),
  [RuleId.AsyncConcurrency]: ({ repoPath, text }) =>
    isScriptPath(repoPath) && /\basync\b|\bawait\b|\bPromise\b|\.then\s*\(/.test(text),
  [RuleId.BarrelImports]: reactGate(/\bfrom\s+['"]|\bimport\s*\(/),
  [RuleId.Barrels]: ({ code }) => /^export\s+\*\s+from\b/m.test(code),
  [RuleId.BooleanSwitchStatements]: ({ repoPath, syntax }) =>
    (isTypeScriptPath(repoPath) || isMarkdownPath(repoPath)) && /\bswitch\b/.test(syntax),
  [RuleId.BrowserBundleImports]: ({ repoPath, text }) =>
    repoPath.includes('/app/') && /\bfrom\s+['"]|\bimport\s*\(/.test(text),
  [RuleId.BundleSplitting]: ({ repoPath, syntax }) =>
    (repoPath.endsWith('.tsx') || repoPath.includes('/routes/')) &&
    /\blazy\s*\(|\bimport\s*\(/.test(syntax),
  [RuleId.ButtonIcons]: reactGate(/\bButton\b|<button\b|IconButton|ButtonIcon/),
  [RuleId.ButtonLoadingTrigger]: reactGate(
    /\bisLoading\b|\bisPending\b|\bisSubmitting\b|\bformData\b|\buseNavigation\b|\buseFetcher\b|\b(?:navigation|fetcher)\.state\b/,
  ),
  [RuleId.ButtonSizeWhenLoading]: reactGate(/\bisLoading\b|aria-busy|\b\w*Spinner\b|\bLoader2?\b/),
  [RuleId.CiSuperset]: manifestGate(['scripts']),
  [RuleId.ClassName]: reactGate(/\bclassName\b|\b(?:cn|clsx|cva|twMerge)\s*\(/),
  [RuleId.ClassNameAbstraction]: ({ code, repoPath }) =>
    isJsxPath(repoPath) && hasClassListConstant(code),
  [RuleId.ClientOnlyComponents]: reactGate(BrowserOnlyConstruct),
  [RuleId.CodeBlocks]: ({ repoPath, text }) => isMarkdownPath(repoPath) && /^[ \t]*```/m.test(text),
  [RuleId.CodeExamples]: ({ repoPath, text }) =>
    isMarkdownPath(repoPath) && /^[ \t]*```/m.test(text),
  [RuleId.Collections]: ({ repoPath, syntax }) =>
    isScriptPath(repoPath) &&
    /\.(?:sort|reverse|splice|toSorted|toReversed|toSpliced|with|includes|indexOf|lastIndexOf|find|findIndex|findLast|findLastIndex|has|get|test|exec|match|matchAll|replace|replaceAll|split|search)\s*\(|\bnew\s+(?:Set|Map|RegExp)\b|\blastIndex\b|[(,=:[!&|?{;]\s*\/ +\/[a-z]*/.test(
      syntax,
    ),
  [RuleId.Comments]: writesComment,
  [RuleId.CompleteSentences]: hasProse,
  [RuleId.ComponentFiles]: ({ code, repoPath }) =>
    (isTypeScriptPath(repoPath) && /^export\s+(?!(?:type|interface|declare)\b)/m.test(code)) ||
    /(?:^|\/)index\.[cm]?tsx?$/.test(repoPath),
  [RuleId.ComponentIndependence]: declaresComponent,
  [RuleId.ComponentLayout]: reactGate(
    /\bsidebar\b|\bSidebar|\bmin-w-|\boverflow|\bscroll|gutter|\bsticky\b|\bh-screen\b|\bflex-1\b|\bgrow\b/i,
  ),
  [RuleId.ConditionalRendering]: ({ repoPath, syntax }) =>
    repoPath.endsWith('.tsx') && /[=>]\{[^{}]*&&/.test(syntax),
  [RuleId.ContainerCoupling]: declaresComponent,
  [RuleId.ContentDictionaries]: ({ repoPath, text }) =>
    /\.content\.[cm]?[jt]sx?$/.test(repoPath) ||
    /\buseIntlayer\b|\bgetIntlayer\b|\bContentText\b|\buseContentText\b|\bt\s*\(\s*\{|\bDictionary\b/.test(
      text,
    ),
  [RuleId.ContextChangeRates]: reactGate(ContextPublisher),
  [RuleId.CustomErrors]: ({ repoPath, syntax }) =>
    isScriptPath(repoPath) && ErrorConstruct.test(syntax),
  [RuleId.DataFetchingPlacement]: reactGate(
    /\bfetch\b|\buse(?:Effect|LayoutEffect|Fetcher|SWR)\b|\b(?:loader|clientLoader)\b|\baction\b/,
  ),
  [RuleId.DateTime]: ({ repoPath, syntax, text }) =>
    isTypeScriptPath(repoPath) &&
    (/\b(?:Date|DateTime|Duration|Interval|Temporal|Intl)\b|\bSettings\.(?:now|defaultZone)\b|\btoLocale\w*\s*\(|\bgetTime\s*\(|\bsuppressHydrationWarning\b/.test(
      syntax,
    ) ||
      /\bfrom\s+['"]luxon['"]/.test(text)),
  [RuleId.DebugOutput]: ({ repoPath, syntax, text }) =>
    (isScriptPath(repoPath) && InspectionCall.test(syntax)) ||
    (repoPath.endsWith('.py') && /^\s*print\s*\(/m.test(text)),
  [RuleId.DependencyDirection]: manifestGate([
    'dependencies',
    'devDependencies',
    'peerDependencies',
    'workspace',
  ]),
  [RuleId.Dependents]: manifestGate([
    'dependencies',
    'devDependencies',
    'peerDependencies',
    'workspace',
  ]),
  [RuleId.DerivedValues]: reactGate(/\buse(?:Effect|LayoutEffect|State|Reducer)\b/),
  [RuleId.DiscriminatedUnions]: ({ repoPath, syntax }) =>
    isTypeScriptPath(repoPath) &&
    /\w\?\s*:|\|\s*\{|^\s*\|\s*[\w{'"]|\binterface\s+[\w$]+|\btype\s+[\w$]+\s*(?:<[^=]*>)?\s*=/m.test(
      syntax,
    ),
  [RuleId.DomQueries]: specGate(
    /\bscreen\b|\b(?:get|query|find)(?:All)?By\w+|\bcontainer\b|\bdocument\.|\bquerySelector|\bwithin\s*\(/,
  ),
  [RuleId.EffectDependencyNarrowing]: reactGate(
    /\buse(?:Effect|LayoutEffect|InsertionEffect|Memo|Callback|ImperativeHandle)\b/,
  ),
  [RuleId.EffectEvents]: reactGate(/\buse(?:Effect|LayoutEffect|EffectEvent)\b/),
  [RuleId.EffectLastResort]: reactGate(/\buse(?:Effect|LayoutEffect|InsertionEffect)\b/),
  [RuleId.EffectStateResets]: reactGate(/\buse(?:Effect|LayoutEffect|State|Reducer)\b|\bkey\s*=/),
  [RuleId.EffectSubscriptionTeardown]: reactGate(
    /\buse(?:Effect|LayoutEffect|InsertionEffect|SyncExternalStore)\b/,
  ),
  [RuleId.EnumAliases]: ({ repoPath, text }) =>
    isTypeScriptPath(repoPath) && (IdentifierSetConstruct.test(text) || MemberAlias.test(text)),
  [RuleId.EnumProps]: ({ repoPath, text }) =>
    isTypeScriptPath(repoPath) &&
    (/`\$\{[A-Z]\w*\}`/.test(text) || (repoPath.startsWith('ui/') && /:\s*[A-Z]\w*/.test(text))),
  [RuleId.EnvironmentVariables]: ({ repoPath, text }) =>
    isTypeScriptPath(repoPath) &&
    /\bprocess\s*\.\s*env\b|\bimport\.meta\.env\b|\bcreateEnvironment\b|\bfrom\s+['"](?:node:)?process['"]|\{[^}]*\benv\b[^}]*\}\s*=\s*process\b/.test(
      text,
    ),
  [RuleId.ErrorBoundaries]: ({ repoPath, syntax }) =>
    (repoPath.endsWith('.tsx') || repoPath.includes('/routes/')) &&
    /\bErrorBoundary\b|\berrorElement\b|\bisRouteErrorResponse\b|\bthrow\b|\bnew\s+Response\b/.test(
      syntax,
    ),
  [RuleId.ErrorSurfacing]: ({ repoPath, syntax }) =>
    isScriptPath(repoPath) && /\bcatch\b/.test(syntax),
  [RuleId.EscapeHatches]: ({ code, repoPath }) =>
    isScriptPath(repoPath) && EscapeDirective.test(code),
  [RuleId.EslintDisables]: ({ code, repoPath }) =>
    (isScriptPath(repoPath) &&
      /eslint-(?:disable|enable)|\bwithGrandfatheredRules\b|\bGrandfatherRuleSeverity\b|disable-catalog/.test(
        code,
      )) ||
    /(?:^|\/)eslint\.config[^/]*$/.test(repoPath),
  [RuleId.EslintGuardrails]: ({ repoPath, text }) =>
    /(?:^|\/)eslint\.config[^/]*$/.test(repoPath) ||
    /constructRestricted|no-restricted|withGrandfatheredRules|GrandfatherRuleSeverity|['"]warn['"]|InternalScopes|allowDefaultProject|toFormatOnlyConfig|\bprocessor\b/.test(
      text,
    ),
  [RuleId.EventSideEffects]: reactGate(
    /\buse(?:Effect|LayoutEffect)\b|\bset[A-Z][\w$]*\s*\(|\bdispatch\s*\(/,
  ),
  [RuleId.ExplicitExports]: manifestGate(['exports']),
  [RuleId.ExternalReferences]: ({ text }) =>
    /#\d{2,}\b|\b[A-Z][A-Z0-9]+-\d+\b|https?:\/\/|\.local\b|\.claude\/local|\brepos\/code\b|\bper the (?:review|PR)\b|\bas discussed\b|\bRFC\s*\d+/.test(
      text,
    ),
  [RuleId.FileNames]: ({ code, repoPath }) =>
    /[A-Z_]/.test(repoPath) ||
    (repoPath.endsWith('.tsx') && /^export\s+(?:const|function)\s+[A-Z]/m.test(code)),
  [RuleId.FolderGroups]: manifestGate(['name', 'workspace', 'workspaces']),
  [RuleId.FunctionDeclarations]: ({ code, repoPath }) =>
    isScriptPath(repoPath) &&
    /\bfunction\b|:\s*FC<[^>]*>\s*=\s*(?:async\s*)?\(\s*\{[^)]*\}\s*:/.test(code),
  [RuleId.FunctionSignatures]: ({ repoPath, syntax }) =>
    isTypeScriptPath(repoPath) &&
    /=>|\bfunction\b|\bconstructor\s*\(|\)\s*(?::[^;{=]+)?\{|\([^()]*\)\s*:\s*[^;={]+;/.test(
      syntax,
    ),
  [RuleId.GraphqlClientCalls]: reactGate(GraphqlClientCall),
  [RuleId.GraphqlFragmentMasking]: reactGate(GraphqlFragment),
  [RuleId.HookCallbackNaming]: ({ repoPath, text }) =>
    isScriptPath(repoPath) && (HookDeclaration.test(text) || ContextPublisher.test(text)),
  [RuleId.HookCallbackStability]: reactGate(HookDeclaration),
  [RuleId.HookEventCallbacks]: reactGate(
    /\b(?:function|const|let|var)\s+use[A-Z]|\buse(?:Effect|LayoutEffect)\b/,
  ),
  [RuleId.HookFiles]: ({ repoPath, text }) => isScriptPath(repoPath) && HookDeclaration.test(text),
  [RuleId.HookResultBinding]: reactGate(/\buse[A-Z0-9][\w$]*\s*[(<]|\buse\s*\(/),
  [RuleId.IdentifierSets]: ({ repoPath, text }) =>
    isTypeScriptPath(repoPath) && IdentifierSetConstruct.test(text),
  [RuleId.IndexedAccess]: ({ repoPath, syntax }) =>
    isTypeScriptPath(repoPath) &&
    /[\w$)\]]\[[^\]\n]+\]|\b(?:const|let|var)\s*\[[^\]\n]*\]\s*=|\bRecord\s*<\s*(?:string|number|`)/.test(
      syntax,
    ),
  [RuleId.InternalPaths]: ({ repoPath, text }) =>
    isScriptPath(repoPath) &&
    (/['"`]\/(?:[\w$:{.-]|['"`])/.test(text) || /\bPages\.get\([^)]*\)\.path\b/.test(text)),
  [RuleId.JsdocComponents]: declaresComponent,
  [RuleId.JsdocExtractionClassLists]: ({ code, repoPath }) =>
    isJsxPath(repoPath) && hasClassListConstant(code),
  [RuleId.JsdocExtractionComponents]: ({ code, repoPath }) =>
    repoPath.endsWith('.tsx') && /(?:^|\s)\/\/\s|\/\*/m.test(code),
  [RuleId.JsdocExtractionFunctions]: ({ code, repoPath }) =>
    isScriptPath(repoPath) && InformalComment.test(code),
  [RuleId.JsdocExtractionValues]: ({ code, repoPath }) =>
    isScriptPath(repoPath) && InformalComment.test(code),
  [RuleId.JsdocFormat]: ({ code, repoPath }) => isScriptPath(repoPath) && code.includes('/*'),
  [RuleId.LazyLoadedComponents]: reactGate(/\blazy\s*\(|\bimport\s*\(|\bexport\s+default\b/),
  [RuleId.LazyStateInitializers]: reactGate(/\buse(?:State|Reducer)\b/),
  [RuleId.LoaderPayloads]: reactGate(/\b(?:loader|clientLoader)\b/),
  [RuleId.LoaderWaterfalls]: ({ repoPath, syntax }) =>
    (repoPath.endsWith('.tsx') || repoPath.includes('/routes/')) &&
    /\bawait\b|\bPromise\.all\b|\buseEffect\b|\bSuspense\b|\bprefetch\b|\bimport\s*\(/.test(syntax),
  [RuleId.LookupMisses]: ({ repoPath, syntax }) =>
    isScriptPath(repoPath) &&
    /\.(?:get|find|has|findLast)\s*\(|\.filter\s*\(\s*Boolean\b|[\w$)\]]\[[\w$.?]+\]/.test(syntax),
  [RuleId.MemoizationCost]: reactGate(/\buseMemo\b/),
  [RuleId.MenuItemLabels]: ({ repoPath, text }) =>
    ContentDictionaryPath.test(repoPath) || (repoPath.endsWith('.tsx') && MenuItemToken.test(text)),
  [RuleId.MirroredCrossReferences]: ({ repoPath, text }) =>
    isMarkdownPath(repoPath) &&
    /\]\([^)]+\)|`[\w.@-]*\/[\w./@-]+`|\b(?:docs|\.claude|tooling|packages)\/[\w./-]+/.test(text),
  [RuleId.NamedImports]: ({ code, repoPath, text }) =>
    isScriptPath(repoPath) &&
    (/\bReact\.\w|\bimport\s+(?:type\s+)?React\b/.test(code) ||
      /\bimport\s+(?:type\s+)?\*\s+as\s+[\w$]+\s+from\s+['"]react['"]/.test(text)),
  [RuleId.NestedComponentDeclarations]: declaresComponent,
  [RuleId.NonPrimitiveDefaults]: reactGate(NonPrimitiveDefault),
  [RuleId.ObjectMapping]: ({ repoPath, syntax }) =>
    isTypeScriptPath(repoPath) &&
    /\.\.\.|\bOmit\s*<|\bpick\s*\(|\b([\w$]+)\s*:\s*[\w$?.]+\.\1\b/.test(syntax),
  [RuleId.OptionalKeys]: ({ code, repoPath }) =>
    isTypeScriptPath(repoPath) && /\.\.\.\s*\(|\bpruneObject\s*\(/.test(code),
  [RuleId.PackagesContract]: manifestGate([
    'exports',
    'main',
    'types',
    'files',
    'bin',
    'scripts',
    'workspace',
  ]),
  [RuleId.PartialModuleMocks]: ({ code, repoPath }) =>
    IsSpecRole[roleOf(repoPath)] && /\bvi\s*\.\s*mock\s*\(/.test(code),
  [RuleId.PathAliases]: manifestGate(['imports', 'exports']),
  [RuleId.PendingStateMembers]: reactGate(/\buse(?:State|Reducer|SyncExternalStore)\b/),
  [RuleId.PreferContentText]: reactGate(/\bContentText\b|\buseContentText\b|\buseIntlayer\b/),
  [RuleId.PrettierConfiguration]: manifestGate(['scripts', 'prettier', 'devDependencies']),
  [RuleId.PropFunneling]: reactGate(
    /\b(?:Pick|Omit)\s*<|ComponentProps|\.\.\.\s*[\w$.]*(?:rest|props|others)|\bPropsWithChildren\b/i,
  ),
  [RuleId.ProseStyle]: hasProse,
  [RuleId.ReactComposition]: reactGate(
    /\b(?:is|has|show|should|can|with|enable|disable)[A-Z][\w$]*\??\s*[:=]|\brender[A-Z]?[\w$]*\s*[:=]|\bvariant\b|\bchildren\b|\bcreateContext\b|Provider\b/,
  ),
  [RuleId.ReactDecomposition]: declaresComponent,
  [RuleId.RefHeldSamples]: reactGate(/\buse(?:State|Ref)\b/),
  [RuleId.RelativeImports]: ({ repoPath, text }) =>
    isScriptPath(repoPath) && /\bfrom\s+['"]|\bimport\s*\(|\brequire\s*\(/.test(text),
  [RuleId.RenderSubscriptions]: reactGate(/\buse[A-Z][\w$]*\s*[(<]|\buse\s*\(/),
  [RuleId.RepeatingSourceSetters]: reactGate(StateSetterCall),
  [RuleId.RestClientReads]: reactGate(RestClientRead),
  [RuleId.RestProps]: reactGate(/\.\.\.\s*[\w$.]+/),
  [RuleId.ResultPattern]: ({ repoPath, syntax }) =>
    isTypeScriptPath(repoPath) &&
    (ErrorConstruct.test(syntax) ||
      /\b[\w$]*Result\b|\berror\?\s*:\s*never\b|\breturn\s*\{\s*(?:data|error)\b|\.error\s*[!=]==\s*undefined/.test(
        syntax,
      )),
  [RuleId.RootProps]: reactGate(/\b(?:interface|type)\s+[\w$]*Props\b|ComponentProps|\bProps\b/),
  [RuleId.RouteAuthentication]: ({ repoPath, syntax }) =>
    repoPath.includes('/routes/') &&
    /\bmiddleware\b|\bclientMiddleware\b|\bresolveSession\b|\bredirect\s*\(|\bcontext\s*\.\s*(?:get|set)\b|\bloader\b|\baction\b|\bsession\b/i.test(
      syntax,
    ),
  [RuleId.RouteContainers]: ({ repoPath, text }) =>
    repoPath.endsWith('.tsx') && /\bSuspense\b|\bAwait\b/.test(text),
  [RuleId.SafetyStandards]: specGate(
    /[\w$)\]]\s+as\s+(?!const\b)\S|eslint-(?:disable|enable)|@ts-|\bany\b|[\w$)\]]!(?!=)/,
  ),
  [RuleId.SearchParamWrites]: ({ repoPath, syntax }) =>
    (repoPath.endsWith('.tsx') || repoPath.includes('/routes/')) &&
    /\buse(?:SearchParams|Navigation|Location)\b|\bURLSearchParams\b|\bsearchParams\b|\bsetSearchParams\b|\bcookie\b|\b(?:localStorage|sessionStorage)\b/i.test(
      syntax,
    ),
  [RuleId.Secrets]: ({ repoPath, text }) => EnvFile.test(repoPath) || CredentialShape.test(text),
  [RuleId.ServerModuleState]: reactGate(ModuleMutableState),
  [RuleId.SetNaming]: ({ text }) => IdentifierSetConstruct.test(text),
  [RuleId.SingleVersionPolicy]: manifestGate([
    'dependencies',
    'devDependencies',
    'peerDependencies',
    'optionalDependencies',
    'resolutions',
    'catalog',
    'packageManager',
  ]),
  [RuleId.SlotProps]: reactGate(/\bslot(?:Any)?Node\b|\bmarkPhrasingContent\b/),
  [RuleId.SourceText]: ({ code, repoPath }) =>
    isScriptPath(repoPath) && /(?:^|\n)[ \t]*\n\s*return\b|^\s*return\b/.test(code),
  [RuleId.Spacing]: ({ repoPath, text }) =>
    repoPath.endsWith('.tsx') &&
    /\bspace-[xy]-|(?:^|[\s'"`:!])-?m[blr-tx-ye]?-(?:\d|px|auto|\[)|\bmargin(?:Top|Right|Bottom|Left|Inline|Block)?(?:Start|End)?\s*:/m.test(
      text,
    ),
  [RuleId.SpecStructure]: ({ code, repoPath, text }) =>
    roleOf(repoPath) === 'spec' &&
    (/\b(?:it|describe|test)(?:\.(?:each|skip|only|todo|concurrent|fails))*\s*(?:<[^>]*>\s*)?\(|\brender\(|\n[ \t]*\n[ \t]*expect\b|^\s*\[[^\]\n]*,[^\]\n]*\],?\s*$/m.test(
      code,
    ) ||
      /\bfrom\s+['"][^'"]*\.(?:test|spec)(?:\.[cm]?[jt]sx?)?['"]/.test(text)),
  [RuleId.StateModeling]: reactGate(/\buse(?:State|Reducer|SyncExternalStore)\b/),
  [RuleId.StateUpdaters]: reactGate(StateSetterCall),
  [RuleId.Strings]: ({ repoPath, text }) => isScriptPath(repoPath) && hasStringConstruct(text),
  [RuleId.StringTypes]: ({ repoPath, syntax, text }) =>
    isTypeScriptPath(repoPath) &&
    (/:\s*string\b|<\s*string\b|\bstring\s*[|>[]|\|\s*string\b|\bRecord\s*<|\b(?:Capitalize|Uncapitalize|Uppercase|Lowercase)\s*<|\bunique\s+symbol\b/.test(
      syntax,
    ) ||
      /\$\{\s*(?:string|number)\s*\}/.test(text)),
  [RuleId.StructureLayout]: manifestGate(['exports', 'main', 'types', 'files', 'bin', 'imports']),
  [RuleId.StructureScripts]: manifestGate(['scripts']),
  [RuleId.StylesheetCommentApplications]: ({ repoPath, text }) =>
    isStylesheetPath(repoPath) && hasStylesheetComment(text),
  [RuleId.StylesheetCommentContent]: ({ repoPath, text }) =>
    isStylesheetPath(repoPath) &&
    (hasStylesheetComment(text) ||
      /\b(?:oklch|oklab|lch|lab|hsla?|hwb|rgba?|color|color-mix|calc|cubic-bezier)\(/i.test(text)),
  [RuleId.StylesheetCommentFormat]: ({ repoPath, text }) =>
    isStylesheetPath(repoPath) && hasStylesheetComment(text),
  [RuleId.TestingComments]: ({ code, repoPath }) =>
    roleOf(repoPath) === 'spec' && ScriptComment.test(code),
  [RuleId.ToolingContract]: ({ repoPath, text }) =>
    /(?:^|\/)(?:package|tsconfig[\w.-]*)\.json$/.test(repoPath) ||
    repoPath.includes('/src/scripts/') ||
    /\bimport\.meta\.main\b|^#!|\bprocess\.exit(?:Code)?\b|"(?:exports|bin|scripts|workspace)"\s*:/m.test(
      text,
    ),
  [RuleId.ToolingLayers]: ({ repoPath, text }) =>
    ToolingLayersPath.test(repoPath) &&
    ((isMarkdownPath(repoPath) && ToolingFolderPath.test(repoPath)) ||
      ToolingLayersConstruct.test(text)),
  [RuleId.ToolingModels]: ({ repoPath, syntax }) =>
    ToolingSourcePath.test(repoPath) &&
    (ModelParameter.test(syntax) ||
      ClassDeclaration.test(syntax) ||
      (!ToolingConfigPath.test(repoPath) && RecordTable.test(syntax))),
  [RuleId.TryScope]: ({ repoPath, syntax }) => isScriptPath(repoPath) && /\btry\s*\{/.test(syntax),
  [RuleId.TypeGuards]: ({ repoPath, syntax }) =>
    isTypeScriptPath(repoPath) &&
    /\)\s*:\s*(?:asserts\s+)?[\w$.]+\s+is\s|=>\s*[\w$.]+\s+is\s|\basserts\s+[\w$]+|\benumGuard\b|\bassert[A-Z][\w$]*\b|\(typeof\s+[\w$]+\)\s*\[number\]|\bas\s+const\b|\bunique\s+symbol\b|\benum\s+[\w$]+|\bsatisfies\s+readonly\b/.test(
      syntax,
    ),
  [RuleId.TypescriptConfig]: ({ repoPath, text }) =>
    /(?:^|\/)tsconfig[^/]*\.json$/.test(repoPath) &&
    /"(?:extends|include|exclude|compilerOptions|noEmit|outDir|composite|paths|types)"/.test(text),
  [RuleId.TypesInterfaces]: ({ repoPath, syntax }) =>
    isTypeScriptPath(repoPath) &&
    /^\s*(?:export\s+)?(?:declare\s+)?(?:interface\s+[\w$]+|type\s+[\w$]+\s*(?:<[^=]*>)?\s*=)|\bimplements\s+[\w$]|\bclass\s+[\w$]|^\s+readonly\s+[\w$'"]+\??\s*:|^\s+[\w$'"]+\??\s*:[^\n,]*;\s*$/m.test(
      syntax,
    ),
  [RuleId.VariableNaming]: ({ repoPath, text }) =>
    isScriptPath(repoPath) &&
    sourceFileOf(text, repoPath).statements.some(statement => ts.isVariableStatement(statement)),
  [RuleId.WebStorageAccess]: ({ repoPath, text }) =>
    isScriptPath(repoPath) && /\b(?:localStorage|sessionStorage)\b/.test(text),
  [RuleId.WorkspaceTesting]: manifestGate(['scripts', 'devDependencies']),
} satisfies Record<TextGatedRule, Detector>;
