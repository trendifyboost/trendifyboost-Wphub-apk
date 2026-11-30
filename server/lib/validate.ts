import { badRequest } from './errors';

export function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw badRequest('Request body must be a JSON object');
  }
  return value as Record<string, unknown>;
}

export function requireString(
  body: Record<string, unknown>,
  key: string,
  { max = 200, min = 1 }: { max?: number; min?: number } = {}
): string {
  const value = body[key];
  if (typeof value !== 'string' || value.trim().length < min || value.length > max) {
    throw badRequest(`"${key}" must be a string of ${min}-${max} characters`);
  }
  return value.trim();
}

export function optionalString(
  body: Record<string, unknown>,
  key: string,
  { max = 200 }: { max?: number } = {}
): string | undefined {
  const value = body[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || value.length > max) {
    throw badRequest(`"${key}" must be a string of at most ${max} characters`);
  }
  return value.trim();
}

export function requireNumber(
  body: Record<string, unknown>,
  key: string,
  { min = -Infinity, max = Infinity }: { min?: number; max?: number } = {}
): number {
  const value = body[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw badRequest(`"${key}" must be a number between ${min} and ${max}`);
  }
  return value;
}

export function optionalNumber(
  body: Record<string, unknown>,
  key: string,
  { min = -Infinity, max = Infinity }: { min?: number; max?: number } = {}
): number | undefined {
  const value = body[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw badRequest(`"${key}" must be a number between ${min} and ${max}`);
  }
  return value;
}

export function requireBoolean(body: Record<string, unknown>, key: string): boolean {
  const value = body[key];
  if (typeof value !== 'boolean') throw badRequest(`"${key}" must be a boolean`);
  return value;
}

export function optionalBoolean(body: Record<string, unknown>, key: string): boolean | undefined {
  const value = body[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'boolean') throw badRequest(`"${key}" must be a boolean`);
  return value;
}
