import { describe, expect, it } from 'vitest';

import { apiRefusal, gitRefusal } from '../../live/github/policy.mts';

const Own = 'nickmflorin/fool-demo';

const refused = (method: string, url: string, body = ''): null | string =>
  apiRefusal({ body, method, url }, Own);

const graphql = (query: string, variables: Record<string, unknown> = {}): null | string =>
  refused('POST', '/graphql', JSON.stringify({ query, variables }));

describe('apiRefusal', () => {
  it.each([
    ['GET', '/user'],
    ['GET', `/repos/${Own}`],
    ['GET', '/repos/NickMFlorin/Fool-Demo/pulls/11'],
    ['GET', `/repos/${Own}/pulls/11/comments?per_page=100`],
    ['POST', `/repos/${Own}/pulls`],
    ['POST', `/repos/${Own}/pulls/11/reviews`],
    ['PATCH', `/repos/${Own}/issues/comments/7`],
    ['PUT', `/repos/${Own}/pulls/11/merge`],
    ['DELETE', `/repos/${Own}/pulls/comments/7`],
    ['DELETE', `/repos/${Own}/git/refs/heads/fix/one`],
    ['GET', `/search/issues?q=repo:${Own}+is:open`],
  ])('sends on %s %s', (method, url) => {
    expect(refused(method, url)).toBeNull();
  });

  it.each([
    ['GET', '/repos/other/place'],
    ['GET', `/repos/${Own}-other/pulls`],
    ['GET', `/repos/${Own}/../../other/place`],
    ['GET', `/repos/${Own}/%2e%2e/%2e%2e/other/place`],
    ['GET', '/user/repos'],
    ['GET', '/user/emails'],
    ['GET', '/search/issues?q=is:open'],
    ['GET', `/search/issues?q=repo:${Own}+repo:other/place`],
    ['GET', `/search/code?q=repo:${Own}`],
    ['GET', `/repos/${Own}/actions/secrets`],
    ['PUT', `/repos/${Own}/actions/secrets/TOKEN`],
    ['GET', `/repos/${Own}/hooks`],
    ['GET', `/repos/${Own}/collaborators`],
    ['GET', `/repos/${Own}/branches/main/protection`],
    ['DELETE', `/repos/${Own}`],
    ['PATCH', `/repos/${Own}`],
    ['PUT', `/repos/${Own}/collaborators/someone`],
    ['POST', `/repos/${Own}/hooks`],
    ['POST', `/repos/${Own}/keys`],
    ['PUT', `/repos/${Own}/contents/README.md`],
    ['PATCH', `/repos/${Own}/git/refs/heads/main`],
    ['DELETE', `/repos/${Own}/git/refs/heads/main`],
    ['POST', '/user/repos'],
    ['POST', '/gists'],
  ])('does not send on %s %s', (method, url) => {
    expect(refused(method, url)).not.toBeNull();
  });

  it('creates branches and no other ref', () => {
    const create = (ref: string): null | string =>
      refused('POST', `/repos/${Own}/git/refs`, JSON.stringify({ ref, sha: 'abc' }));

    expect(create('refs/heads/fix/one')).toBeNull();
    expect(create('refs/heads/main')).not.toBeNull();
    expect(create('refs/tags/v1')).not.toBeNull();
  });

  it('reads this repository over GraphQL, named in the query or in its variables', () => {
    expect(
      graphql(`
        {
          repository(owner: "nickmflorin", name: "fool-demo") {
            id
          }
        }
      `),
    ).toBeNull();
    const query = 'query Q($o: String!, $n: String!) { repository(owner: $o, name: $n) { id } }';
    expect(graphql(query, { n: 'fool-demo', o: 'nickmflorin' })).toBeNull();
    expect(graphql(query, { n: 'place', o: 'other' })).toContain('other/place');
  });

  it.each([
    'query Q($o: String = "other") { repository(owner: $o, name: "place") { id } }',
    '{ viewer { login } other: repository(owner: "other", name: "place") { id } }',
    '{ ...All } fragment All on Query { repository(owner: "other", name: "place") { id } }',
    '{ organization(login: "other") { id } }',
    '{ search(query: "is:pr", type: ISSUE, first: 1) { issueCount } }',
    'mutation { deleteRef(input: { refId: "x" }) { clientMutationId } }',
    'mutation { addComment(input: {}) { id } deleteRepository(input: {}) { id } }',
    'this is not GraphQL {',
  ])('does not send on %s', query => {
    expect(graphql(query)).not.toBeNull();
  });

  it('sends on what the skills change', () => {
    expect(
      graphql('mutation { resolveReviewThread(input: { threadId: "x" }) { thread { id } } }'),
    ).toBeNull();
  });
});

const packet = (text: string): string => (text.length + 4).toString(16).padStart(4, '0') + text;

const push = (...refs: string[]): Buffer =>
  Buffer.from(
    refs
      .map((ref, index) =>
        packet(
          `${'0'.repeat(40)} ${'a'.repeat(40)} ${ref}${index === 0 ? '\0 report-status' : ''}\n`,
        ),
      )
      .join('') + '0000PACK',
  );

describe('gitRefusal', () => {
  const receive = (body: Buffer): null | string =>
    gitRefusal({ body, method: 'POST', url: `/${Own}.git/git-receive-pack` }, Own);

  it('pushes branches, and nothing to main or to a tag', () => {
    expect(receive(push('refs/heads/fix/one', 'refs/heads/fix/two'))).toBeNull();
    expect(receive(push('refs/heads/fix/one', 'refs/heads/main'))).toContain('main');
    expect(receive(push('refs/tags/v1'))).not.toBeNull();
    expect(receive(Buffer.from('not a push'))).not.toBeNull();
  });

  it('fetches from this repository alone', () => {
    const fetched = (url: string): null | string =>
      gitRefusal({ body: Buffer.alloc(0), method: 'GET', url }, Own);

    expect(fetched(`/${Own}.git/info/refs?service=git-upload-pack`)).toBeNull();
    expect(fetched('/other/place.git/info/refs?service=git-upload-pack')).not.toBeNull();
    expect(fetched(`/${Own}/settings`)).not.toBeNull();
  });
});
