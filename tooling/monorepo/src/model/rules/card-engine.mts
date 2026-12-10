import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import type { IRequirementsCard } from './types.mts';

/**
 * Defines the states a rule's card file can be in on disk, measured against the text its card
 * generates.
 */
export const CardFileState = Object.freeze({
  Current: 'current',
  Missing: 'missing',
  Stale: 'stale',
} as const);

export type CardFileState = (typeof CardFileState)[keyof typeof CardFileState];

/**
 * Keeps one rule's card file on disk in line with the text its card generates.
 */
export class CardEngine {
  readonly #card: IRequirementsCard;
  readonly #file: string;

  public constructor(card: IRequirementsCard, file: string) {
    this.#card = card;
    this.#file = file;
  }

  public get state(): CardFileState {
    if (!existsSync(this.#file)) {
      return CardFileState.Missing;
    }
    return readFileSync(this.#file, 'utf8') === this.#card.fileText
      ? CardFileState.Current
      : CardFileState.Stale;
  }

  public write(): void {
    if (this.state === CardFileState.Current) {
      return;
    }
    mkdirSync(dirname(this.#file), { recursive: true });
    writeFileSync(this.#file, this.#card.fileText);
  }
}
