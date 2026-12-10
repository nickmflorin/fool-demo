<!-- Rule-sync: 054ead2330f0 -->

# Text Formatters Are Components

A function or constant map whose every consumer renders its result into JSX is a component that
takes the domain value and formats it itself, never a util

## Why a Util Is the Wrong Shape

A helper such as `formatElapsed(seconds)` names an operation, and its name carries no information
about what a reader would look for. A second author who needs a countdown face searches for a clock
or a timer component, finds nothing, and writes another helper. A component named `ElapsedTime` is
found the way every other piece of the interface is found, by the thing it shows.

The helper also leaves the work half done. Every call site converts its value into the helper's
input, wraps the result in an element, and decides on its own how that element is marked up. The
same three steps repeat at each site, and a change to any one of them reaches every caller. A
component takes the value as callers hold it, so none of them converts, and it owns the element, so
the markup changes in one place.

## What the Rule Asks For

The rule applies when every consumer of a helper renders its result into JSX as text. The call sites
decide, because a helper that a caller also needs as a string, for an `aria-label`, a `title` or a
filename, is serving more than the interface, and the string-valued form stays a function. Where
that form is needed it is read from a hook, so the hook is the string-valued form and the component
is the rendered one.

The component renders a `span` by default and accepts `asChild`, so a caller that already has the
element it wants the text in, a badge or a paragraph, keeps that element's role, test id and props
and still gets the formatted text. This is the pattern `ContentText` already uses. A component that
always renders phrasing content is marked with `markPhrasingContent`, so a parent that requires
phrasing content can accept it.

## Where the Label Map Lives

A label for each member of a set resolves to a content path. The map from members to paths is the
component's own business, so it lives in the component's file, module-local and unexported. The type
of the set is a different matter: both the server and the client read it, so it lives in
`domain/<domain>/types.ts`. Keeping the map unexported is what stops a second consumer from
resolving paths itself and bypassing the component.

A component with no domain meaning, such as a clock face, lives in `@ui/base/components/typography`.
One that knows a domain's set lives in `features/<domain>/components/typography/`, because the lint
boundary keeps `app/components` from importing a feature.

## What It Rules Out

- A `format[Value]` or `labelFor[Value]` util whose only consumers render it into JSX.
- A constant map of content paths exported from a util for callers to resolve.
- A component that takes the value already converted into a form no caller holds natively.

## What It Leaves Alone

A helper with no JSX consumer, such as a filename builder, a serializer or a log line, stays a util.
Existing utils that fit the rule are not converted in a sweep. A util converts in a change that
already edits it, per the repository's rule on migration debt, so the rule costs nothing to code it
does not touch.
