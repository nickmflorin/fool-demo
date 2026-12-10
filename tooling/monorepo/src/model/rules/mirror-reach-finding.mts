import type { IMirrorReachFinding, MirrorReachFindingSources } from './types.mts';

/**
 * Reports one set of tracked paths that match the same Copilot mirrors, with the bytes those
 * mirrors total.
 */
export class MirrorReachFinding implements IMirrorReachFinding {
  readonly #sources: MirrorReachFindingSources;

  private constructor(sources: MirrorReachFindingSources) {
    this.#sources = sources;
  }

  public get bytes(): number {
    return this.#sources.bytes;
  }

  public get path(): string {
    return this.#sources.path;
  }

  public get pathCount(): number {
    return this.#sources.pathCount;
  }

  public get stems(): readonly string[] {
    return this.#sources.stems;
  }

  public static of(sources: MirrorReachFindingSources): MirrorReachFinding {
    return new MirrorReachFinding(sources);
  }

  public describe(ceilingBytes: number): string {
    const others =
      this.pathCount > 1 ? ` (and ${this.pathCount - 1} more with the same matches)` : '';
    const measure = `${this.bytes} bytes against a ceiling of ${ceilingBytes}`;
    return `${this.path}${others}: ${measure}, matching ${this.stems.join(', ')}`;
  }
}
