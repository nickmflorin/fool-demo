<!-- Generated from .rule-library/code-quality/react-router/route-component-names.md by `yarn rules:build` — edit the library file, never this one. Rule body: fdbc9bf2f87b -->

# Route Component Names

A component a module under a frontend's `app/routes/` folder declares is named for what it renders,
and its name never ends in `Route`.

- **The rule reaches every component the route module declares**: its default export and every other component in the file.
- **A name never ends in `Route`**, because the folder the module sits in already says it is a route.
- **Where the plain name belongs to a component the module imports and renders, the route component takes the `Page` suffix**, never `Route`.
- **React Router's generated `Route` namespace is not a name the module declares**, so `Route.ComponentProps`, `Route.LoaderArgs` and its other members stay as they are.

Full rule: .rule-library/code-quality/react-router/route-component-names.md
