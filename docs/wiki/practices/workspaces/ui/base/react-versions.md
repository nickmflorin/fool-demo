<!-- Rule-sync: 0978a15d0270 -->

# React 19 Is the Surface, and the Themekit Theme Is the Exception

<!-- illustrative-paths: packages/auth -->

This page argues why `@ui/base` is written to React 19 although one of its consumers compiles it
under React 18, and what keeps that consumer working. The rule does not reach a test file: a
`*.test.*` or `*.spec.*` file is outside it.

## Content

`@ui/base` is shared by four applications, and that is not a promise of one React. This package has
no build step, so a consumer compiles its source with whatever React it pins, and the four do not
agree: the three React Router applications pin React 19, while `packages/auth` pins
`catalog:react18`, because Themekit builds the login theme against React 18. The `react` peer range
is `>=18`, which is what lets that consumer install at all, and it is also what stops the manifest
from saying anything useful: a range admitting 18 describes a package whose every module works on
18, and this is not one.

What the package is actually written to is React 19, and the three forms that means are
[Composition](../../../code-quality/react/composition.md)'s. `ui/base/eslint.config.mjs` loads the
`configs/react-19` overlay, and `docs/wiki/practices/monorepo/guardrails/eslint.md` owns what that
overlay bans. The overlay refuses `useContext` and `<Context.Provider>` at `error`. That reaches the
primitives as much as the features: a component under `src/components/` that the theme does not
compile reads its context with `use` like anything else, so "a primitive is safe on React 18" was
never the guarantee.

The real guarantee is narrower: every module the theme imports uses no API React 18 lacks. The theme
imports components from `./components/react-18`, helpers from `./lib`, and a type only from
`./components/icons`. A type import still brings every module it reaches into the theme's typecheck,
so all three hold to React 18. The components subpath's `index.ts` re-exports exactly the primitives
the theme renders, each from its own file. It cannot be the group barrels the applications import,
because a group re-exports everything of its kind, React 19 modules included, and a theme importing
a group compiles every module its barrel names rather than only the primitive it wanted. A feature
is never in the set, and it is the one part of the package where saying so costs nothing: a domain
exists for the applications, and all three of them are on 19.

The set is checked rather than hand-kept. `auth`'s tsconfig resolves `@types/react` to the theme's
own React 18 copy, so `yarn workspace auth typecheck` fails on a React 19 API anywhere the barrel
reaches, before the theme is built.

```typescript
// src/components/buttons/index.ts, declared here for the example: the group's barrel names the
// button beside a link provider that reads context with `use`, which React 18 does not have.
export { Button } from './Button';
export { LinkProvider } from './LinkProvider';

// src/components/react-18/index.ts: the theme's subpath names the button from its own file, and
// nothing else of the group.
export { Button } from '../buttons/Button';

// Disallowed: the buttons group also re-exports a link provider that reads context with `use`, so
// the theme compiles a call React 18 does not have.
import { Button } from '@ui/base/components/buttons/legacy';

// Correct: the theme's own subpath re-exports the button from its file, and nothing else of the
// group reaches the theme.
import { Button } from '@ui/base/components/react-18';
```

A piece the theme needs therefore moves down into `src/components/`, written without an API React 18
lacks, and joins the barrel. The alternative is a second spelling of one primitive per React major,
with nothing to keep the two in step.

```tsx
// src/components/feedback/StatusNotice.tsx

type NoticeTone = 'error' | 'info';

interface StatusNoticeProps {
  readonly children: ReactNode;
  readonly tone: NoticeTone;
}

const NoticeToneContext = createContext<NoticeTone>('info');

// Correct: the tone arrives as a prop, so the notice compiles under React 18 and can join the
// theme's barrel.
export const StatusNotice: FC<StatusNoticeProps> = ({ children, tone }) => (
  <div data-tone={tone} role='status'>
    {children}
  </div>
);

// Disallowed: the tone is read from a context with `use`, which React 18 lacks, so the theme's
// typecheck fails as soon as its barrel names this file.
export const StatusNotice: FC<Omit<StatusNoticeProps, 'tone'>> = ({ children }) => {
  const tone = use(NoticeToneContext);
  return (
    <div data-tone={tone} role='status'>
      {children}
    </div>
  );
};
```

### Reading a Context in a Module the Theme Compiles

A module the theme compiles may still read a context, because what React 18 lacks is the `use` hook
rather than context itself. React 18 does not export `use`, so a named import of it throws when the
module initializes, while `useContext` runs under both majors. Such a module therefore reads its
context with `useContext`, and every other module of the package keeps `use`, which
`@eslint-react/no-use-context` requires of it.

```tsx
// src/components/feedback/StatusIcon.tsx, compiled by the theme through its barrel.

interface StatusIconProps {
  readonly label: string;
}

const NoticeToneContext = createContext<NoticeTone>('info');

// Correct: `useContext` exists in React 18 and 19, so the module loads under both.
export const StatusIcon: FC<StatusIconProps> = ({ label }) => {
  const tone = useContext(NoticeToneContext);
  return <span aria-label={label} data-tone={tone} />;
};

// Disallowed: React 18 does not export `use`, so the named import throws when the theme loads the
// module.
export const StatusIcon: FC<StatusIconProps> = ({ label }) => {
  const tone = use(NoticeToneContext);
  return <span aria-label={label} data-tone={tone} />;
};
```

Each such read carries one `eslint-disable-next-line @eslint-react/no-use-context` directive, whose
`--` explanation names the React 18 compile, and the module is never exempted in
`ui/base/eslint.config.mjs`. The rule is `Limited` in the disable catalog of
[ESLint](../../../code-quality/guardrails/eslint.md) for this read alone. A directive covers the one
line it sits on, so a second read added to the module still reports until it is justified on its
own, and a directive whose read is gone fails as unused. A config-level entry turning the rule off
for the file would hide every later read in it and would never report as stale.

```tsx
// src/components/feedback/StatusIcon.tsx, compiled by the theme through its barrel.

// Correct: the directive covers the one read, and its explanation names the React 18 compile.
export const StatusIcon: FC<StatusIconProps> = ({ label }) => {
  /* eslint-disable-next-line @eslint-react/no-use-context -- the theme compiles this module under
     React 18, which does not export `use`. */
  const tone = useContext(NoticeToneContext);
  return <span aria-label={label} data-tone={tone} />;
};

// Disallowed: the read carries no directive, and the workspace config turns the rule off for the
// whole file, so a later read added to it goes unreported.
export const StatusIcon: FC<StatusIconProps> = ({ label }) => {
  const tone = useContext(NoticeToneContext);
  return <span aria-label={label} data-tone={tone} />;
};

const ThemeContextReadExemption = {
  files: ['src/components/feedback/StatusIcon.tsx'],
  rules: { '@eslint-react/no-use-context': 'off' },
};
```
