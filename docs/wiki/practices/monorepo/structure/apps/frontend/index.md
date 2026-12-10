# Frontends

This module sets where a module lives inside a frontend, the deployed application a person sees and
uses. It also records what React Router decides for the frontends that run in its framework mode,
and sets how a frontend writes a path to its own pages.

## Sections

1. [Frontend Parity](./parity.md): Frontends that render the same subject give it the same names and
   the same placement
2. [Frontend Source Layout](./layout.md): Where a module lives, decided by whether it is about one
   domain and which runtime loads it
3. [React Router Frontends](./react-router.md): The `app/` sources root, and the `.server` suffix
   that keeps a module out of the client bundle
4. [Internal Paths](./internal-paths.md): A path to one of the application's own pages comes from
   its page registry, and a routed frontend without a registry is carrying debt

## Content

A frontend is the one app sub-type that renders, so it shares a vocabulary with the UI packages:
`components/`, `features/` and `lib/` mean the same thing in both, and
[ui/](../../ui-workspaces/index.md) states them once. What a frontend adds is the consequence of
running a server: `domain/` for what both runtimes read and `server/` for what only one does.

The pages in this module divide on who decided the rule. [Frontend Source Layout](./layout.md) is
this repository's own answer to where a module goes, and it binds every frontend;
[Frontend Parity](./parity.md) is its own answer to how frontends that share a subject name and
place it, and [Internal Paths](./internal-paths.md) is its own answer to how a frontend writes a
path to its pages. [React Router Frontends](./react-router.md) is what a framework imposes on the
frontends that use it, and the set it binds is read from the manifests rather than listed: a
workspace declaring `@react-router/dev` is in framework mode and the rest are not.

The division between the pages is why `frontend/` is a directory rather than a page. A reader
working in the auth theme needs Frontend Source Layout and not React Router Frontends, and no
heading inside one page can make that as clear as two pages do.

### What Belongs Here

This module holds the requirements a deployed application with a user interface is held to, whether
they come from this repository or from the framework it runs on.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                   | It goes here instead                                                       |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| `components/`, `features/` and `lib/`      | [ui/](../../ui-workspaces/index.md)                                        |
| What a service or a harness carries        | [apps/](../index.md)                                                       |
| What a named frontend still has to migrate | That workspace's page under [workspaces/](../../../../workspaces/index.md) |
