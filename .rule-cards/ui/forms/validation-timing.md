<!-- Generated from .rule-library/ui/forms/validation-timing.md by `yarn rules:build` — edit the library file, never this one. Rule body: 361174968273 -->

# Validation Timing

A form's submit control is never disabled before the first submit attempt. The form opens with it
enabled.

- **The first attempt validates every field.**
- **Only after that attempt does the submit's enabled state follow validity.**
- **The submit's disabled state is `formState.isSubmitted && !formState.isValid`.**
- **A `useState` per field, with the submit's enabled state computed from those values, is legacy.**
- **How a form is built to meet this timing** is `docs/wiki/practices/ui/forms/form-build.md`.
- **Server-side validation stays authoritative.**

Full rule: .rule-library/ui/forms/validation-timing.md
