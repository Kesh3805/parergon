export function drawnByReact(props: object, provider?: object): Promise<{ host: HTMLElement; unmount(): void }>;
export function partByReact(
  entry: string,
  name: string,
  props: object,
  provider?: object,
  within?: (h: (...args: any[]) => unknown, inner: unknown, parts: Record<string, any>) => unknown,
): Promise<{ readonly host: HTMLElement; readonly render: (props: object) => Promise<void>; readonly unmount: () => void }>;
export function sourceOf(path: string): Promise<string>;
export function reactCards(): Promise<Record<string, unknown>>;
