/** Provides the routes and the validation described in openapi.yaml. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Ajv } from 'ajv';
import { parse } from 'yaml';

interface Schema {
  $ref?: string;
  type?: string;
  example?: unknown;
  enum?: unknown[];
  minimum?: number;
  items?: Schema;
  properties?: Record<string, Schema>;
  allOf?: Schema[];
  oneOf?: Schema[];
  anyOf?: Schema[];
  discriminator?: { propertyName: string, mapping?: Record<string, string> };
}

interface Content {
  content?: Record<string, { schema?: Schema }>;
}

interface SpecOperation {
  parameters?: { name: string, in: string, schema: Schema }[];
  requestBody?: Content;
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
  hasBody: boolean;
  /** Returns the parameters of the path or null if it belongs to another operation. */
  match(method: string, path: string): Params | null;
  /** Return what is wrong or null. */
  validateBody(body: unknown, params: Params): string | null;
  validateResponse(status: number, body: unknown, params: Params): string | null;
  /** The success response with values made up from its schema. */
  example(params: Params): { status: number, body: object };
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

  function example(reference: Schema): unknown {
    const schema = dereference(reference);
    if (schema.example !== undefined) return schema.example;
    if (schema.enum) return schema.enum[0];
    if (schema.allOf) return Object.assign({}, ...schema.allOf.map(example));
    const variants = schema.oneOf ?? schema.anyOf;
    if (variants) return example(variants[0]);
    switch (schema.type) {
      case 'array': return schema.items ? [example(schema.items)] : [];
      case 'integer':
      case 'number': return schema.minimum ?? 0;
      case 'boolean': return false;
      case 'string': return '';
      default: return Object.fromEntries(
        Object.entries(schema.properties ?? {}).map(([key, value]) => [key, example(value)]),
      );
    }
  }

  function createOperation(path: string, method: string, operation: SpecOperation): Operation {
    const parameters = (operation.parameters ?? []).filter(parameter => parameter.in === 'path');
    const pattern = new RegExp(`^${path.replace(/\/$/, '').replace(/\{(\w+)\}/g, '(?<$1>[^/]+)')}/?$`);
    const success = Object.keys(operation.responses).find(status => status.startsWith('2')) ?? '200';

    return {
      id: `${method.toUpperCase()} ${path}`,
      hasBody: operation.requestBody !== undefined,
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
      validateBody: (body, params) => validate(selectVariant(json(operation.requestBody), params), body),
      validateResponse(status, body, params) {
        const response = operation.responses[status] ?? operation.responses[status < 300 ? success : 'default'];
        return validate(selectVariant(json(response), params), body);
      },
      example(params) {
        const schema = selectVariant(json(operation.responses[success]), params);
        return { status: Number(success), body: schema ? example(schema) as object : {} };
      },
    };
  }

  return Object.entries(spec.paths).flatMap(([path, methods]) => Object.entries(methods)
    .filter(([method]) => ['get', 'put', 'post', 'delete', 'patch'].includes(method))
    .map(([method, operation]) => createOperation(path, method, operation)));
}
