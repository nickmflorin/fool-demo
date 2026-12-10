/**
 * Defines the retired UI components, grouped by the subpath they are imported from, each group with
 * the replacement to use instead.
 */
export const RetiredUiImports = Object.freeze([
  Object.freeze({
    names: Object.freeze([
      'Select',
      'SelectContent',
      'SelectGroup',
      'SelectItem',
      'SelectLabel',
      'SelectScrollDownButton',
      'SelectScrollUpButton',
      'SelectSeparator',
      'SelectTrigger',
      'SelectTriggerProps',
      'SelectValue',
    ]),
    replacement: "Use 'Select' from '@ui/base/components/input/select'.",
    source: '@ui/base/components/input/select/legacy',
  }),
  Object.freeze({
    names: Object.freeze([
      'Combobox',
      'ComboboxChip',
      'ComboboxChipProps',
      'ComboboxChips',
      'ComboboxChipsInput',
      'ComboboxCollection',
      'ComboboxContent',
      'ComboboxEmpty',
      'ComboboxGroup',
      'ComboboxInput',
      'ComboboxInputProps',
      'ComboboxItem',
      'ComboboxLabel',
      'ComboboxList',
      'ComboboxSeparator',
      'ComboboxTrigger',
      'ComboboxValue',
      'useComboboxAnchor',
    ]),
    replacement: "Use 'Select' with 'isSearchable' from '@ui/base/components/input/select'.",
    source: '@ui/base/components/input/combobox',
  }),
  Object.freeze({
    names: Object.freeze([
      'DropdownMenu',
      'DropdownMenuCheckboxItem',
      'DropdownMenuContent',
      'DropdownMenuGroup',
      'DropdownMenuItem',
      'DropdownMenuLabel',
      'DropdownMenuPortal',
      'DropdownMenuRadioGroup',
      'DropdownMenuRadioItem',
      'DropdownMenuSeparator',
      'DropdownMenuShortcut',
      'DropdownMenuSub',
      'DropdownMenuSubContent',
      'DropdownMenuSubTrigger',
      'DropdownMenuTrigger',
    ]),
    replacement: "Use 'MenuRoot' and 'MenuItem' from '@ui/base/components/menus'.",
    source: '@ui/base/components/menus',
  }),
  Object.freeze({
    names: Object.freeze(['Popover', 'PopoverAnchor', 'PopoverContent', 'PopoverTrigger']),
    replacement:
      "Use 'Popover', 'PopoverTrigger' and 'PopoverPopup' from '@ui/base/components/floating'.",
    source: '@ui/base/components/floating/legacy',
  }),
]);
