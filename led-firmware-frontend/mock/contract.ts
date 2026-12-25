/** Checks answers of the backend with openapi.yaml. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Ajv } from 'ajv';
import { parse } from 'yaml';

interface Schema {
  $ref?: string;
  type?: string;
  discriminator?: { propertyName: string, mapping?: Record<string, string> };
}

interface Content {
  content?: Record<string, { schema?: Schema }>;
}

interface SpecOperation {
  parameters?: { name: string, in: string, schema: Schema }[];
  responses: Record<string, Content>;
}

export interface Spec {
  paths: Record<string, Record<string, SpecOperation>>;
  components: { schemas: Record<string, Schema> };
}

export type Params = Record<string, string | number>;

export interface Operation {
  /** Method and path as written in openapi.yaml, e.g. `GET /palettes/`. */
  id: string;
  /** Returns the parameters of the path or null if it belongs to another operation. */
  match(method: string, path: string): Params | null;
  /** Returns what is wrong or null. */
  validateResponse(status: number, body: unknown, params: Params): string | null;
}

const json = (content?: Content) => content?.content?.['application/json']?.schema;

export function readSpec(): Spec {
  return parse(readFileSync(resolve(import.meta.dirname, '../../openapi.yaml'), 'utf8'));
}

export function createContract(spec: Spec): Operation[] {
  // The keywords and formats of OpenAPI, e.g. int32, are unknown to JSON schema.
  const ajv = new Ajv({ strict: false, validateFormats: false });
  ajv.addSchema(spec, 'openapi');

  function dereference(schema: Schema): Schema {
    if (!schema.$ref) return schema;
    const target = schema.$ref.split('/').slice(1)
      .reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], spec);
    return dereference(target as Schema);
  }

  // The variants only have optional properties, so the data fits several of them. The device tells
  // them apart by the parameter of the path which is named like the discriminator.
  function selectVariant(schema: Schema | undefined, params: Params): Schema | undefined {
    const discriminator = schema && dereference(schema).discriminator;
    if (!discriminator) return schema;
    const $ref = discriminator.mapping?.[params[discriminator.propertyName]];
    return $ref ? { $ref } : undefined;
  }

  function validate(schema: Schema | undefined, value: unknown): string | null {
    if (!schema) return null;
    const check = ajv.compile(JSON.parse(JSON.stringify(schema).replaceAll('"#/', '"openapi#/')));
    if (check(value)) return null;
    const { instancePath, message, params } = check.errors![0];
    const allowed = params.allowedValues ? `: ${params.allowedValues.join(', ')}` : '';
    return `${instancePath.slice(1) || 'Body'} ${message}${allowed}`;
  }

  function createOperation(path: string, method: string, operation: SpecOperation): Operation {
    const parameters = (operation.parameters ?? []).filter(parameter => parameter.in === 'path');
    const pattern = new RegExp(`^${path.replace(/\/$/, '').replace(/\{(\w+)\}/g, '(?<$1>[^/]+)')}/?$`);
    const success = Object.keys(operation.responses).find(status => status.startsWith('2')) ?? '200';

    return {
      id: `${method.toUpperCase()} ${path}`,
      match(requestMethod, requestPath) {
        const match = requestMethod === method.toUpperCase() && requestPath.match(pattern);
        if (!match) return null;
        const params: Params = {};
        for (const { name, schema } of parameters) {
          const text = match.groups![name];
          params[name] = /^\d+$/.test(text) && dereference(schema).type === 'integer' ? Number(text) : text;
          if (validate(schema, params[name])) return null;
        }
        return params;
      },
      validateResponse(status, body, params) {
        const response = operation.responses[status] ?? operation.responses[status < 300 ? success : 'default'];
        return validate(selectVariant(json(response), params), body);
      },
    };
  }

  return Object.entries(spec.paths).flatMap(([path, methods]) => Object.entries(methods)
    .filter(([method]) => ['get', 'put', 'post', 'delete', 'patch'].includes(method))
    .map(([method, operation]) => createOperation(path, method, operation)));
}
