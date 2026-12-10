<!-- Generated from .rule-library/documentation/rule-library-voice.md by `yarn rules:build` — edit the library file, never this one. Rule body: 189cb28315d6 -->

# Rule Library Voice

A file under `.rule-library/` states what an agent does, and its page under `docs/wiki/practices/`
argues why. Write the library file dense by form:

- **Requirements are list items and table rows, one requirement to an item, never a paragraph that builds to one.**
- **Everything an agent acts on stays**: the requirement, its scope, every exception, every path, command, value and threshold it names, and its `Correct` and `Disallowed` example pairs.
- **The argument goes to the wiki page**: why the rule holds, the failure it prevents stated as a mechanism in the present tense, the alternatives it rejected, and how the tooling that enforces it is assembled.
- **Every sentence stays complete.**
- **The rule still stands alone.**

## Applying the Convention
- **An existing rule is condensed as a deliberate change of its own, with its argument moved to its wiki page in that change.**
- **This rule does not reach a machine-local rule, whose filename carries the `.local.` marker.**

Full rule: .rule-library/documentation/rule-library-voice.md
