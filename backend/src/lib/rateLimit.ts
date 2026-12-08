import type { Request, Response, NextFunction } from 'express';

interface RateLimitOptions {
  windowMs: number;
  max: number;
  message: string;
  skipSuccessfulRequests?: boolean;
  enabled?: boolean;
}

interface HitRecord {
  count: number;
  resetAt: number;
}

/**
 * Simple in-memory fixed-window rate limiter keyed by client IP.
 */
export function createRateLimiter({
  windowMs,
  max,
  message,
  skipSuccessfulRequests = false,
  enabled = true,
}: RateLimitOptions) {
  const hits = new Map<string, HitRecord>();

  const recordHit = (key: string, now: number) => {
    const current = hits.get(key);
    if (!current || current.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return 1;
    }
    current.count += 1;
    return current.count;
  };

  return (req: Request, res: Response, next: NextFunction) => {
    if (!enabled) return next();
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';

    // Prune expired entries occasionally to keep memory bounded
    if (hits.size > 1000) {
      for (const [k, rec] of hits) {
        if (rec.resetAt <= now) hits.delete(k);
      }
    }

    const current = hits.get(key);
    if (current && current.resetAt > now && current.count >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ error: message });
    }

    if (skipSuccessfulRequests) {
      res.on('finish', () => {
        if (res.statusCode < 400) {
          hits.delete(key);
        } else {
          recordHit(key, Date.now());
        }
      });
      return next();
    }

    recordHit(key, now);
    return next();
  };
}
