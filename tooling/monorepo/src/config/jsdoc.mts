/**
 * Defines the kinds of declaration a block can sit above, each named for the JSDoc leaf that
 * governs it rather than for the syntax: a `const` bound to an arrow in a `.tsx` file is a
 * component, and a decorated class field is a member.
 */
export const DeclarationKind = Object.freeze({
  Accessor: 'accessor',
  Class: 'class',
  Component: 'component',
  Constant: 'constant',
  Enum: 'enum',
  EnumMember: 'enum-member',
  File: 'file',
  Function: 'function',
  Hook: 'hook',
  Local: 'local',
  Member: 'member',
  Method: 'method',
  RecordType: 'record-type',
  Type: 'type',
  Unknown: 'unknown',
  UtilityType: 'utility-type',
} as const);

export type DeclarationKind = (typeof DeclarationKind)[keyof typeof DeclarationKind];

export const DeclarationKinds = Object.values(DeclarationKind);
