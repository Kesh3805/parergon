/** Sets an own property, also where the name is one every object inherits, such as "__proto__" or "constructor". */
export function put(target: object, key: string, value: unknown): void {
  if (key in target) Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
  else (target as Record<string, unknown>)[key] = value;
}
