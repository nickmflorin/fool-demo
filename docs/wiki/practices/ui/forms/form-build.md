<!-- Rule-sync: 12ad3b2d900b -->

# Form Build

A form is built on React Hook Form's `useForm` with a zod schema read through `zodResolver`, and
each control is bound at the call site, so the library's own inferred types are used where they are
inferred.

## The Hook and the Schema

`useForm` keeps its defaults, `mode: 'onSubmit'` and `reValidateMode: 'onChange'`, because those
defaults are the timing [Validation Timing](./validation-timing.md) requires: nothing validates
before the first attempt and every change validates afterwards.

The schema is declared once, as a zod schema in the module's `schemas.ts`, and read through
`zodResolver` from `@hookform/resolvers/zod`. It is the one declaration of what a field may hold,
per `docs/wiki/practices/code-quality/single-source-of-truth.md`.

`useForm` is given no type argument. It infers both types from the resolver: `z.input` is what the
fields hold, and `z.output` is what `handleSubmit` receives. `z.infer` is the output type, so it
never types the fields: a field that starts empty has a value the output type does not admit.

## Default Values Are Never `undefined`

Every field has a `defaultValues` entry, and the entry is never `undefined`: `false` for a checkbox,
`''` for text, `null` for a select with no selection. An `undefined` default pushes the field to
optional and weakens the schema's types. A required field that has to start empty admits its default
in the schema and rejects it in a transform, so the input type carries the `null` and the output
type does not.

```ts
itemId: z
  .string()
  .nullable()
  .transform((value, context) => {
    if (value === null) {
      context.addIssue({ code: 'custom', message: itemRequired });
      return z.NEVER;
    }
    return value;
  }),
```

## The Controller Stays at the Call Site

Each control is bound by a `Controller` written where the form is, and its `render` hands
`fieldState` to `Field` from `@ui/base/components/forms` and the `field` props to the control. A
wrapper that takes `control` and a field `name` bundles three layers behind one generic signature,
and the bundle is where the typing breaks down:

- A path typed `boolean` in one branch of a union and `string` in another resolves to
  `boolean | string` and is rejected, so a field in a discriminated union has no valid `name`.
- An optional or nullable boolean has no path that extends `boolean`.
- A `control` carries no output type, so a form whose resolver output differs from its input has a
  `control` the wrapper does not describe.
- A checkbox editing `'yes' | 'no'`, or membership in an array, needs a mapping the wrapper has no
  place for without growing `parse` and `format` props. At a call site it is one expression.

`Field` is the one piece shared, because it imports only the library's `ControllerFieldState` type
and no `Controller`. A form built any other way passes `error` in place of `fieldState`, so the same
component serves it.

```tsx
// Correct: the Controller sits at the call site, and the types are the schema's own.
<Controller
  control={form.control}
  name='status'
  render={({ field, fieldState }) => (
    <Field fieldState={fieldState} label={label}>
      <Select name={field.name} onValueChange={field.onChange} value={field.value ?? ''}>
        <SelectTrigger onBlur={field.onBlur} ref={field.ref}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {statuses.map(status => (
            <SelectItem key={status} value={status}>
              {status}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )}
/>

// Disallowed: a wrapper owns the Controller, so its generics must re-describe the form's types.
<SelectField control={form.control} label={label} name='status' options={statuses} />
```

## The Field Around a Control

`Field` draws a control's label, its description and its message, and takes the error in one of two
forms. `fieldState` is React Hook Form's `ControllerFieldState`, handed over from a `Controller`.
`error` is a string, `true` or React Hook Form's error object, for a form that has no `Controller`.
`label` is required, and every other prop is optional:

- **`description`**: text that describes the field, named by the control's `aria-describedby`
- **`helperText`**: text shown in the message's position while the field has no error message
- **`size`**: the control size the field publishes to the control inside it
- **`orientation`**: `'vertical'` by default, or `'horizontal'` to set the control beside its label
- **`controlSide`**: the side the control sits on, accepted on a horizontal field alone

An error with a message replaces the helper text, in the same position, so the field never shows
both. `error={true}` marks the field invalid with no message, and the helper text stays.

A labelled checkbox is a horizontal `Field` holding a `CheckboxControl`, never the bare `Checkbox`.
The bare `Checkbox` reads nothing from the field around it, so its label has no control to name and
its error is never announced with it.

```tsx
// Correct: the horizontal Field labels the checkbox, and CheckboxControl reads the field.
<Field fieldState={fieldState} label={label} orientation='horizontal'>
  <CheckboxControl
    checked={field.value}
    name={field.name}
    onBlur={field.onBlur}
    onCheckedChange={checked => field.onChange(checked === true)}
    ref={field.ref}
  />
</Field>

// Disallowed: the bare Checkbox ignores the field, so the label and the error never reach it.
<Field fieldState={fieldState} label={label} orientation='horizontal'>
  <Checkbox
    checked={field.value}
    name={field.name}
    onBlur={field.onBlur}
    onCheckedChange={checked => field.onChange(checked === true)}
    ref={field.ref}
  />
</Field>
```

## Accessibility Wiring

`Field` generates the ids of its label, its control, its description and its message, and publishes
them, with its size and its invalid state, to the control inside it. A control reads them through
the `useFieldControl` hook, which gives the control its id, names the label in `aria-labelledby`,
names the description and the message in `aria-describedby`, and sets `aria-invalid` while the field
is invalid.

A call site therefore passes no `htmlFor`, no `errorId`, no `id` on the control, and no
`aria-describedby` or `aria-invalid` written to wire the label or the error, and declares no `useId`
for them. The message stays named in `aria-describedby` whenever it shows, so a screen reader reads
the error on every focus. Without that, a screen reader announces the label, the state and "invalid"
after the focus move, and reads the message only if the alert fired at insertion.

```tsx
// Correct: Field wires the label and the error, and the call site passes only the field props.
<Field fieldState={fieldState} label={label}>
  <Input
    name={field.name}
    onBlur={field.onBlur}
    onChange={field.onChange}
    ref={field.ref}
    value={field.value}
  />
</Field>;

// Disallowed: the call site declares ids and wires the label and the error itself.
const id = useId();
const errorId = useId();

<Field fieldState={fieldState} label={label}>
  <Input
    aria-describedby={fieldState.invalid ? errorId : undefined}
    aria-invalid={fieldState.invalid}
    id={id}
    name={field.name}
    onBlur={field.onBlur}
    onChange={field.onChange}
    ref={field.ref}
    value={field.value}
  />
</Field>;
```

A control the package does not already wire to its field calls `useFieldControl` with its own props
and spreads what it returns, so it reads the field the same way.

```tsx
// Correct: the control takes its id, its labelling and its validity from the field around it.
const ColorPicker: FC<ColorPickerProps> = controlProps => {
  const { size = ControlSize.Md, ...props } = useFieldControl(controlProps);
  return <div {...props} className={SwatchSizeClasses[size]} role='radiogroup' />;
};

// Disallowed: the control ignores the field, so the field's label and error never reach it.
const ColorPicker: FC<ColorPickerProps> = props => <div {...props} role='radiogroup' />;
```

The control keeps the form library's `field` props: it forwards `field.ref`, `field.name` and
`field.onBlur`, and takes the value and its change handler. `field.ref` is how React Hook Form's
`shouldFocusError`, on by default, focuses the first invalid control, so a control that drops the
ref silently loses the focus move. `field.onBlur` lets a form in `onBlur` or `onTouched` mode
validate the control when it loses focus. `field.name` names the form control.
