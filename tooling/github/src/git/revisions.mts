import { git, gitBytes, gitOrNull, OutputByteCeiling } from './runner.mts';

/**
 * Returns a file's contents at a revision, or null where the revision does not hold the file or
 * cannot be resolved.
 *
 * @param {string} cwd A directory inside the checkout to read from.
 * @param {string} revision The commit, branch or tree to read the file at.
 * @param {string} path The file's path from the repository root.
 *
 * @returns {null | string} The file's contents, or null.
 */
export const fileAtRevision = (cwd: string, revision: string, path: string): null | string =>
  gitOrNull(['show', `${revision}:${path}`], { cwd });

/**
 * Defines a path to read at a revision.
 */
export interface RevisionPath {
  readonly path: string;
  readonly revision: string;
}

/**
 * Defines a path read at a revision, with what the revision holds there.
 */
export interface FileAtRevision extends RevisionPath {
  /**
   * The file's contents, or null where the revision holds no file at the path.
   */
  readonly content: null | string;
}

/**
 * Defines the header `git cat-file --batch` prints above an object it found: the object's id, its
 * type, and its size in bytes.
 */
const ObjectHeader = /^[\da-f]+ (\w+) (\d+)$/;

/**
 * Defines the most body bytes one `git cat-file --batch` call is asked to print: a quarter of the
 * runner's output ceiling, so the headers of a request list of any length stay inside it too.
 */
const BatchBodyBytes = OutputByteCeiling / 4;

const requestLinesOf = (requests: readonly RevisionPath[]): string =>
  requests.map(({ path, revision }) => `${revision}:${path}\n`).join('');

/**
 * Splits requests into consecutive runs whose objects together hold no more than the budget, each
 * run read by one call. A request git cannot resolve weighs nothing, and one object larger than the
 * budget is a run of its own.
 */
const batchesOf = (
  cwd: string,
  requests: readonly RevisionPath[],
  budget: number,
): RevisionPath[][] => {
  const sizes = git(['cat-file', '--batch-check=%(objectsize)'], {
    cwd,
    input: requestLinesOf(requests),
  }).split('\n');
  const batches: RevisionPath[][] = [];
  let current: RevisionPath[] = [];
  let weight = 0;
  for (const [index, request] of requests.entries()) {
    const size = Number(sizes.at(index));
    const bytes = Number.isInteger(size) ? size : 0;
    if (current.length > 0 && weight + bytes > budget) {
      batches.push(current);
      current = [];
      weight = 0;
    }
    current.push(request);
    weight += bytes;
  }
  batches.push(current);
  return batches;
};

const readBatch = (cwd: string, requests: readonly RevisionPath[]): FileAtRevision[] => {
  const output = gitBytes(['cat-file', '--batch'], { cwd, input: requestLinesOf(requests) });
  let offset = 0;
  return requests.map(request => {
    const end = output.indexOf('\n', offset);
    const header = ObjectHeader.exec(output.subarray(offset, end).toString());
    offset = end + 1;
    if (header === null) {
      return { ...request, content: null };
    }
    const size = Number(header.at(2));
    const body = output.subarray(offset, offset + size);
    offset += size + 1;
    return { ...request, content: header.at(1) === 'blob' ? body.toString() : null };
  });
};

/**
 * Reads many files at their revisions in as few `git cat-file --batch` calls as their sizes allow,
 * each as {@link fileAtRevision} reads one.
 *
 * Git answers a request it cannot resolve with a line naming it and no body, and any other with a
 * header whose size counts the body's bytes, so the output is walked as bytes and only each body is
 * decoded. The objects' sizes are read first and the requests split into calls that each print a
 * bounded amount, because one call over a long-lived branch's whole change set can print more than
 * the runner accepts, and the runner throws rather than truncating.
 *
 * @param {string} cwd A directory inside the checkout to read from.
 * @param {readonly RevisionPath[]} requests The files to read, each at its own revision.
 * @param {number} [budget=BatchBodyBytes] The most object bytes one call is asked to print.
 *
 * @throws {CommandError} If git cannot run in the directory.
 *
 * @returns {FileAtRevision[]} Each request with what its revision holds, in the order given.
 */
export const filesAtRevisions = (
  cwd: string,
  requests: readonly RevisionPath[],
  budget: number = BatchBodyBytes,
): FileAtRevision[] =>
  requests.length === 0
    ? []
    : batchesOf(cwd, requests, budget).flatMap(batch => readBatch(cwd, batch));

/**
 * Defines the checkout and the revision a lookup of one or more paths reads.
 */
export interface RevisionLookupOptions {
  /**
   * A directory inside the checkout to read from.
   */
  readonly cwd: string;
  /**
   * The commit, branch or tree the paths are looked up in.
   */
  readonly revision: string;
}

