import type { ZodError, ZodType, ZodTypeDef } from 'zod';

const issuesOf = (error: ZodError): string =>
  error.issues.map(issue => `  ${issue.path.join('.') || '<root>'}: ${issue.message}`).join('\n');

/**
 * Validates a loaded document against a schema, naming the file it came from when it fails.
 *
 * The file name is a parameter rather than derived, because both of this module's callers read a
 * file the other also reads about: a message saying only which keys are wrong leaves the reader to
 * work out whether the policy or the ledger is the one at fault.
 *
 * The schema is taken as {@link ZodType} over its output and input types rather than as
 * `ZodTypeAny`, whose three `any` parameters make `safeParse` return `any` and hand every caller an
 * unchecked value out of the one function whose job is checking.
 *
 * @throws {Error} If the value does not satisfy the schema, listing every offending key.
 */
export const parse = <Output, Input>(
  schema: ZodType<Output, ZodTypeDef, Input>,
  fileName: string,
  value: unknown,
): Output => {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new Error(`${fileName} is invalid:\n${issuesOf(result.error)}`);
  }
  return result.data;
};
