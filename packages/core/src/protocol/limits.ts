/** Resource budgets (threat model T5). Every limit is enforced before commit. */
export interface Limits {
  readonly maxNodes: number;
  readonly maxDepth: number;
  readonly maxChildren: number;
  readonly maxPropDepth: number;
  readonly maxStringLength: number;
  readonly maxTextLength: number;
  readonly maxPatchOps: number;
  readonly maxBufferedEvents: number;
  readonly dedupeWindow: number;
  readonly maxArrayLength: number;
  readonly maxDataDepth: number;
  readonly maxUrlLength: number;
  readonly maxSurfacesPerMessage: number;
  readonly maxIdLength: number;
}

export const DEFAULT_LIMITS: Limits = Object.freeze({
  maxNodes: 500,
  maxDepth: 16,
  maxChildren: 200,
  maxPropDepth: 8,
  maxStringLength: 20_000,
  maxTextLength: 1_000_000,
  maxPatchOps: 500,
  maxBufferedEvents: 64,
  dedupeWindow: 256,
  maxArrayLength: 10_000,
  maxDataDepth: 32,
  maxUrlLength: 2_048,
  maxSurfacesPerMessage: 32,
  maxIdLength: 128,
});

export function resolveLimits(overrides?: Partial<Limits>): Limits {
  return overrides ? Object.freeze({ ...DEFAULT_LIMITS, ...overrides }) : DEFAULT_LIMITS;
}

/** Host security policy. */
export interface Policy {
  /** Names of host-registered actions that specs may reference. */
  readonly actions?: readonly string[];
  /**
   * Fields of your data that hold money in cents, such as `["amount"]`. A unit like "USD/100", which
   * divides by a hundred, is refused for any other, unless the field's own name says so ("totalCents").
   */
  readonly cents?: readonly string[];
  readonly url?: UrlPolicy;
}

export interface UrlPolicy {
  /** Allowed URL protocols, including the colon. Default: https:, http:, mailto:. */
  readonly protocols?: readonly string[];
  /** If set, http(s) URLs must have one of these origins (e.g. "https://cdn.example.com"). */
  readonly origins?: readonly string[];
  /** Allow relative URLs (never protocol-relative "//host"). Default false. */
  readonly allowRelative?: boolean;
}

export const DEFAULT_URL_PROTOCOLS: readonly string[] = Object.freeze(["https:", "http:", "mailto:"]);
