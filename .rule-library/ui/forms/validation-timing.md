---
description:
  "A form's submit control is enabled on open, the first attempt validates every field and focuses
  the first invalid one, and only afterwards does the submit follow validity"
paths:
  - '**/*.tsx'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    'on': ['production']
    reviewers: ['claude']
    classifications: ['ux.feedback']
  - type: 'hold'
    severity: 'warn'
    when: "building or changing a form's submit control or the timing of its validation"
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/forms/validation-timing.md -->

# Validation Timing

A form's submit control is never disabled before the first submit attempt. The form opens with it
enabled.

- **The first attempt validates every field.** An invalid field shows its error on or directly under
  its own control and marks the control `aria-invalid`. Focus moves to the first invalid control,
  and the attempt does not submit.
- **Only after that attempt does the submit's enabled state follow validity.** It is disabled while
  any field is invalid, enabled once every field is valid, and disabled again, with the error back,
  when a required control is made invalid later.
- **The submit's disabled state is `formState.isSubmitted && !formState.isValid`.** The form keeps
  no attempt flag of its own.
- **A `useState` per field, with the submit's enabled state computed from those values, is legacy.**
  A new form never takes that shape, and an existing one converts in a change that already edits
  that form.
- **How a form is built to meet this timing** is `docs/wiki/practices/ui/forms/form-build.md`.
- **Server-side validation stays authoritative.** This rule makes no claim about it.

```tsx
// Correct: enabled on open, and following validity once an attempt has been made.
<Button disabled={isSubmitted && !isValid} type='submit'>
  Send
</Button>

// Disallowed: disabled from the first render, so a person facing a dead button is told nothing
// about what is missing.
<Button disabled={!hasConsented} type='submit'>
  Send
</Button>
```
