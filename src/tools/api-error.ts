export class ApiError extends Error {
  constructor(
    public readonly service: string,
    public readonly status: number,
    message?: string,
  ) {
    super(message || `${service} API error (${status})`);
    this.name = "ApiError";
  }
}

export function formatApiError(err: unknown): string {
  if (err instanceof ApiError) {
    return `${err.service} unavailable (${err.status})`;
  }
  if (err instanceof Error) return err.message;
  return "Unknown API error";
}