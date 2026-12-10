const SecretPatterns: readonly RegExp[] = [
  /(?:ghs_|ghp_|sk-ant-)[A-Za-z0-9_-]{8,}/,
  /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/,
];

/**
 * Detects a credential in text: a GitHub token, an Anthropic API key, a JSON Web Token, or one of
 * the exact values the scan was built with.
 *
 * The `ghs_` and `ghp_` prefixes are GitHub's installation-token and personal-access-token formats,
 * and `sk-ant-` is Anthropic's API-key format. A JSON Web Token starts with `eyJ` because its
 * base64url header decodes from `{"`.
 */
export class SecretScan {
  readonly #exact: readonly string[];

  private constructor(exact: readonly string[]) {
    this.#exact = exact;
  }

  public static of(exact: readonly string[] = []): SecretScan {
    return new SecretScan(exact);
  }

  public detects(text: string): boolean {
    return (
      SecretPatterns.some(pattern => pattern.test(text)) ||
      this.#exact.some(value => value !== '' && text.includes(value))
    );
  }
}
