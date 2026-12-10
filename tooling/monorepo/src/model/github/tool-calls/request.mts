import { ShellCommand } from '@tooling/lib/shell';

import type { GitHubApiRun } from './bodies.mts';
import type { ApiRequestParts } from './clients.mts';
import type { GraphQlArgument, GraphQlArgumentLookup, GraphQlMutationText } from './graphql.mts';

import { DefaultBranch, writtenBranchOf } from './branches.mts';
import { apiRequestPartsOf } from './clients.mts';
import { ApiRepositoryPath, GraphQlEndpoint, HttpMethod } from './constants.mts';
import { fieldNamed, FieldPathSeparator } from './fields.mts';
import {
  graphQlArgumentIn,
  graphQlMutationsIn,
  graphQlMutationTextsIn,
  graphQlNamesAfterMutationIn,
} from './graphql.mts';

/**
 * Defines what {@link GitHubApiRequest.allIn} reads the runs of a shell command with.
 */
export interface GitHubApiRequestsOptions {
  /**
   * The directory the command starts in, from which each run is placed and a body file resolved.
   */
  readonly cwd: string;
  /**
   * The depth to which wrappers and command substitutions are read into, or the default depth
   * where left out.
   */
  readonly maxDepth?: number;
}

/**
 * Defines the whole command a run came from, whose text is scanned for a GraphQL mutation only
 * where the request's body could not be read.
 */
export interface GitHubApiRequestContext {
  readonly command: string;
}

interface GitHubApiRequestParts {
  readonly commandText: string;
  readonly parts: ApiRequestParts;
}

const GraphQlQueryField = 'query';

const GraphQlVariableReference = '$';

const GraphQlVariablesField = 'variables';

const CreateCommitOnBranch = 'createCommitOnBranch';

const MergeBranch = 'mergeBranch';

const UpdateRef = 'updateRef';

const BranchWriteMutationName = new RegExp(
  String.raw`\b(${CreateCommitOnBranch}|${MergeBranch}|${UpdateRef})\b`,
);

const EscapedQuote = /\\"/g;

const ContentsEndpoint = new RegExp(String.raw`${ApiRepositoryPath}contents(?:\/|$)`);

const HeadRefEndpoint = new RegExp(String.raw`${ApiRepositoryPath}git\/refs\/heads\/(.+?)\/?$`);

const RefsEndpoint = new RegExp(String.raw`${ApiRepositoryPath}git\/refs\/?$`);

const MergesEndpoint = new RegExp(String.raw`${ApiRepositoryPath}merges\/?$`);

const BranchRefPrefix = 'refs/heads/';

/**
 * Models one GitHub API call a shell run makes.
 *
 * A branch-write endpoint accepts `repos/$VAR/…`, per {@link ApiRepositoryPath}. A ref the
 * contents, `git/refs/heads/<ref>` or `POST git/refs` route names only through a `$` variable is
 * read as {@link DefaultBranch}, so a ref move through a variable the command never resolves is
 * judged against the default branch.
 *
 * GraphQL `mergeBranch` writes its `base` branch, and `updateRef` counts as a write to the default
 * branch, because GitHub names the ref `updateRef` moves by its node id alone and the request never
 * says which branch that is.
 */
export class GitHubApiRequest {
  private readonly commandText: string;
  private readonly parts: ApiRequestParts;

  private constructor({ commandText, parts }: GitHubApiRequestParts) {
    this.commandText = commandText;
    this.parts = parts;
  }

  /**
   * Whether every body the request sends could be read, false where one comes from standard input
   * the command does not carry or from a file that could not be read.
   */
  public get bodyIsKnown(): boolean {
    return this.parts.bodyIsKnown;
  }

