<!-- Generated from .rule-library/ui/components/button-labels.md by `yarn rules:build` — edit the library file, never this one. Rule body: eb8c84edd42f -->

# Button Labels

Write the English label of every button, icon button and call-to-action link in Title Case, as a
short verb-and-object phrase with no article.

- **A button label** is the text a button shows: a `Button`, a native `button`, an icon button's visible text, and an app component that wraps one of them.
- **A call-to-action link** is a link that acts or navigates as the next step of the page, such as a `Button` rendering a link with `asChild`, and its label is held to the same requirement.
- **The casing is Title Case as `docs/wiki/practices/ui/components/menu-item-labels.md` defines it**: which words are capitalized, which stay lowercase, and why a fixed-casing word keeps its casing.
- **The label is a verb followed by its object**, such as `Save Changes`, `Add Item` and `Open Order`.
- **No article leads or sits inside the label**: never `a`, `an` or `the`, so `Add an Item` becomes `Add Item`.
- **A label that has no object is the bare verb**, such as `Cancel` and `Retry`.
- **The requirement reaches the English (`en`) string alone.**
- **The label is the text the element shows**: the `en` entry of the content dictionary the element reads, or a literal the element renders directly.
- **An `aria-label`, a heading, a tooltip and a menu item's label are outside this rule.**

Full rule: .rule-library/ui/components/button-labels.md
