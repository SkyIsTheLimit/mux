import { Ajv } from "ajv";

export function compilePluginToolSchema(schema: Record<string, unknown>) {
  return new Ajv({ strict: false, addUsedSchema: false }).compile(schema);
}
