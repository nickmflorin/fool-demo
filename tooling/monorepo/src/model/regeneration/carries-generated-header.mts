import picomatch from 'picomatch';

import {
  GeneratedHeaderExemptions,
  GeneratedHeaderPatterns,
} from '../../config/generated-headers.mts';
import { Lazy } from '../base/index.mts';

const IsExempt = new Lazy(() =>
  picomatch(
    GeneratedHeaderExemptions.map(({ pattern }) => pattern),
    { dot: true },
  ),
);

/**
 * Tests whether one of a file's leading lines carries a generated-file header, unless an exemption
 * names the file.
 */
export const carriesGeneratedHeader = (path: string, leadingLines: readonly string[]): boolean =>
  !IsExempt.value(path) &&
  leadingLines.some(line => GeneratedHeaderPatterns.some(pattern => pattern.test(line)));
