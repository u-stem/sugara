/**
 * Exposes the fields of a parsed JSON body as unknown values, for routes that
 * check fields by hand instead of using a schema. A body that is not an object
 * (e.g. `null`) has no fields, so it fails the caller's own checks with a 400
 * rather than throwing on property access.
 */
export function bodyFields(body: unknown): Record<string, unknown> {
  return typeof body === "object" && body !== null ? { ...body } : {};
}
