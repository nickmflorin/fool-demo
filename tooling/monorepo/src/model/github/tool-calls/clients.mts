import { basename } from 'node:path';

import type { BodySource, GitHubApiRun } from './bodies.mts';
import type { FieldEntry } from './fields.mts';
import type { ParsedWords, WordOption } from './options.mts';

import { bodyTextFrom } from './bodies.mts';
import { GhEmptyArrayFieldKey, GraphQlEndpoint, HttpMethod } from './constants.mts';
import {
  fieldPathOf,
  flattenedFieldEntriesOf,
  jsonBodyFieldEntriesOf,
  jsonItemFieldEntriesOf,
} from './fields.mts';
import { hasOption, optionValuesOf, parsedWordsOf } from './options.mts';

/**
 * Defines one GitHub API request, as read from the client command that sends it.
 */
export interface ApiRequestParts {
  /**
   * Whether every body the request sends could be read, false where one comes from standard input
   * the command does not carry or from a file that could not be read, so a field absent from
   * {@link ApiRequestParts.fields} may still be sent.
   */
  readonly bodyIsKnown: boolean;
  readonly endpoint: string;
  readonly fields: ReadonlyMap<string, string>;
  /**
   * Whether the request's fields travel as query parameters rather than in a body: `gh api` sends
   * its `-f` and `-F` fields that way on a GET, and as a JSON body under every other method.
   */
  readonly fieldsInQuery: boolean;
  /**
   * The GraphQL document the command passes as one inline `query` field, or null where it passes
   * one any other way.
   *
   * A document read from a file or from `--input` may not be the one `gh` sends, and where two
   * `query` fields are given, `gh` may send either.
   */
  readonly inlineGraphQlQuery: null | string;
  readonly method: string;
  /**
   * Whether the request sends a body, which a GET can do: curl and wget send one under whatever
   * method the command names.
   */
  readonly sendsBody: boolean;
}

type ApiClientReader = (args: readonly string[], source: BodySource) => ApiRequestParts | null;

interface BodyRead {
  readonly entries: readonly FieldEntry[];
  readonly isKnown: boolean;
}

interface ItemRead extends BodyRead {
  readonly sendsBody: boolean;
}

interface HttpieItem {
  readonly key: string;
  readonly value: string;
}

type HttpieItemReader = (item: HttpieItem, source: BodySource) => ItemRead;

const GitHubApiOrigin = /^(?:https?:\/\/)?api\.github\.com/;