  /**
   * Every branch the request writes, one per branch-write mutation it runs, or empty where it
   * writes none.
   *
   * One GraphQL document can commit to a feature branch and merge into the default branch, so a
   * single branch would hide the write that lands on the default branch.
   */
  public get branchesWritten(): readonly string[] {
    if (!this.isWrite) {
      return [];
    }
    if (this.parts.endpoint !== GraphQlEndpoint) {
      const branch = this.restBranchWritten();
      return branch === null ? [] : [branch];
    }
    const mutations = new Set(this.graphQlMutations);
    const pieces = (this.graphQlQuery() ?? this.graphQlFallbackText() ?? '').split(
      BranchWriteMutationName,
    );
    return pieces.flatMap((name, index) => {
      const segment = pieces.at(index + 1);
      return index % 2 === 1 && segment !== undefined && mutations.has(name)
        ? [this.branchWrittenByMutation({ name, query: segment })]
        : [];
    });
  }

  /**
   * The API path the request targets, without its origin, query or leading slash.
   */
  public get endpoint(): string {
    return this.parts.endpoint;
  }

  /**
   * The fields the request body sets, each a string or number leaf or an empty array or object,
   * keyed by dot path and given as text, which is empty for an empty array or object.
   */
  public get fields(): ReadonlyMap<string, string> {
    return this.parts.fields;
  }

  /**
   * The root fields of every mutation a GraphQL request runs, read from the command text where the
   * body could not be read, and empty for a REST request.
   */
  public get graphQlMutations(): readonly string[] {
    const query = this.graphQlQuery();
    if (query !== undefined) {
      return graphQlMutationsIn(query);
    }
    const fallback = this.graphQlFallbackText();
    return fallback === undefined ? [] : graphQlNamesAfterMutationIn(fallback);
  }

  /**
   * The root fields of every mutation a GraphQL request runs, each with its own part of the query,
   * and empty for a REST request.
   *
   * Where the body could not be read, each field is paired with the whole command text.
   */
  public get graphQlMutationTexts(): readonly GraphQlMutationText[] {
    const query = this.graphQlQuery();
    if (query !== undefined) {
      return graphQlMutationTextsIn(query);
    }
    const fallback = this.graphQlFallbackText();
    return fallback === undefined
      ? []
      : graphQlNamesAfterMutationIn(fallback).map(name => ({ name, query: fallback }));
  }

  /**
   * Whether the request only reads, which differs from not {@link GitHubApiRequest.isWrite} both
   * ways: a GraphQL query with no mutation reads though it goes out as a POST, and a GET that sends
   * a body does not count as a read.
   */
  public get isReadOnly(): boolean {
    return this.nonReadOnlyCause === null;
  }

  /**
   * Whether the request writes, which any method but GET or HEAD does.
   */
  public get isWrite(): boolean {
    return this.parts.method !== HttpMethod.Get && this.parts.method !== HttpMethod.Head;
  }

  /**
   * The HTTP method the request sends, in uppercase.
   */
  public get method(): string {
    return this.parts.method;
  }

  /**
   * The reason the request does more than read, worded to follow its endpoint in a sentence, or
   * null where it only reads.
   */
  public get nonReadOnlyCause(): null | string {
    if (this.parts.endpoint === GraphQlEndpoint) {
      return this.graphQlNonReadOnlyCause();
    }
    if (this.parts.method !== HttpMethod.Get && this.parts.method !== HttpMethod.Head) {
      return `uses ${this.parts.method}`;
    }
    return this.parts.sendsBody && !this.parts.fieldsInQuery ? 'sends a body' : null;
  }

