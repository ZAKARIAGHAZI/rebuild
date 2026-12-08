import { ApiError } from './errors.js';
export function invalid(message: string): never { throw new ApiError('VALIDATION_ERROR', message); }
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('A JSON object is required.');
  return value as Record<string, unknown>;
}
export function validateId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value)) invalid('Invalid lot ID.');
  return value;
}
export function emptyBody(value: unknown): void {
  if (Object.keys(object(value)).length) invalid('This action accepts only an empty object.');
}
export function createInput(value: unknown) {
  const input = object(value);
  const allowed = ['id', 'title', 'description', 'category', 'quantity', 'unit', 'location'];
  if (Object.keys(input).some(key => !allowed.includes(key))) invalid('Unknown lot input property.');
  const trimmed = (name: string): string => {
    const value = input[name];
    if (typeof value !== 'string' || !value.trim() || value.trim().length > 120) invalid(`${name} must contain 1–120 characters.`);
    return value.trim();
  };
  const description = input.description === undefined ? '' : input.description;
  if (typeof description !== 'string' || description.length > 1000) invalid('description must be at most 1000 characters.');
  if (typeof input.quantity !== 'number' || !Number.isSafeInteger(input.quantity) || input.quantity <= 0) invalid('quantity must be a positive safe integer.');
  if (!['tiles', 'wood', 'metal', 'other'].includes(input.category as string)) invalid('Invalid category.');
  if (!['box', 'piece', 'kg', 'm2'].includes(input.unit as string)) invalid('Invalid unit.');
  return { id: validateId(input.id), title: trimmed('title'), description,
    category: input.category as string, quantity: input.quantity, unit: input.unit as string, location: trimmed('location') };
}
