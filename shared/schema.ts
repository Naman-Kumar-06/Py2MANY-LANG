import { pgTable, text, serial, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const history = pgTable("history", {
  id: serial("id").primaryKey(),
  pythonCode: text("python_code").notNull(),
  targetLanguage: text("target_language").notNull().default('cpp'),
  generatedCode: text("generated_code"),
  status: text("status").notNull(), // 'success', 'error'
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertHistorySchema = createInsertSchema(history).omit({ id: true, createdAt: true });
export type InsertHistory = z.infer<typeof insertHistorySchema>;
export type HistoryItem = typeof history.$inferSelect;

export const transpileRequestSchema = z.object({
  code: z.string().min(1, "Code is required"),
  language: z.enum(['cpp', 'rust', 'go']).default('cpp'),
});
export type TranspileRequest = z.infer<typeof transpileRequestSchema>;

export const transpileResponseSchema = z.object({
  generatedCode: z.string(),
  output: z.string().optional(),
});
export type TranspileResponse = z.infer<typeof transpileResponseSchema>;

export const transpileAllRequestSchema = z.object({
  code: z.string().min(1, "Code is required"),
});
export type TranspileAllRequest = z.infer<typeof transpileAllRequestSchema>;

export const singleLangResultSchema = z.object({
  generatedCode: z.string().nullable(),
  error: z.string().nullable(),
});

export const transpileAllResponseSchema = z.object({
  cpp: singleLangResultSchema,
  rust: singleLangResultSchema,
  go: singleLangResultSchema,
});
export type TranspileAllResponse = z.infer<typeof transpileAllResponseSchema>;

export const validateRequestSchema = z.object({
  code: z.string().min(1, "Code is required"),
  target: z.enum(['cpp', 'rust', 'go']).default('cpp'),
});
export type ValidateRequest = z.infer<typeof validateRequestSchema>;

export const validateResponseSchema = z.object({
  status: z.enum(['MATCH', 'MISMATCH', 'ERROR']),
  python_output: z.string(),
  target_output: z.string(),
  compile_time_ms: z.number().nullable(),
  execution_time_ms: z.number().nullable(),
  binary_size_kb: z.number().nullable(),
  errors: z.array(z.string()),
});
export type ValidateResponse = z.infer<typeof validateResponseSchema>;