const ApiBase =
  /^(?:(?:https?:\/\/)?api\.github\.com|https?:\/\/[^/\s]+\/api\/v3|\$\{?\w+\}?)(?=[/?#]|$)/;

const ApiPath = /^(?:repos\/[^/]+\/[^/]+|graphql$)/;

const QueryOrFragment = /[?#].*$/s;

const LeadingSlashes = /^\/+/;

const EncodedSlash = /%2F/gi;

const FileReference = '@';

const HttpieMethodWord = /^[A-Z]+$/;

const HttpieItemPattern = /^((?:[^\\:=@]|\\.)+?)(:=@|==|=@|:=|=|@|:)(.*)$/s;

const NoBody: ItemRead = { entries: [], isKnown: true, sendsBody: false };

const GhValuedOptions = new Set([
  '--cache',
  '--field',
  '--header',
  '--hostname',
  '--input',
  '--jq',
  '--method',
  '--preview',
  '--raw-field',
  '--template',
  '-F',
  '-H',
  '-X',
  '-f',
  '-p',
  '-q',
  '-t',
]);

const GhMethodOptions = new Set(['--method', '-X']);

const GhFieldOptions = new Set(['--field', '--raw-field', '-F', '-f']);

const GhTypedFieldOptions = new Set(['--field', '-F']);

const GhInputOptions = new Set(['--input']);

const GhQueryField = 'query';

const GhQueryFieldKey = /^query(?:\[|$)/;

const CurlValuedOptions = new Set([
  '--cacert',
  '--cert',
  '--config',
  '--connect-timeout',
  '--cookie',
  '--cookie-jar',
  '--data',
  '--data-ascii',
  '--data-binary',
  '--data-raw',
  '--data-urlencode',
  '--form',
  '--form-string',
  '--header',
  '--json',
  '--key',
  '--max-time',
  '--oauth2-bearer',
  '--output',
  '--proxy',
  '--range',
  '--referer',
  '--request',
  '--retry',
  '--upload-file',
  '--url',
  '--user',
  '--user-agent',
  '--write-out',
  '-A',
  '-E',
  '-F',
  '-H',
  '-K',
  '-T',
  '-X',
  '-b',
  '-c',
  '-d',
  '-e',
  '-m',
  '-o',
  '-r',
  '-u',
  '-w',
  '-x',
]);

const CurlMethodOptions = new Set(['--request', '-X']);

const CurlHeadOptions = new Set(['--head', '-I']);

const CurlGetOptions = new Set(['--get', '-G']);

const CurlUploadOptions = new Set(['--upload-file', '-T']);

const CurlUrlOptions = new Set(['--url']);

const CurlBodyOptions = new Set([
  '--data',
  '--data-ascii',
  '--data-binary',
  '--data-raw',
  '--data-urlencode',
  '--form',
  '--form-string',
  '--json',
  '-F',
  '-d',
]);

const CurlFileReadingOptions = new Set(['--data', '--data-ascii', '--data-binary', '--json', '-d']);

const CurlRawDataOptions = new Set(['--data-raw']);

const WgetValuedOptions = new Set([
  '--body-data',
  '--body-file',
  '--header',
  '--method',
  '--output-document',
  '--output-file',
  '--password',
  '--post-data',
  '--post-file',
  '--user',
  '--user-agent',
  '-O',
  '-U',
  '-o',
]);

const WgetMethodOptions = new Set(['--method']);

const WgetDataOptions = new Set(['--body-data', '--post-data']);

const WgetFileOptions = new Set(['--body-file', '--post-file']);

const HttpieValuedOptions = new Set([
  '--auth',
  '--auth-type',
  '--cert',
  '--cert-key',
  '--default-scheme',
  '--output',
  '--pretty',
  '--print',
  '--proxy',
  '--session',
  '--session-read-only',
  '--style',
  '--timeout',
  '--verify',
  '-A',
  '-a',
  '-o',
  '-p',
  '-s',
]);

const normalizedEndpointOf = (path: string): string =>
  path.replace(QueryOrFragment, '').replace(LeadingSlashes, '').replace(EncodedSlash, '/');

const apiEndpointOf = (url: string): null | string => {
  const base = ApiBase.exec(url)?.at(0);
  if (base === undefined) {
    return null;
  }
  const endpoint = normalizedEndpointOf(url.slice(base.length));
  return ApiPath.test(endpoint) ? endpoint : null;
};

const firstApiEndpointOf = (urls: readonly string[]): null | string =>
  urls.map(apiEndpointOf).find(endpoint => endpoint !== null) ?? null;

const bodyReadOf = (texts: readonly (null | string)[]): BodyRead => ({
  entries: texts.flatMap(text => (text === null ? [] : jsonBodyFieldEntriesOf(text))),
  isKnown: texts.every(text => text !== null),
});

const fileReferenceTextOf = (value: string, source: BodySource): null | string =>
  value.startsWith(FileReference) ? bodyTextFrom(value.slice(FileReference.length), source) : value;

const ghFieldReadOf = ({ name, value }: WordOption, source: BodySource): BodyRead => {
  const equals = value.indexOf('=');
  if (equals === -1) {
    return {
      entries: GhEmptyArrayFieldKey.test(value)
        ? flattenedFieldEntriesOf({ path: fieldPathOf(value), value: [] })
        : [],
      isKnown: true,
    };
  }
  const fieldValue = value.slice(equals + 1);
  const text = GhTypedFieldOptions.has(name) ? fileReferenceTextOf(fieldValue, source) : fieldValue;
  return text === null
    ? { entries: [], isKnown: false }
    : { entries: [[fieldPathOf(value.slice(0, equals)), text]], isKnown: true };
};

const methodOf = (parsed: ParsedWords, methodOptions: ReadonlySet<string>): string | undefined =>
  optionValuesOf(parsed, methodOptions).at(-1)?.toUpperCase();

const ghFieldKeyOf = ({ value }: WordOption): string => {
  const equals = value.indexOf('=');
  return equals === -1 ? value : value.slice(0, equals);
};

const ghInlineGraphQlQueryOf = (fieldOptions: readonly WordOption[]): null | string => {
  const queryOptions = fieldOptions.filter(option => GhQueryFieldKey.test(ghFieldKeyOf(option)));
  const queryOption = queryOptions.at(0);
  if (queryOptions.length !== 1 || queryOption === undefined) {
    return null;
  }
  const equals = queryOption.value.indexOf('=');
  return ghFieldKeyOf(queryOption) === GhQueryField && equals !== -1
    ? queryOption.value.slice(equals + 1)
    : null;
};

const isGhFileField = ({ name, value }: WordOption): boolean =>
  GhTypedFieldOptions.has(name) && value.slice(value.indexOf('=') + 1).startsWith(FileReference);

const ghApiRequestOf = (args: readonly string[], source: BodySource): ApiRequestParts | null => {
  if (args.at(0) !== 'api') {
    return null;
  }
  const parsed = parsedWordsOf(args.slice(1), GhValuedOptions);
  const endpoint = parsed.positionals.at(0);
  if (endpoint === undefined) {
    return null;
  }
  const fieldOptions = parsed.options.filter(option => GhFieldOptions.has(option.name));
  const fieldReads = fieldOptions.map(option => ghFieldReadOf(option, source));
  const inputs = optionValuesOf(parsed, GhInputOptions);
  const body = bodyReadOf(inputs.map(path => bodyTextFrom(path, source)));
  const sendsBody = fieldReads.length > 0 || inputs.length > 0;
  const normalizedEndpoint = normalizedEndpointOf(endpoint.replace(GitHubApiOrigin, ''));
  const isGraphQl = normalizedEndpoint === GraphQlEndpoint;
  const method = isGraphQl
    ? HttpMethod.Post
    : (methodOf(parsed, GhMethodOptions) ?? (sendsBody ? HttpMethod.Post : HttpMethod.Get));
  const sendsOnlyInlineFields = inputs.length === 0 && !fieldOptions.some(isGhFileField);
  return {
    bodyIsKnown: body.isKnown && fieldReads.every(read => read.isKnown),
    endpoint: normalizedEndpoint,
    fields: new Map([...fieldReads.flatMap(read => read.entries), ...body.entries]),
    fieldsInQuery: method === HttpMethod.Get && sendsOnlyInlineFields,
    inlineGraphQlQuery:
      isGraphQl && sendsOnlyInlineFields ? ghInlineGraphQlQueryOf(fieldOptions) : null,
    method,
    sendsBody,
  };
};

const curlMethodOf = (parsed: ParsedWords): string => {
  const explicit = methodOf(parsed, CurlMethodOptions);
  if (explicit !== undefined) {
    return explicit;
  }
  if (hasOption(parsed, CurlHeadOptions)) {
    return HttpMethod.Head;
  }
  if (hasOption(parsed, CurlGetOptions)) {
    return HttpMethod.Get;
  }
  if (hasOption(parsed, CurlUploadOptions)) {
    return HttpMethod.Put;
  }
  return hasOption(parsed, CurlBodyOptions) ? HttpMethod.Post : HttpMethod.Get;
};

const curlBodyTextsOf = (parsed: ParsedWords, source: BodySource): (null | string)[] => [
  ...optionValuesOf(parsed, CurlFileReadingOptions).map(value =>
    fileReferenceTextOf(value, source),
  ),
  ...optionValuesOf(parsed, CurlRawDataOptions),
  ...optionValuesOf(parsed, CurlUploadOptions).map(path => bodyTextFrom(path, source)),
];

const curlRequestOf = (args: readonly string[], source: BodySource): ApiRequestParts | null => {
  const parsed = parsedWordsOf(args, CurlValuedOptions);
  const endpoint = firstApiEndpointOf([
    ...parsed.positionals,
    ...optionValuesOf(parsed, CurlUrlOptions),
  ]);
  if (endpoint === null) {
    return null;
  }
  const body = bodyReadOf(curlBodyTextsOf(parsed, source));
  return {
    bodyIsKnown: body.isKnown,
    endpoint,
    fields: new Map(body.entries),
    fieldsInQuery: false,
    inlineGraphQlQuery: null,
    method: curlMethodOf(parsed),
    sendsBody: hasOption(parsed, CurlBodyOptions) || hasOption(parsed, CurlUploadOptions),
  };
};

const wgetRequestOf = (args: readonly string[], source: BodySource): ApiRequestParts | null => {
  const parsed = parsedWordsOf(args, WgetValuedOptions);
  const endpoint = firstApiEndpointOf(parsed.positionals);
  if (endpoint === null) {
    return null;
  }
  const texts = [
    ...optionValuesOf(parsed, WgetDataOptions),
    ...optionValuesOf(parsed, WgetFileOptions).map(path => bodyTextFrom(path, source)),
  ];
  const body = bodyReadOf(texts);
  return {
    bodyIsKnown: body.isKnown,
    endpoint,
    fields: new Map(body.entries),
    fieldsInQuery: false,
    inlineGraphQlQuery: null,
    method:
      methodOf(parsed, WgetMethodOptions) ?? (texts.length > 0 ? HttpMethod.Post : HttpMethod.Get),
    sendsBody: texts.length > 0,
  };
};

const fileItemRead = (text: null | string, entriesOf: (text: string) => FieldEntry[]): ItemRead =>
  text === null
    ? { entries: [], isKnown: false, sendsBody: true }
    : { entries: entriesOf(text), isKnown: true, sendsBody: true };

const HttpieItemReaders: ReadonlyMap<string, HttpieItemReader> = new Map<string, HttpieItemReader>([
  [':', () => NoBody],
  ['==', () => NoBody],
  ['=', ({ key, value }) => ({ entries: [[key, value]], isKnown: true, sendsBody: true })],
  [
    ':=',
    ({ key, value }) => ({
      entries: jsonItemFieldEntriesOf({ key, text: value }),
      isKnown: true,
      sendsBody: true,
    }),
  ],
  [
    '=@',
    ({ key, value }, source) => fileItemRead(bodyTextFrom(value, source), text => [[key, text]]),
  ],
  [
    ':=@',
    ({ key, value }, source) =>
      fileItemRead(bodyTextFrom(value, source), text => jsonItemFieldEntriesOf({ key, text })),
  ],
  ['@', () => ({ entries: [], isKnown: true, sendsBody: true })],
]);

const httpieItemReadOf = (word: string, source: BodySource): ItemRead => {
  const match = HttpieItemPattern.exec(word);
  const key = match?.at(1);
  const value = match?.at(3);
  const reader = HttpieItemReaders.get(match?.at(2) ?? '');
  if (key === undefined || value === undefined || reader === undefined) {
    return NoBody;
  }
  return reader({ key, value }, source);
};

const httpieItemReadsOf = (words: readonly string[], source: BodySource): ItemRead[] => {
  const reads = words.map(word => httpieItemReadOf(word, source));
  if (reads.some(read => read.sendsBody) || source.stdin === null) {
    return reads;
  }
  return [{ ...bodyReadOf([source.stdin]), sendsBody: true }];
};

const httpieMethodOf = (methodWord: string | undefined, sendsBody: boolean): string => {
  if (methodWord !== undefined && HttpieMethodWord.test(methodWord)) {
    return methodWord;
  }
  return sendsBody ? HttpMethod.Post : HttpMethod.Get;
};

const httpieRequestOf = (args: readonly string[], source: BodySource): ApiRequestParts | null => {
  const { positionals } = parsedWordsOf(args, HttpieValuedOptions);
  const urlIndex = positionals.findIndex(word => apiEndpointOf(word) !== null);
  const endpoint = apiEndpointOf(positionals.at(urlIndex) ?? '');
  if (urlIndex === -1 || endpoint === null) {
    return null;
  }
  const reads = httpieItemReadsOf(positionals.slice(urlIndex + 1), source);
  const sendsBody = reads.some(read => read.sendsBody);
  return {
    bodyIsKnown: reads.every(read => read.isKnown),
    endpoint,
    fields: new Map(reads.flatMap(read => read.entries)),
    fieldsInQuery: false,
    inlineGraphQlQuery: null,
    method: httpieMethodOf(urlIndex > 0 ? positionals.at(urlIndex - 1) : undefined, sendsBody),
    sendsBody,
  };
};

const ApiClientReaders: ReadonlyMap<string, ApiClientReader> = new Map([
  ['curl', curlRequestOf],
  ['gh', ghApiRequestOf],
  ['http', httpieRequestOf],
  ['https', httpieRequestOf],
  ['wget', wgetRequestOf],
  ['xh', httpieRequestOf],
]);

/**
 * Reads the GitHub API request a `gh api`, curl, wget, httpie or xh run sends, or returns null
 * where the run is none of these or names no GitHub API endpoint.
 *
 * Each client is read on its own terms: only httpie and xh accept a bare uppercase word as the
 * method, so a bare verb counts as one for them alone, and curl reads `@` literally under
 * `--data-raw`, so that option never names a body file.
 *
 * A body that fails to parse as JSON is reported on stderr, because a hook's stdout carries its
 * decision to the harness.
 */
export const apiRequestPartsOf = (run: GitHubApiRun): ApiRequestParts | null => {
  const program = run.words.at(0);
  const reader = program === undefined ? undefined : ApiClientReaders.get(basename(program));
  return reader === undefined ? null : reader(run.words.slice(1), run);
};
