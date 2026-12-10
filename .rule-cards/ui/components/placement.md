<!-- Generated from .rule-library/ui/components/placement.md by `yarn rules:build` — edit the library file, never this one. Rule body: 3a655d0b3518 -->

# Component Placement and Naming

A `components/` directory is organized by **what a component is** (what it puts on screen), never by
the domain it serves, the page it appears on, or what its code happens to import. Which folder a
component sits in, what it is called and what its file is called all follow from that one question.

Whether a module belongs in `components/` at all is
`docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md`: a module naming a domain belongs
in `features/<domain>/`, and this rule governs the bucketing inside either one's `components/`. What
a component file may export, and why no folder stands in for a component, is
`docs/wiki/practices/code-quality/code-organization/component-files.md`.

## The Hierarchy the Names Protect
- **The name and the folder carry the layer: a component that is still a button says `Button` and sits in `buttons/` however many layers it has passed through.**

## A Component Is What It Puts on Screen
- **Decide what a component is from what a person sees where it is placed, never from what its code contains.**
- **Find the outermost thing the component renders in place, skipping every wrapper that renders nothing there.**
- **A fragment, a `Tooltip` around the component, a context provider, an overlay the component opens and a form wrapping one submit control and no fields are transparent, and a component is whatever is left once they are looked through.**
- **A dialog that takes its open state from its caller and renders no trigger is a dialog.**
- **The moment a dialog renders its own trigger it is a button, and it is renamed and moved.**

## A Container Root Makes a Composite
- **A wrapper that does render in place changes what the component is.**
- **A `div` around a button is not a button: it is a composite, named for the arrangement it produces, and it never sits in `buttons/`.**
- **Before filing a component rooted in a container, ask whether it should exist.**

## The Reserved Buckets
- **A component that fits a reserved bucket is filed in one of `portraits`, `badges`, `buttons`, `cards`, `dialogs`, `drawers`, `feedback`, `floating`, `forms`, `icons`, `input`, `layout`, `lists`, `loading`, `menus` or `typography`, by what the table says each holds.**
- **A component that belongs to a reserved bucket always sits in it, including when it is the only component there.**
- **The one exception is a component's own skeleton, which sits beside the component it stands in for**, per `docs/wiki/practices/code-quality/react/capability-seams.md`.

### The More Specific Bucket Wins
- **Where two reserved buckets fit, the component takes the more specific one, the one naming the surface it is drawn on or the job it does, and never the more general one.**
- **`feedback` is the most general bucket in the set, so it gives way to every other one that fits.**

### The Feedback Bucket
- **A component belongs in `feedback` when what it puts on screen is that report: a `UserMessage` specialized for one condition (`[Name]Message`), an empty state (`[Name]Empty`), an alert, banner or toast, or an error standing on its own such as a failed read or a refused start (`[Name]Message`).**
- **A loading or progress indicator (a spinner, a skeleton, a progress bar) says that an answer is still coming rather than what it was, and sits in `loading`, unless it is one component's own skeleton.**
- **A dialog, whatever it reports, sits in `dialogs`, because the more specific bucket wins.**
- **A field's own error, drawn inside the field beneath its input, belongs to the field in `forms`; a badge marking a status belongs in `badges`.**
- **There is no `alerts` bucket.**

## What Each Bucket Takes, and How Its Members Are Named
- **A component takes the name of the kind of thing it is, prefixed by what makes it this one, and its file takes the same name with `.tsx`, in the folder the table gives.**
- **Name a component for the kind of thing it is, never for the page it first appeared on**: a `Card` wrapped for the dashboard is `[Name]Card`, never `DashboardPanel`.

## A Component's Props Are Named for It
- **A component's props are declared as an `interface` named for the component with a `Props` suffix, exported from the component file beside it**: `ItemCard` takes `ItemCardProps`, and `[Name]Button` takes `[Name]ButtonProps`.
- **Renaming a component renames its props interface in the same change.**
- **The files the shadcn CLI generates keep the names the CLI gave their props types.**

## How the Root Maps to a Bucket
- **The outermost thing a component renders in place decides its bucket**, and the root is read the same way whether it is an element or a component.
- **A component rooted in another component takes that component's bucket**: one rooted in `<Title>` is typography, one rooted in `<Popover>` is floating, one rooted in `<Button>` is a button.
- **Where the root is plain HTML, the element decides the bucket and the name, as the table gives.**
- **A `div` at the root makes a component a layout only when the component renders nothing of its own and arranges what its caller passes.**
- **A `div` around content the component itself renders is a composite.**
- **A `div` around buttons that together take a value and a change handler is an input.**

## The Decided Cases
- **An error or a message shown in a modal is a dialog, never feedback.**
- **An empty state or a zero-result placeholder is feedback, named `[Name]Empty`.**
- **A spinner, a progress bar, or a skeleton standing in for no one component is loading, never feedback.**
- **A popover is in `floating`, never `dialogs`.**
- **A tooltip with content of its own is in `floating`.**
- **A menu opened inside a popover is a popover, in `floating`.**
- **A segmented control, a combobox and a custom control are inputs.**
- **A `div` around buttons that together take a value is an input, never a layout.**
- **A form wrapping one submit button and no fields is a button.**
- **A form with one field is a form.**
- **The submit control of a form is a button, in `buttons/`.**
- **An input with a label, help text and an error is a field, in `forms`.**
- **The same control with none of that is an input, in `input`.**
- **A `div` wrapping one button is a composite.**
- **A component wrapping `p` or `span` is typography, named for its role, never its tag.**
- **A component wrapping `Title`, `Text` or another typography component is typography.**
- **A field is built from an input and is never a replacement for one**: a consumer that wants the bare control imports the input, so an input is never written in a way that only its field can use.

## Groups Outside the Reserved Set
- **A component that fits no reserved bucket sits at the root of `components/`.**
- **It moves into a group folder once a second component of its kind exists, and not before.**
- **The reserved buckets are the one exception, created for their first member.**
- **A group is named for what the group is in the context of its feature**: a `catalog/` group under the larder feature holds the surfaces an item list is built from.

### An Error Boundary Group Is `errors`
- **A group of error boundaries is an earned group named `errors`, distinct from `feedback`, which holds the message such a boundary may render.**

### A Group Takes the Name the Shared UI Package Uses
- **Before naming a group, read the groups under the shared UI package's `components/` and under its features' `components/`.**
- **Where the package already names a group for that kind of component, the workspace uses the same name, spelled the same way.**
- **A workspace may have a group the package lacks, and never a second spelling of one the package has.**

Full rule: .rule-library/ui/components/placement.md
