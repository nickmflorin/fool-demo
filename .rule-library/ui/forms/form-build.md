---
description:
  "A form is built on useForm with a zod resolver, binds each control through a Controller at the
  call site into Field, and forwards the control's ref and blur"
paths:
  - '**/*.tsx'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ux.feedback']
  - type: 'hold'
    severity: 'warn'
    when: 'building or changing a form that uses React Hook Form, its schema or its field bindings'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/forms/form-build.md -->

# Form Build

A form is built on React Hook Form's `useForm` with a zod schema read through `zodResolver`, and
each control is bound at the call site.

- **`useForm` keeps the default `mode: 'onSubmit'` and `reValidateMode: 'onChange'`**, which is the
  timing `docs/wiki/practices/ui/forms/validation-timing.md` requires.
- **The schema is declared once as a zod schema in the module's `schemas.ts`**, read through
  `zodResolver` from `@hookform/resolvers/zod`.
- **`useForm` takes no type argument.** It infers the field values from the resolver: `z.input` is
  what the fields hold and `z.output` is what `handleSubmit` receives. `z.infer` is the output type
  and never types the fields.
- **Every field has a `defaultValues` entry, and never `undefined`**: `false` for a checkbox, `''`
  for text, `null` for a select with no selection. An `undefined` default makes the field optional
  and weakens the schema's types. A required field that starts empty admits its default in the
  schema and rejects it in a transform, so the input type carries the `null` and the output type
  does not.
- **Each control is bound by a `Controller` written at the call site**, whose `render` passes
  `fieldState` to `Field` from `@ui/base/components/forms` and the `field` props to the control. A
  wrapper that takes `control` and a field `name` is disallowed, because it re-maps the library's
  inferred types through generics of its own.
- **`Field` takes a required `label`, and the error as `fieldState` or as `error`.** `fieldState` is
  the library's `ControllerFieldState`, and `error` is a string, `true` or the library's error
  object. `Field` imports the library's type alone, and no `Controller`.
- **`Field`'s other props are optional**: `description`, `helperText`, `size`, and `orientation`,
  which is `'vertical'` by default or `'horizontal'`, with `controlSide` on a horizontal field
  alone.
- **An error with a message replaces the helper text, in the same position.** `error={true}` marks
  the field invalid with no message, and the helper text stays.
- **`Field` generates the ids of its label, its control, its description and its message, and
  publishes them, with its size and its invalid state, to the control inside it.** A control reads
  them through the `useFieldControl` hook. A control the package does not already wire to its field
  calls `useFieldControl` with its own props and spreads what it returns.
- **A call site passes no `htmlFor`, no `errorId`, no `id` on the control, and no `aria-describedby`
  or `aria-invalid` written to wire the label or the error, and declares no `useId` for them.**
- **The control keeps the library's `field` props: it forwards `field.ref`, `field.name` and
  `field.onBlur`, and takes the value and its change handler.** The ref lets `shouldFocusError`
  focus the first invalid control, and the blur lets a form in `onBlur` or `onTouched` mode validate
  the control.
- **A labelled checkbox is a horizontal `Field` holding a `CheckboxControl`, never the bare
  `Checkbox`.**

```tsx
// Correct: the Controller sits at the call site, and the types are the schema's own.
<Controller
  control={form.control}
  name='accepted'
  render={({ field, fieldState }) => (
    <Field fieldState={fieldState} label={label} orientation='horizontal'>
      <CheckboxControl
        checked={field.value}
        name={field.name}
        onBlur={field.onBlur}
        onCheckedChange={checked => field.onChange(checked === true)}
        ref={field.ref}
      />
    </Field>
  )}
/>

// Disallowed: the call site wires the label and the error that Field already wires.
<Controller
  control={form.control}
  name='accepted'
  render={({ field, fieldState }) => (
    <Field fieldState={fieldState} label={label} orientation='horizontal'>
      <CheckboxControl
        aria-describedby={fieldState.invalid ? errorId : undefined}
        aria-invalid={fieldState.invalid}
        checked={field.value}
        id={id}
        name={field.name}
        onBlur={field.onBlur}
        onCheckedChange={checked => field.onChange(checked === true)}
        ref={field.ref}
      />
    </Field>
  )}
/>

// Disallowed: a wrapper owns the Controller, so its generics must re-describe the form's types.
<CheckboxField control={form.control} label={label} name='accepted' />
```
