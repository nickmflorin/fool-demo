/* The reserved component buckets, and the one place their names are declared. Rule pages tabulate
   them and a checker holds those tables to this declaration, so declaring the set here keeps a
   bucket from existing in one place and not the others. The declaration is `as const` rather than a
   JSON import because a JSON import widens every value to `string`, which would let a misspelled
   bucket through. */

/**
 * Defines what one reserved bucket holds.
 */
export interface BucketDefinition {
  /**
   * The statement of what the bucket holds, as the rule pages word it.
   */
  readonly holds: string;
  /**
   * The rendered things that belong to it, named as a reader would name them.
   */
  readonly renders: readonly string[];
}

export const ComponentBucket = Object.freeze({
  Badges: 'badges',
  Buttons: 'buttons',
  Cards: 'cards',
  Dialogs: 'dialogs',
  Drawers: 'drawers',
  Feedback: 'feedback',
  Floating: 'floating',
  Forms: 'forms',
  Icons: 'icons',
  Input: 'input',
  Layout: 'layout',
  Lists: 'lists',
  Loading: 'loading',
  Menus: 'menus',
  Portraits: 'portraits',
  Typography: 'typography',
} as const);

/**
 * Defines one reserved bucket name.
 */
export type ComponentBucket = (typeof ComponentBucket)[keyof typeof ComponentBucket];

/**
 * Defines every reserved bucket a `components/` directory may declare, keyed by the folder name.
 *
 * The set of reserved names is closed, and a component that belongs to one always sits in it, even
 * where it is the only one there. A component that fits none sits at the root of `components/`, or
 * in a group folder once a second component of its kind exists.
 */
export const ComponentBuckets = {
  [ComponentBucket.Badges]: {
    holds: 'A small label marking a status, a count or a category',
    renders: ['a badge', 'a chip', 'a pill'],
  },
  [ComponentBucket.Buttons]: {
    holds: 'Anything a person clicks to act or to navigate',
    renders: ['button', 'a', 'a link wrapped for navigation'],
  },
  [ComponentBucket.Cards]: {
    holds: 'A bounded surface presenting one subject',
    renders: ['a card', 'a card header, body or footer'],
  },
  [ComponentBucket.Dialogs]: {
    holds: 'A modal surface that renders above the page and takes focus',
    renders: ['dialog', 'a modal', 'an alert dialog'],
  },
  [ComponentBucket.Drawers]: {
    holds: 'A panel that slides in from an edge of the screen',
    renders: ['a drawer', 'a sheet'],
  },
  [ComponentBucket.Feedback]: {
    holds:
      'What a person is shown in answer to an action or a condition: a message, an empty state, ' +
      'an error; never a loading indicator, and never a surface a more specific bucket names',
    renders: [
      'a user message',
      'an empty state',
      'a zero-result placeholder',
      'an error message',
      'an alert',
      'a banner',
      'a toast',
      'an inline error',
    ],
  },
  [ComponentBucket.Floating]: {
    holds: 'A non-modal surface anchored to the trigger that opens it',
    renders: ['a popover', 'a tooltip', 'a hover card', 'a menu rendered inside a popover'],
  },
  [ComponentBucket.Forms]: {
    holds: 'A form of several fields, and a field: an input with its label, help and error',
    renders: ['form holding several fields', 'a field', 'a field group', 'a field label or error'],
  },
  [ComponentBucket.Icons]: {
    holds: 'A glyph carrying no text of its own',
    renders: ['svg', 'an icon wrapper'],
  },
  [ComponentBucket.Input]: {
    holds:
      'A control taking a value and a change handler, unaware of any form, whatever element is ' +
      'at its root',
    renders: [
      'input',
      'select',
      'textarea',
      'a checkbox',
      'a radio',
      'a switch',
      'a segmented control, a combobox or any custom control with a value and a change handler',
    ],
  },
  [ComponentBucket.Layout]: {
    holds:
      'A container that only arranges children its caller passes; one rendering content of its ' +
      'own is a composite',
    renders: ['a row, a stack, a grid or a shell rooted in div, section, main, header or footer'],
  },
  [ComponentBucket.Lists]: {
    holds: 'A list and the items in it',
    renders: ['ul', 'ol', 'li'],
  },
  [ComponentBucket.Loading]: {
    holds: 'What shows that content is being fetched or that an action is still in progress',
    renders: ['a spinner', 'a skeleton', 'a progress bar', 'a progress indicator'],
  },
  [ComponentBucket.Menus]: {
    holds: 'A list of actions or options, standing alone; one opened inside a popover is floating',
    renders: ['a dropdown menu', 'a context menu', 'a menu item'],
  },
  [ComponentBucket.Portraits]: {
    holds: 'A portrait or the initials standing in for one',
    renders: ['a portrait', 'a portrait group'],
  },
  [ComponentBucket.Typography]: {
    holds:
      'Text whose styling is the component, whether it wraps a text element or another ' +
      'typography component',
    renders: [
      'p',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'span',
      'a component wrapping a Title or Text',
    ],
  },
} as const satisfies Readonly<Record<ComponentBucket, BucketDefinition>>;

/**
 * Defines every reserved bucket name, in alphabetical order.
 */
export const ComponentBucketNames = Object.values(ComponentBucket).toSorted();
