import { commaList, Command, Option } from '@larder/node-lib/cli';
import { positiveIntegerOf } from '@tooling/lib/integers';
import { ReviewReader } from '@tooling/monorepo/config/review-selection';

import {
  SelectionFlag,
  selectionOperandOf,
  SelectionOptionDescriptions,
} from '../../selection-options.mts';

/**
 * Defines the text printed when the command is run with nothing to bundle.
 */
export const Usage = [
  'usage: yarn rules:bundle <changed-file> [<changed-file> ...]',
  '       yarn rules:bundle --list <changed-file> [...]        paths only, no bodies',
  '       yarn rules:bundle --manifest <changed-file> [...]    the read plan: chunks and rules',
  '       yarn rules:bundle --chunk <n> <changed-file> [...]   chunk n of the plan, inline-safe',
  '       yarn rules:bundle --write <dir> <changed-file> [...] every chunk, one file each in dir',
  '       yarn rules:bundle --focus --list <file> [...]        the same plan, review focus areas',
  '       yarn rules:bundle --focus --diff <file> <path> [...] gate `content` lenses on diff text',
  '       yarn rules:bundle --grounded --write <dir> <file> [...] the rules the lenses cite, once',
  '       <command producing paths> | yarn rules:bundle -      read the list from stdin',
  '       yarn rules:bundle --include <codes> <file> [...]     load only rules these tags select',
  '       yarn rules:bundle --exclude <codes> <file> [...]     drop rules these tags select',
  '       yarn rules:bundle --preset <names> <file> [...]      apply the pr-workflow presets',
  '       yarn rules:bundle --classification <file> [--reader main|tests] --write <dir>',
  '       yarn rules:bundle --classification <file> --range-files <file> --write <dir>',
  '       yarn rules:bundle --split <readers> <the same flags> --write <dir>',
  '       yarn rules:bundle --run <file> [--reader main|tests] --write <dir>',
  '',
  '--run plans one rules corpus for two or more pull requests reviewed together. The file is',
  'JSON, {"members": [{"number", "classification", "diff"}, ...]}, each path relative to the',
  'file, and takes the place of --classification and paths. Each pull request keeps a lead-<n>',
  'reader of its own, the slice readers are shared between the pull requests their rules reach,',
  'and rules-plan.json names the pull requests each reader serves. It takes no --focus,',
  '--grounded, --diff or --range-files.',
  '',
  '--classification reads the reviewed files from the classification.json classify-review-files',
  'wrote, in place of paths or `-`. --reader main, the default, bundles for the code files;',
  '--reader tests bundles the rules of the test files, or with --focus their',
  'lenses, for the test reviewer, and takes --classification.',
  '',
  '--range-files <file> narrows the classification to the files <file> lists, one per line, as a',
  "follow-up round's range, and takes --classification. A listed file the classification does not",
  'hold is refused.',
  '',
  '--include, --exclude and --preset each take one comma-separated list and combine with any mode,',
  '--focus included. A rule loads when one of its classification tags survives the selection, or',
  'when it has no registered tag and no list includes anything; workflow/code-review always',
  'loads. Include lists union, and a non-empty include keeps only what it names, so an',
  'exclude-only preset combined with --include narrows to that include. An exclude with no',
  'include starts from every tag but process, and drops what the excludes name.',
  'Where an include and an exclude both match a tag, the more specific code wins, and an include',
  'an exclude of the same code beats is refused. An include that does not name process drops the',
  'process rules. A machine overrides or adds presets in pr-workflow.config.local.mts in its',
  'main checkout.',
  '',
  'The corpus exceeds the harness inline cap, so a full bundle is persisted to a file rather than',
  'returned. Read it with --manifest, then one --chunk call per chunk the manifest lists.',
  '',
  'A rules corpus above the lead budget is split into a lead reader and slice readers,',
  'and each reader reads only the chunks the plan lists under it. The lead reader holds',
  'workflow/code-review and, up to its own budget, those of the selected rules that the selected',
  'lenses name in `grounded-in`.',
  '',
  '--split <readers> replaces each named reader of the plan the same flags write. A slice reader',
  'is replaced by two that each read half its rules. A lead reader keeps its own rules, the',
  'convention part and workflow/code-review, and every other rule it held moves to slice readers',
  'named after the last slice; a lead that holds nothing more is refused. Every reader the split',
  'keeps keeps its chunk files, so chunk numbers can have gaps.',
  '',
  'A reader that cannot run this command reads files: --write <dir> writes every chunk the plan',
  'lists to its own file there, rules-<n>.md or focus-<n>.md under --focus, removes a chunk file',
  'an earlier plan left behind, records each reader and its files in rules-plan.json, or',
  'focus-plan.json under --focus, and prints the plan.',
  '',
  '--focus swaps the corpus for the review lenses — the library files under `review-focus/`:',
  'what a review should look at, and what it should read first, on subjects no rule governs',
  'yet. Gated on `paths` globs and, with --diff, on the text the diff adds for lenses declaring',
  '`content`.',
  '',
  '--grounded swaps the corpus for the rules the selected lenses name in `grounded-in`, each',
  'carried once however many lenses cite it, and kept only where the selection loads it. The',
  'lenses are selected as under --focus, --diff included, so --focus and --grounded are',
  'alternatives. Under --write the chunk files are grounded-<n>.md, beside grounded-plan.json.',
  '',
  'Without --focus or --grounded, --diff narrows the same lenses, and therefore which grounded',
  'rules a split rules corpus puts with its lead reader. It leaves the rules selected as they are,',
  'and its size counts, with the lenses, against the lead budget. Under --manifest and --write a',
  'focus plan whose diff passes the diff ceiling, a rules plan whose diff passes the room the lead',
  'budget leaves beside workflow/code-review and the lenses, or a rules plan that lists more',
  'readers than the reader ceiling, is refused and writes nothing.',
  '',
  'example: git diff --name-only origin/main...HEAD | yarn rules:bundle --manifest -',
].join('\n');

