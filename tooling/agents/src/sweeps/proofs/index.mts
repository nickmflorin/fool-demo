export { isStringChain, ScriptEquivalence, sourceFileOf, stringsProof } from './equivalence.mts';
export { extractedNamesOf, extractProof } from './extract.mts';
export { markdownProof } from './markdown.mts';
export type {
  MarkdownProofDifference,
  MarkdownProofInput,
  MarkdownProofKind,
  MarkdownProofResult,
} from './markdown.mts';
export { isScriptPath, syntaxProof } from './script.mts';
export type { ProofInput, StringsVerdict } from './types.mts';
export { yamlDocumentsOf, yamlProof } from './yaml.mts';
