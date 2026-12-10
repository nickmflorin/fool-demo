import { chainRootNameOf } from '../../ast/member-chains.mjs';

import {
  externalReferencesWithin,
  isEngineeringJournalPath,
  labelledRangesIn,
  markerRangesIn,
} from './patterns.mjs';

const TestFunctions = new Set(['describe', 'it', 'test']);

const TitleNodeTypes = new Set(['BinaryExpression', 'Literal', 'TemplateLiteral']);

const testFunctionOf = callee => {
  if (callee.type === 'CallExpression') {
    return testFunctionOf(callee.callee);
  }
  if (callee.type === 'TaggedTemplateExpression') {
    return testFunctionOf(callee.tag);
  }
  return chainRootNameOf(callee);
};

const rangeOfComment = comment => comment.range;

const isTitledTestCall = ({ callee }) =>
  !(callee.type === 'MemberExpression' && callee.property.name === 'each') &&
  TestFunctions.has(String(testFunctionOf(callee)));

export const everyStringListeners = report => ({
  JSXText: node => {
    report(node.range);
  },
  Literal: node => {
    if (typeof node.value === 'string') {
      report(node.range);
    }
  },
  TemplateElement: node => {
    report(node.range);
  },
});

export const testTitleListeners = report => ({
  CallExpression: node => {
    const [title] = node.arguments;
    if (title !== undefined && TitleNodeTypes.has(title.type) && isTitledTestCall(node)) {
      report(title.range);
    }
  },
});

/**
 * Builds a rule over TypeScript and JavaScript that reports an external reference in a comment and
 * in the strings the given listeners cover.
 *
 * @param {object} options The rule's description and the strings it reads.
 * @param {string} options.description The rule's description in its metadata.
 * @param {Function} options.stringListenersOf
 *   The listeners that report a reference in a string.
 *
 * @returns {import('eslint').Rule.RuleModule} The rule module.
 */
export const externalReferencesRule = ({ description, stringListenersOf }) => ({
  create: context => {
    const { text } = context.sourceCode;
    if (isEngineeringJournalPath(context.filename)) {
      return {};
    }
    const markers = markerRangesIn(text);

    const reportWithin = (range, labelled) => {
      for (const { index, reference } of externalReferencesWithin(text, range, [
        ...markers,
        ...labelled,
      ])) {
        context.report({
          data: { reference },
          loc: {
            end: context.sourceCode.getLocFromIndex(index + reference.length),
            start: context.sourceCode.getLocFromIndex(index),
          },
          messageId: 'externalReference',
        });
      }
    };
    return {
      ...stringListenersOf(range => {
        reportWithin(range, []);
      }),
      Program: () => {
        for (const comment of context.sourceCode.getAllComments()) {
          const range = rangeOfComment(comment);
          reportWithin(range, labelledRangesIn(text, range));
        }
      },
    };
  },
  meta: {
    docs: { description },
    messages: {
      externalReference:
        '`{{reference}}` points at something a tracker owns, and nothing here reports it when ' +
        'it goes stale. State the constraint it stood for instead, as ' +
        'docs/wiki/practices/code-quality/external-references.md sets out.',
    },
    schema: [],
    type: 'suggestion',
  },
});