const CommandName = 'rules:bundle';

export const BundleCommand = Command.named(CommandName)
  .argument('[paths...]', 'the changed files to select rules for, or `-` to read them from stdin')
  .option('--list', 'print the paths of the selected files and no bodies')
  .option('--manifest', 'print the read plan: the chunks and the rules each one carries')
  .option('--chunk [n]', 'print chunk n of the plan')
  .option('--write [directory]', 'write each chunk to a file in the directory, and print the plan')
  .option('--focus', 'select the review lenses instead of the rules, in whichever mode is named')
  .option('--grounded', 'select the rules the selected review lenses are grounded in, once each')
  .option('--diff [file]', 'narrow the lenses declaring `content` to the text the diff adds')
  .option(
    `${SelectionFlag.Include} <codes>`,
    SelectionOptionDescriptions[SelectionFlag.Include],
    selectionOperandOf,
  )
  .option(
    `${SelectionFlag.Exclude} <codes>`,
    SelectionOptionDescriptions[SelectionFlag.Exclude],
    selectionOperandOf,
  )
  .option(
    `${SelectionFlag.Preset} <names>`,
    SelectionOptionDescriptions[SelectionFlag.Preset],
    selectionOperandOf,
  )
  .option(
    '--split <readers>',
    'replace each of these comma-separated readers: a slice reader with two that each read half ' +
      'its rules, a lead with itself and slice readers that take every rule beyond its own',
    commaList,
  )
  .option(
    '--classification <path>',
    'read the reviewed files from a classify-review-files classification.json, in place of paths',
  )
  .option(
    '--range-files <path>',
    "narrow the classification to the files a listing names, one per line: a round's range",
  )
  .option(
    '--run <path>',
    'plan one rules corpus for the pull requests a run file lists, in place of paths',
  )
  .addOption(
    new Option('--reader <reader>', 'the reader whose rules or lenses are bundled')
      .choices(Object.values(ReviewReader))
      .default(ReviewReader.Main),
  );

export const chunkIndexOf = (chunk: string | true): null | number =>
  chunk === true ? null : positiveIntegerOf(chunk);
