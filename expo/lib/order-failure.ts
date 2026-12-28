import { ApiError } from "./api.gen";

/** Why a decision didn't save, in the server's own plain words when it sent any. */
export function decisionFailure(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 401) {
    const body = error.body;
    if (body && typeof body === "object" && "error" in body && typeof body.error === "string" && body.error !== "Invalid input") {
      return body.error;
    }
  }
  return fallback;
}
