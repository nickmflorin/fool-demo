import { reactCatalogVersion } from '../../support/rules/react-versions.mjs';
import react from '../base/react.mjs';

/**
 * Defines the React version both plugins lint against: the 'react18' named catalog's react series,
 * derived from '.yarnrc.yml' so a catalog bump moves the settings with it.
 *
 * The version is pinned rather than 'detect' because the legacy plugin's detection path calls
 * 'context.getFilename()', which ESLint 10 removed, so 'detect' throws on the first component rule
 * to load rather than degrading.
 */
const ReactVersion = reactCatalogVersion({ catalog: 'react18' });

/**
 * Defines the React 18 overlay: the version-neutral React module plus the settings that tell both
 * plugins which major they are linting.
 *
 * It carries no rules of its own, and that asymmetry against 'configs/react-19' is the point. React
 * 18 is the baseline the shared module already describes; React 19 is what adds migration pressure
 * on top of it. Nothing here should grow rules unless a rule is correct on 18 and wrong on 19.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  ...react,
  {
    settings: {
      react: {
        version: ReactVersion,
      },
      'react-x': {
        version: ReactVersion,
      },
    },
  },
];
