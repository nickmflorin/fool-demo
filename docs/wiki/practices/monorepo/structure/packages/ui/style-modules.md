<!-- Rule-sync: a9fc3323ee92 -->

# Style Modules

This page argues why a reusable UI package declares the styling that more than one of its modules
reads in a style module of its own, where that module sits, and why `lib/` and a component's own
file are the wrong homes.

## Why a Shared Treatment Needs a Home

A focus ring is read by a button, a menu item, a tile and a checkbox. It is not any one of them, so
it belongs to none of their files. Declared in one component and imported by the rest, it makes that
component the owner of a treatment it does not own, and the next author finds it only by knowing
which component happened to write it first. Declared in `lib/`, it sits in the folder
[UI Folders](../../ui-workspaces/folders.md) reserves for code that styles nothing, where nobody
looks for it. A style module is the one place a reader looks for styling that several modules share.

## Where the Module Sits

The module sits as near its readers as they allow, so a reader who finds the readers finds it.
Readers in one component folder share that folder's `style.ts`, which becomes a `style/` folder once
it holds more than one subject, as the buttons and the inputs of `@ui/base` already do. Readers in
several component folders share `src/style/`, which the package exports as `<package>/style` so a
frontend can reach it. Naming a file for its subject, `focus.ts` or `press.ts`, keeps `utils.ts` and
`constants.ts` from becoming the place every shared string drifts to.

## How It Differs From a Shared Component

[Class Name Abstractions](../../../../code-quality/react/class-name-abstraction.md) already decides
that a class list several modules put on the same kind of element becomes a component, because a
component owns its classes, its element and its merge. A style module is the case that rule cannot
reach: a treatment that crosses element types, so there is no single element to make a component of.
The test is whether one element owns it. A card surface has an owner and is a component. A focus
ring has none and is a style module's.

## Why Only the UI Packages

A frontend holds no styling that cuts across components, because anything several components share
lives in the UI package they import, and a frontend that finds it needs one has found a component or
a treatment that belongs in the package. Applying the rule to `app/` would invite exactly the
cross-cutting declarations the package exists to hold.

## What It Rules Out

- A class list, variant or token in `lib/`.
- A constant exported from one component's file for other components to read.
- A `utils.ts` or `constants.ts` that collects shared styling by default.

## What It Leaves Alone

A class list one module reads stays inline in that module. Styling already in a `style/` folder or a
`style.ts` stays where it is. A frontend's own markup is not governed here.
