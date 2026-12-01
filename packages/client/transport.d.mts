export function camelize<T = unknown>(value: unknown): T;
export function createTransport(client: {
  rpc: (
    name: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{
    data: unknown;
    error: { message: string; code?: string } | null;
  }>;
}): <T = unknown>(path: string, method?: string, body?: unknown) => Promise<T>;
