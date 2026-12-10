<!-- Rule-sync: 361174968273 -->

# Validation Timing

A form's submit control is never disabled before the first submit attempt, and the first attempt
validates every field before the submit's enabled state starts to follow validity.

## Why a Dead Button Is the Wrong First State

A submit control disabled from the first render tells a person that something is wrong without
saying what. The form has not validated anything yet, so no field shows an error, and the person has
to guess which control the form wants changed. A control that can be pressed answers the question
itself: the first attempt validates every field, shows each error on or directly under the control
it belongs to, marks the control `aria-invalid` so assistive technology announces it, and moves
focus to the first invalid control. The invalid attempt does not submit.

## What Follows the First Attempt

Once an attempt has been made the person knows where the errors are, so the submit control can
follow validity without hiding anything. It is disabled while any field is invalid and enabled when
every field is valid. If a required control is made invalid later, the control is disabled again and
the error returns beside the field, so the person is never left with a disabled button and no
reason.

## How the Submit Control Is Driven

The submit control is disabled by `formState.isSubmitted && !formState.isValid`, where `isSubmitted`
is false until the first attempt, so the control opens enabled, and `isValid` follows the schema
afterwards. How a form is built so that React Hook Form's defaults produce this timing is
[Form Build](./form-build.md).

A flag the form keeps of its own to record that an attempt happened duplicates what `isSubmitted`
already holds, and can drift from it.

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

## The Hand-Rolled Form Is Legacy

A `useState` per field, with the submit's enabled state computed from those values, is the shape the
rule rules out for a new form. It cannot show an error before the button is disabled, it has no
first-attempt state to hang the timing on, and it moves focus nowhere. A form already written that
way converts in a change that already edits it and is never converted in a sweep, per
`docs/wiki/practices/workflow/change-scope.md`.

## What the Rule Does Not Cover

The rule governs when the client validates and when its submit control is enabled. It makes no claim
about server-side validation, which stays authoritative: a form that passes the schema can still be
refused by the server, and the refusal is shown to the person as a field or form error.
