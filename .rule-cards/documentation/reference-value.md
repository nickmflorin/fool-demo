<!-- Generated from .rule-library/documentation/reference-value.md by `yarn rules:build` — edit the library file, never this one. Rule body: 09facecccddc -->

# Reference Value

A page under `docs/wiki/reference/` is kept in step with the code for as long as both exist, so
every paragraph added to it is a statement a later change can make false. Write reference
documentation only where what it buys a reader outweighs that cost, and put detail about a single
construct on the construct itself.

## What Earns a Place
- **A concept with many players earns a reference page**: a flow spanning several workspaces, services or apps has no one declaration to be documented on, so the reference page is its single source of truth.
- **A shared structure many consumers build against earns a reference page**: a set of layout components every route of a frontend composes.
- **A surface that cannot document itself earns a reference page**: a `package.json` script takes no comment, so the scripts a workspace offers are listed in reference.

## What Does Not Earn One
- **One component, one hook, one function earns no reference page**: its props, what it renders and how it works belong in JSDoc on the declaration.
- **A restatement of the code earns no reference page**: a table of a component's props or a walkthrough of a function's branches.
- **An inventory of a directory earns no reference page**: a tree naming every file in a workspace is wrong the first time a file is added, renamed or moved.

## Weighing a Page
- **Weigh how often it will change, because documentation costs one edit per change to its subject.**
- **Prefer a page generated from the code, or compared against it by a script or a test, to a hand-maintained one that drifts silently.**
- **The narrower the subject (one construct, one consumer), the stronger the case for JSDoc or a tag on the declaration, and the broader (a concept many consumers share), the stronger the case for reference.**
- **Why, how the pieces relate, or what no single file shows earns its maintenance, and regurgitating the code does not.**
- **A subject otherwise scattered across workspaces, consumers or APIs is worth one page.**
- **Where the subject can be documented on the thing itself (a JSDoc block, a tag, a schema description), that is its home.**
- **A subject that fails the weighing and still needs saying goes on the declaration it describes.**

Full rule: .rule-library/documentation/reference-value.md
