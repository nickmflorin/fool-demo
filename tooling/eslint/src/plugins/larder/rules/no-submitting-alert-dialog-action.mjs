const SubmittingActionSelector =
  "JSXOpeningElement[name.name='AlertDialogAction'] > " +
  "JSXAttribute[name.name='type'][value.value='submit'], " +
  "JSXOpeningElement[name.name='AlertDialogAction'] > " +
  "JSXAttribute[name.name='type'] > JSXExpressionContainer > Literal[value='submit']";

const isTypeOrSpread = attribute =>
  attribute.type === 'JSXSpreadAttribute' || attribute.name.name === 'type';

const isFormElement = ancestor => {
  if (ancestor.type !== 'JSXElement') {
    return false;
  }
  const { name } = ancestor.openingElement;
  return (
    (name.type === 'JSXIdentifier' && (name.name === 'form' || name.name === 'Form')) ||
    (name.type === 'JSXMemberExpression' && name.property.name === 'Form')
  );
};

/**
 * Defines the rule that reports an `AlertDialogAction` that submits a form: one typed as a submit
 * button, or one with no `type` inside a form.
 *
 * Radix closes the dialog when its action is clicked, before the request the click started has an
 * outcome, so a failure has no dialog left to report it in. Where the dialog's content unmounts at
 * once, the request is not sent either. A button with no `type` inside a form
 * is a submit button by the HTML specification's default.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoSubmittingAlertDialogActionRule = {
  create: context => ({
    "JSXOpeningElement[name.name='AlertDialogAction']": node => {
      if (node.attributes.some(isTypeOrSpread)) {
        return;
      }
      if (context.sourceCode.getAncestors(node).some(isFormElement)) {
        context.report({ messageId: 'submittingAction', node });
      }
    },
    [SubmittingActionSelector]: node => {
      context.report({ messageId: 'submittingAction', node });
    },
  }),
  meta: {
    docs: {
      description: 'Disallow submitting a form from an AlertDialogAction.',
    },
    messages: {
      submittingAction:
        "AlertDialogAction closes the dialog on click, before the request's outcome is known. " +
        'Confirm with a plain Button that awaits the request.',
    },
    schema: [],
    type: 'problem',
  },
};
