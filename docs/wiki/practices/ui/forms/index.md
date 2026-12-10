# Forms

How a form built from the shared components behaves for the person filling it in: when it validates
and when its submit control may be disabled.

## Sections

1. [Form Build](./form-build.md): A form is built on `useForm` with a zod resolver, binds each
   control through a `Controller` at the call site into `Field`, and forwards the control's ref and
   blur
2. [Validation Timing](./validation-timing.md): A submit control is never disabled before the first
   attempt, the first attempt validates every field and focuses the first invalid one, and only then
   does the submit follow validity

## Content

The pages in this module decide what a form does as the person interacts with it, which is a
different subject from how any one of its controls is built or composed.

### What Belongs Here

This module holds the prescriptions about form behavior across controls: the timing of validation,
the state of the submit control, and how a form is built with React Hook Form to meet them.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                                   | It goes here instead                                     |
| ---------------------------------------------------------- | -------------------------------------------------------- |
| How a single component is filed, named, shared or composed | [components/](../components/index.md)                    |
| What a button shows while an action is loading             | [buttons/](../components/buttons/index.md)               |
| A convention about React itself, not the form's behavior   | [code-quality/react/](../../code-quality/react/index.md) |
