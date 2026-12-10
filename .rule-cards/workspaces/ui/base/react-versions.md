<!-- Generated from .rule-library/workspaces/ui/base/react-versions.md by `yarn rules:build` — edit the library file, never this one. Rule body: 0978a15d0270 -->

# React 19 Is the Surface, and the Themekit Theme Is the Exception

- **The package is written to React 19, including in primitives under `src/components/`.**
- **The React 18 theme imports components from `./components/react-18`, helpers from `./lib`, and a type only from `./components/icons`.**
- **The `./components/react-18` `index.ts` re-exports exactly the primitives the theme renders, each from its own file and never through its group's barrel.**
- **`src/features/<domain>/` is never imported by the theme.**
- **A piece the theme needs moves down into `src/components/`, is written without an API React 18 lacks, and is added to the `./components/react-18` barrel.**
- **A module the theme compiles may read a context, and reads it with `useContext`, never `use`.**
- **Each `useContext` read in a module the theme compiles carries one `eslint-disable-next-line @eslint-react/no-use-context` directive, whose `--` explanation names the React 18 compile, and is never exempted with a config-level entry in `ui/base/eslint.config.mjs`.**

Full rule: .rule-library/workspaces/ui/base/react-versions.md
