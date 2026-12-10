<!-- Generated from .rule-library/code-quality/style/commenting/stylesheets/extraction.md by `yarn rules:build` — edit the library file, never this one. Rule body: aa6b63273c5d -->

# Extraction in a Stylesheet

The gate `docs/wiki/practices/code-quality/style/commenting/comments.md` states binds a stylesheet
unchanged: before a comment is written, ask **what would have to be named for this not to be a
comment?** Three rungs, in order: name it, extract and document it, comment it. The gate takes only
an explanation that already passed both tests a why is held to. A comment that survives it is a last
resort in a stylesheet, not a banned form.

## The Targets
- **An explanation becomes the target its row names, in CSS or in SCSS and Sass.**
- **In SCSS a custom property is the target where the value has to change at runtime, under a theme class or inside a container, because a Sass variable is resolved at compile.**

## The Name Holds What the Explanation Is About
- **The extracted property holds exactly the value the sentence is about, and its comment carries the why, per `docs/wiki/practices/code-quality/style/commenting/stylesheets/applications.md`.**

## The Value Is Not the Trigger
- **A literal is never named because it is a literal.**

## Where Extraction Fails
- **An explanation about a relationship between declarations that no single name spans stays a comment, on the declaration the relationship is for.**

Full rule: .rule-library/code-quality/style/commenting/stylesheets/extraction.md
