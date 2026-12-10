const UnvalidatedRequestParamMessage =
  'Declare a DTO class for this @Body()/@Query() parameter: an inline object type, a primitive ' +
  'or a union erases to Object at runtime, so the global ValidationPipe never validates it.';

const RequestParamDecorator = 'Decorator > CallExpression[callee.name=/^(Body|Query)$/]';

const WholeRequestParamDecorator = `${RequestParamDecorator}[arguments.length=0]`;

const NonClassParamType =
  '/^TS(UnionType|IntersectionType|ArrayType|TupleType|AnyKeyword|ObjectKeyword|' +
  'StringKeyword|NumberKeyword|BooleanKeyword)$/';

export const UnvalidatedRequestParamRestrictions = [
  {
    message: UnvalidatedRequestParamMessage,
    selector:
      ":matches(Identifier[typeAnnotation.typeAnnotation.type='TSTypeLiteral'], " +
      "AssignmentPattern[left.typeAnnotation.typeAnnotation.type='TSTypeLiteral']) > " +
      RequestParamDecorator,
  },
  {
    message: UnvalidatedRequestParamMessage,
    selector:
      `:matches(Identifier[typeAnnotation.typeAnnotation.type=${NonClassParamType}], ` +
      `AssignmentPattern[left.typeAnnotation.typeAnnotation.type=${NonClassParamType}], ` +
      'Identifier:not([typeAnnotation]), AssignmentPattern:not([left.typeAnnotation])) > ' +
      WholeRequestParamDecorator,
  },
];