/**
 * Resolves each path to the object a revision holds there, directories included, leaving out a path
 * the revision holds nothing at, in one `git cat-file --batch-check` call.
 *
 * The command `git ls-tree` cannot resolve a directory reliably: given it beside a path inside it,
 * git descends into the directory and lists what is inside in its place, so the directory never
 * appears under its own path.
 *
 * @param {readonly string[]} paths The paths from the repository root.
 * @param {RevisionLookupOptions} options The checkout and the revision to look in.
 *
 * @throws {CommandError} If git cannot run in the directory.
 *
 * @returns {Map<string, string>}
 *   Each path the revision holds, spelled as it was given, mapped to its object id.
 */
export const objectsAtRevision = (
  paths: readonly string[],
  { cwd, revision }: RevisionLookupOptions,
): Map<string, string> => {
  if (paths.length === 0) {
    return new Map();
  }
  const lines = git(['cat-file', '--batch-check=%(objectname)'], {
    cwd,
    input: paths.map(path => `${revision}:${path}\n`).join(''),
  }).split('\n');
  return new Map(
    paths
      .map((path, index) => [path, lines.at(index)] as const)
      .filter(
        (pair): pair is readonly [string, string] =>
          pair[1] !== undefined && !pair[1].endsWith(' missing'),
      ),
  );
};

/**
 * Returns the paths among those given that a revision holds an object at, read in one
 * `git cat-file --batch-check` call.
 *
 * @param {string} cwd A directory inside the checkout to read from.
 * @param {string} revision The commit, branch or tree to look in.
 * @param {readonly string[]} paths The paths from the repository root.
 *
 * @throws {CommandError} If git cannot run in the directory.
 *
 * @returns {Set<string>} The paths the revision holds, spelled as they were given.
 */
export const pathsAtRevision = (
  cwd: string,
  revision: string,
  paths: readonly string[],
): Set<string> => new Set(objectsAtRevision(paths, { cwd, revision }).keys());

/**
 * Reports whether a revision holds a file or a directory at a path.
 *
 * @param {string} path The path from the repository root.
 * @param {RevisionLookupOptions} options The checkout and the revision to look in.
 *
 * @throws {CommandError} If git cannot run in the directory.
 *
 * @returns {boolean} Whether the revision holds an object at the path.
 */
export const existsAt = (path: string, options: RevisionLookupOptions): boolean =>
  objectsAtRevision([path], options).has(path);

/**
 * Returns the id of the object a revision holds at a path, or null where it holds nothing there.
 *
 * @param {string} path The path from the repository root.
 * @param {RevisionLookupOptions} options The checkout and the revision to look in.
 *
 * @throws {CommandError} If git cannot run in the directory.
 *
 * @returns {null | string} The object id, or null.
 */
export const blobHashAt = (path: string, options: RevisionLookupOptions): null | string =>
  objectsAtRevision([path], options).get(path) ?? null;

interface ResolveCommitOptions {
  /**
   * A directory inside the checkout to resolve in.
   */
  readonly cwd: string;
}

/**
 * Resolves a revision to the commit it names, or null where it names none: an unknown ref, an
 * object that is not a commit, or a directory git cannot read.
 *
 * @param {string} revision The branch, tag, ref or commit to resolve.
 * @param {ResolveCommitOptions} options The checkout to resolve in.
 *
 * @returns {null | string} The commit's full id, or null.
 */
export const resolveCommit = (revision: string, { cwd }: ResolveCommitOptions): null | string =>
  gitOrNull(['rev-parse', '--verify', '--quiet', `${revision}^{commit}`], { cwd })?.trim() ?? null;

/**
 * Defines a reader of files at revisions that fetches many in one git call and keeps what it read.
 */
export interface BlobReader {
  /**
   * The fetch of every file not yet read in one git call, so the reads that follow are lookups.
   */
  readonly prefetch: (requests: readonly RevisionPath[]) => void;
  /**
   * A file's contents at a revision, empty where the revision holds no file there, and fetched
   * alone where no prefetch covered it.
   */
  readonly read: (revision: string, path: string) => string;
}

const keyOf = ({ path, revision }: RevisionPath): string => `${revision}:${path}`;

/**
 * Creates a reader of files at revisions over one checkout.
 *
 * A plan weighs every changed file across two trees, so reading each one with its own `git show`
 * costs two processes per changed file on every plan.
 *
 * @param {string} cwd A directory inside the checkout to read from.
 *
 * @returns {BlobReader} A reader holding nothing until its first fetch.
 */
export const createBlobReader = (cwd: string): BlobReader => {
  const held = new Map<string, null | string>();
  const fetch = (requests: readonly RevisionPath[]): void => {
    const unread = [...new Map(requests.map(request => [keyOf(request), request])).values()].filter(
      request => !held.has(keyOf(request)),
    );
    for (const file of filesAtRevisions(cwd, unread)) {
      held.set(keyOf(file), file.content);
    }
  };
  return {
    prefetch: fetch,
    read: (revision, path) => {
      const key = keyOf({ path, revision });
      if (!held.has(key)) {
        fetch([{ path, revision }]);
      }
      return held.get(key) ?? '';
    },
  };
};
