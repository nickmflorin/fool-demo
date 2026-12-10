import type { StatuslineConfig } from '../config.mts';
import type { PendingDecisions } from '../indicators/pending-decisions.mts';
import type { UnsavedWork } from '../indicators/unsaved-work.mts';
import type { Palette } from '../render/palette.mts';

import {
  formatDecisions,
  isString,
  UnsavedLabel,
  unsavedSummaryOf,
} from '../indicators/readings.mts';

const ConvoLabel = 'convo';

interface IndicatorsRowOptions {
  readonly config: StatuslineConfig;
  readonly decisions: PendingDecisions;
  readonly gutter: number;
  readonly unsavedWork: UnsavedWork;
}

/**
 * Renders the last row of the status line, which shows how many decisions are pending and whether
 * the checkout holds work that is not saved.
 */
export class IndicatorsRow {
  private readonly config: StatuslineConfig;
  private readonly decisions: PendingDecisions;
  private readonly gutter: number;
  private readonly unsavedWork: UnsavedWork;

  constructor({ config, decisions, gutter, unsavedWork }: IndicatorsRowOptions) {
    this.config = config;
    this.decisions = decisions;
    this.gutter = gutter;
    this.unsavedWork = unsavedWork;
  }

  public render(palette: Palette): string {
    const indicators = [
      this.config.shows('decisions') ? this.decisionsIndicator(palette) : null,
      this.config.shows('unsaved') ? this.unsavedIndicator(palette) : null,
    ].filter(isString);
    if (indicators.length === 0) {
      return '';
    }
    return (
      palette.dim(ConvoLabel) +
      ' '.repeat(Math.max(0, this.gutter - ConvoLabel.length)) +
      indicators.join(palette.bar)
    );
  }

  private decisionsIndicator(palette: Palette): string {
    const counts = this.decisions.read();
    const text = formatDecisions(counts);
    if (counts === null) {
      return palette.dirty(text);
    }
    return counts.blocking + counts.waiting > 0 ? palette.emphasis(text) : palette.gray(text);
  }

  private unsavedIndicator(palette: Palette): string {
    const summary = unsavedSummaryOf(this.unsavedWork);
    const colored = this.unsavedWork.isSafe ? palette.gray(summary) : palette.dirty(summary);
    return `${UnsavedLabel}: ${colored}`;
  }
}
