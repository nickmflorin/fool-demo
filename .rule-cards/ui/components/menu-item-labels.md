<!-- Generated from .rule-library/ui/components/menu-item-labels.md by `yarn rules:build` — edit the library file, never this one. Rule body: b7f06bee0402 -->

# Menu Item Labels

Write every menu item's English label in Title Case, never in sentence case.

- **A menu item** is any entry a menu lists: a `DropdownMenuItem`, `DropdownMenuCheckboxItem`, `DropdownMenuRadioItem` or `DropdownMenuSubTrigger`, a `MenuListItem` or an entry `MenuItems` renders, a context menu or menubar item, and an app component that wraps one of them.
- **Title Case capitalizes the first word, the last word and every major word**: the nouns, verbs, adjectives, adverbs and pronouns, a possessive name included.
- **Minor words stay lowercase unless they are first or last**: the articles (`a`, `an`, `the`), the short conjunctions (`and`, `but`, `or`, `nor`, `for`, `so`, `yet`) and the prepositions of four letters or fewer (`as`, `at`, `by`, `from`, `in`, `into`, `of`, `off`, `on`, `onto`, `to`, `up`, `with`).
- **A word with a fixed casing keeps it**: a product name, an acronym and an identifier are written as they are spelled everywhere else.
- **The requirement reaches the English (`en`) string alone.**
- **The label is the text the menu item shows**: the `en` entry of the content dictionary the item reads, or a literal the item renders directly.

Full rule: .rule-library/ui/components/menu-item-labels.md
