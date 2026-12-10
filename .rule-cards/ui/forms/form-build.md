<!-- Generated from .rule-library/ui/forms/form-build.md by `yarn rules:build` — edit the library file, never this one. Rule body: 12ad3b2d900b -->

# Form Build

A form is built on React Hook Form's `useForm` with a zod schema read through `zodResolver`, and
each control is bound at the call site.

- **`useForm` keeps the default `mode: 'onSubmit'` and `reValidateMode: 'onChange'`**, which is the timing `docs/wiki/practices/ui/forms/validation-timing.md` requires.
- **The schema is declared once as a zod schema in the module's `schemas.ts`**, read through `zodResolver` from `@hookform/resolvers/zod`.
- **`useForm` takes no type argument.**
- **Every field has a `defaultValues` entry, and never `undefined`**: `false` for a checkbox, `''` for text, `null` for a select with no selection.
- **Each control is bound by a `Controller` written at the call site**, whose `render` passes `fieldState` to `Field` from `@ui/base/components/forms` and the `field` props to the control.
- **`Field` takes a required `label`, and the error as `fieldState` or as `error`.**
- **`Field`'s other props are optional**: `description`, `helperText`, `size`, and `orientation`, which is `'vertical'` by default or `'horizontal'`, with `controlSide` on a horizontal field alone.
- **An error with a message replaces the helper text, in the same position.**
- **`Field` generates the ids of its label, its control, its description and its message, and publishes them, with its size and its invalid state, to the control inside it.**
- **A call site passes no `htmlFor`, no `errorId`, no `id` on the control, and no `aria-describedby` or `aria-invalid` written to wire the label or the error, and declares no `useId` for them.**
- **The control keeps the library's `field` props: it forwards `field.ref`, `field.name` and `field.onBlur`, and takes the value and its change handler.**
- **A labelled checkbox is a horizontal `Field` holding a `CheckboxControl`, never the bare `Checkbox`.**

Full rule: .rule-library/ui/forms/form-build.md