  #graphQlVariable(name: string): string | undefined {
    return (
      this.parts.fields.get(`${GraphQlVariablesField}${FieldPathSeparator}${name}`) ??
      this.field(name)
    );
  }

  private branchWrittenByMutation({ name, query }: GraphQlMutationText): string {
    if (name === CreateCommitOnBranch) {
      return writtenBranchOf(
        this.graphQlArgumentOf({ name: 'branchName', query })?.value ?? this.field('branch'),
      );
    }
    return name === MergeBranch
      ? writtenBranchOf(this.graphQlArgumentOf({ name: 'base', query })?.value)
      : DefaultBranch;
  }

  private graphQlFallbackText(): string | undefined {
    return this.parts.endpoint === GraphQlEndpoint && !this.parts.bodyIsKnown
      ? this.commandText.replace(EscapedQuote, '"')
      : undefined;
  }

  private graphQlNonReadOnlyCause(): null | string {
    const query = this.parts.inlineGraphQlQuery;
    if (query === null) {
      return 'sends a GraphQL document that is not one inline `query` field';
    }
    return graphQlNamesAfterMutationIn(query).length > 0 ? 'sends a GraphQL mutation' : null;
  }

  private graphQlQuery(): string | undefined {
    return this.parts.endpoint === GraphQlEndpoint
      ? this.parts.fields.get(GraphQlQueryField)
      : undefined;
  }

  private restBranchWritten(): null | string {
    if (ContentsEndpoint.test(this.parts.endpoint)) {
      return writtenBranchOf(this.parts.bodyIsKnown ? this.field('branch') : undefined);
    }
    const headRef = HeadRefEndpoint.exec(this.parts.endpoint)?.at(1);
    if (headRef !== undefined) {
      return writtenBranchOf(headRef);
    }
    if (this.parts.method !== HttpMethod.Post) {
      return null;
    }
    if (RefsEndpoint.test(this.parts.endpoint)) {
      const ref = this.field('ref');
      return ref?.startsWith(BranchRefPrefix)
        ? writtenBranchOf(ref.slice(BranchRefPrefix.length))
        : null;
    }
    return MergesEndpoint.test(this.parts.endpoint) ? writtenBranchOf(this.field('base')) : null;
  }

  /**
   * Reads one request for each run of a shell command that calls the GitHub API through `gh api`,
   * curl, wget, httpie or xh.
   */
  public static allIn(
    command: string,
    { cwd, maxDepth }: GitHubApiRequestsOptions,
  ): GitHubApiRequest[] {
    return ShellCommand.parse(command)
      .runs({ cwd, maxDepth })
      .flatMap(run => GitHubApiRequest.of(run, { command }) ?? []);
  }

  /**
   * Reads the GitHub API call one shell run makes, or returns null where the run makes none.
   */
  public static of(
    run: GitHubApiRun,
    { command }: GitHubApiRequestContext,
  ): GitHubApiRequest | null {
    const parts = apiRequestPartsOf(run);
    return parts === null ? null : new GitHubApiRequest({ commandText: command, parts });
  }

  /**
   * Finds the value of the first body field whose path is the name or ends in `.name`, or returns
   * undefined where none does.
   */
  public field(name: string): string | undefined {
    return fieldNamed(this.parts.fields, name);
  }

  /**
   * Finds the value a GraphQL request gives the named argument, resolving a `$variable` as
   * {@link GitHubApiRequest.graphQlArgumentOf} does, and falling back to the body field of that
   * name where the query gives none; returns null where neither does.
   */
  public graphQlArgument(name: string): null | string {
    return (
      this.graphQlArgumentOf({
        name,
        query: this.graphQlQuery() ?? this.graphQlFallbackText() ?? '',
      })?.value ?? null
    );
  }

  /**
   * Finds the value a given query text gives the named argument, and falls back to the body field
   * of that name where the text gives none; returns null where neither does.
   *
   * A `$variable` resolves through the request's `variables` object first, where GraphQL itself
   * resolves it, and only then through any other body field of that name. A `$variable` that
   * neither resolves is returned marked as an unresolved reference.
   */
  public graphQlArgumentOf(lookup: GraphQlArgumentLookup): GraphQlArgument | null {
    const argument = graphQlArgumentIn(lookup);
    if (argument === null) {
      const field = this.field(lookup.name);
      return field === undefined ? null : { isUnresolvedReference: false, value: field };
    }
    if (!argument.isUnresolvedReference) {
      return argument;
    }
    const resolved = this.#graphQlVariable(argument.value.slice(GraphQlVariableReference.length));
    return resolved === undefined ? argument : { isUnresolvedReference: false, value: resolved };
  }
}
