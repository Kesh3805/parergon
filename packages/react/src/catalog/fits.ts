/**
 * What data suits a card, kept by its definition and out of the component: a server can ask without loading one.
 * The answer is what the record lacks, in words, or undefined when the card can be drawn.
 */
export const fits = new WeakMap<object, (data: unknown, fields: unknown) => string | undefined>();
