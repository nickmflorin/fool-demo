<!-- Generated from .rule-library/code-quality/web-storage-access.md by `yarn rules:build` — edit the library file, never this one. Rule body: e14a8bd8efba -->

# Web Storage Access

Code that reads or writes `localStorage` or `sessionStorage` reads after hydration, through an
accessor that cannot throw, and stores only what the browser reads back. Which state may live in web
storage at all is `docs/wiki/practices/ui/design/url-state.md`.

## Storage Is Read After Hydration
- **Read storage behind a flag that turns true once the page has hydrated, in an event handler, or in a client-only subtree.**

## An Accessor Cannot Throw
- **Every accessor returns its default where the storage object is undefined**, which covers the server and a test that stubs it out.
- **Every read and write sits in a `try`/`catch`.**
- **A key is namespaced by app and carries a version, `kitchen:roster-hint:v1`.**
- **A change to the stored shape bumps the version**, so a value in the old shape is never parsed as the new one.

## A Value Is Only the Fields the Browser Reads Back
- **A value is never a token, personal data or a whole server object, only the fields the browser reads back.**

Full rule: .rule-library/code-quality/web-storage-access.md
