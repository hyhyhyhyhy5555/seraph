import { performance } from "node:perf_hooks";

import type { RequestHandler } from "express";

export function createRequestLimit(requestsPerMinute: number): RequestHandler {
  let resetAt = 0;
  let accepted = 0;

  return (_request, response, next) => {
    const now = performance.now();
    if (now >= resetAt) {
      resetAt = now + 60_000;
      accepted = 0;
    }

    if (accepted >= requestsPerMinute) {
      response.set("Retry-After", String(Math.ceil((resetAt - now) / 1000)));
      response.set("Cache-Control", "no-store");
      response.status(429).json({ error: "Too many requests" });
      return;
    }

    accepted += 1;
    next();
  };
}
