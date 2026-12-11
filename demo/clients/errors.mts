/**
 * A failed `gh` or `git` call of a demo client, whose message carries what the command printed.
 */
export class DemoClientError extends Error {
  public override readonly name = 'DemoClientError';
}
