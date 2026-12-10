import { readFileSync, writeFileSync } from 'node:fs';

import { HeadByteCount } from '@tooling/monorepo/config/sweeps';

const ByteOrderMark = '﻿';
const WindowsLineEnding = /\r\n/gu;
const UnixLineEnding = /\n/gu;

interface SourceFileTextParts {
  readonly absolutePath: string;
  readonly hasBom: boolean;
  readonly head: string;
  readonly unmarked: string;
}

/**
 * An {@link Error} that reports a file's bytes are not valid UTF-8.
 */
export class SourceFileDecodeError extends Error {
  public readonly absolutePath: string;

  constructor(absolutePath: string, cause: unknown) {
    super(String(Reflect.get(Object(cause), 'message')), { cause });
    this.name = 'SourceFileDecodeError';
    this.absolutePath = absolutePath;
  }
}

/**
 * Defines what {@link SourceFileText.read} yields.
 */
export type SourceFileRead =
  | { readonly error: SourceFileDecodeError; readonly file?: never }
  | { readonly error?: never; readonly file: SourceFileText };

/**
 * Owns a source file's text with its byte order mark and line endings set aside.
 */
export class SourceFileText {
  public readonly absolutePath: string;
  public readonly hasMixedLineEndings: boolean;
  /**
   * The first bytes of the file as text, byte order mark included.
   */
  public readonly head: string;
  /**
   * The file's text with its byte order mark removed and its line endings normalized to `\n`.
   */
  public readonly text: string;
  private readonly hasBom: boolean;
  private readonly isCrlf: boolean;

  private constructor({ absolutePath, hasBom, head, unmarked }: SourceFileTextParts) {
    this.absolutePath = absolutePath;
    this.hasBom = hasBom;
    this.head = head;
    this.isCrlf = unmarked.includes('\r\n');
    this.hasMixedLineEndings =
      this.isCrlf && unmarked.split('\n').length !== unmarked.split('\r\n').length;
    this.text = this.isCrlf ? unmarked.replace(WindowsLineEnding, '\n') : unmarked;
  }

  /**
   * Reads the file at the path, returning a {@link SourceFileDecodeError} where its bytes are not
   * valid UTF-8.
   */
  public static read(absolutePath: string): SourceFileRead {
    const buffer = readFileSync(absolutePath);
    let decoded: string;
    try {
      decoded = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer);
    } catch (error) {
      return { error: new SourceFileDecodeError(absolutePath, error) };
    }
    const hasBom = decoded.startsWith(ByteOrderMark);
    return {
      file: new SourceFileText({
        absolutePath,
        hasBom,
        head: buffer.subarray(0, HeadByteCount).toString('utf8'),
        unmarked: hasBom ? decoded.slice(1) : decoded,
      }),
    };
  }

  /**
   * Writes the output to the file with its original byte order mark and line endings restored.
   */
  public write(output: string): void {
    writeFileSync(
      this.absolutePath,
      (this.hasBom ? ByteOrderMark : '') +
        (this.isCrlf ? output.replace(UnixLineEnding, '\r\n') : output),
    );
  }
}
