import { z } from 'zod';
import {
  transpileRequestSchema,
  transpileResponseSchema,
  transpileAllRequestSchema,
  transpileAllResponseSchema,
  validateRequestSchema,
  validateResponseSchema,
  history,
} from './schema';

export const api = {
  transpile: {
    method: 'POST' as const,
    path: '/api/transpile' as const,
    input: transpileRequestSchema,
    responses: {
      200: transpileResponseSchema,
      400: z.object({ message: z.string() }),
      500: z.object({ message: z.string() }),
    },
  },
  transpileAll: {
    method: 'POST' as const,
    path: '/api/transpile-all' as const,
    input: transpileAllRequestSchema,
    responses: {
      200: transpileAllResponseSchema,
      400: z.object({ message: z.string() }),
      500: z.object({ message: z.string() }),
    },
  },
  validate: {
    method: 'POST' as const,
    path: '/api/validate' as const,
    input: validateRequestSchema,
    responses: {
      200: validateResponseSchema,
      400: z.object({ message: z.string() }),
      500: z.object({ message: z.string() }),
    },
  },
  history: {
    list: {
      method: 'GET' as const,
      path: '/api/history' as const,
      responses: {
        200: z.array(z.custom<typeof history.$inferSelect>()),
      },
    },
  }
};

// ============================================
// TYPE HELPERS — Infer types from schemas
// ============================================
export type TranspileRequest = z.infer<typeof api.transpile.input>;
export type TranspileResponse = z.infer<typeof api.transpile.responses[200]>;
export type TranspileAllRequest = z.infer<typeof api.transpileAll.input>;
export type TranspileAllResponse = z.infer<typeof api.transpileAll.responses[200]>;
export type ValidateRequest = z.infer<typeof api.validate.input>;
export type ValidateResponse = z.infer<typeof api.validate.responses[200]>;
export type HistoryItem = z.infer<typeof api.history.list.responses[200]>[number];

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
