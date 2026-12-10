<!-- Generated from .rule-library/ui/styling/appearance/shared-definitions.md by `yarn rules:build` — edit the library file, never this one. Rule body: b7c37e4993a7 -->

# Shared Definitions

## Where the Definitions Live
- **The members**, as string enums
- **The props types** an axis offers
- **The class records**, keyed by each axis, such as a shape-to-radius record
- **The data attributes** a colored component writes
- **The precedence helper** every axis resolves through

## What a Component Never Declares
- **A color class**: a component sets its color through the data attributes and never writes a class such as `bg-error-vivid`
- **A scale of its own for a shared axis**: no weights, radii, font families or font sizes, and no heights or icon sizes, which the shared size scale's records hold
- **A member added to a shared union for itself**: a member every reader needs is added to the union and to every record on the axis, which the compiler then enforces
- **Its own ordering against `className`**: the helper decides it, for every axis

Full rule: .rule-library/ui/styling/appearance/shared-definitions.md
