import { ApiError, FinishReason, GoogleGenAI, type Part } from '@google/genai';
import { z, type ZodType, type ZodTypeDef } from 'zod';
import { env } from '../../config/env.js';
import { MEDILENS_SYSTEM_PROMPT } from '../../prompts/systemPrompts.js';
import { AppError, ServiceUnavailableError } from '../../utils/errors.js';
import { log } from '../../utils/logger.js';

let aiClient: GoogleGenAI | null = null;
let cachedClientKey = '';

function getClient(): GoogleGenAI {
  if (!env.GEMINI_API_KEY) {
    throw new ServiceUnavailableError(
      'Gemini AI is not configured on the server. Add GEMINI_API_KEY to backend/.env to enable AI analysis.',
      'GEMINI_NOT_CONFIGURED',
      { requiredEnv: ['GEMINI_API_KEY', 'GEMINI_MODEL'] }
    );
  }
  const cacheSignature = `${env.GEMINI_API_KEY}|${env.GEMINI_BASE_URL ?? ''}`;
  if (!aiClient || cachedClientKey !== cacheSignature) {
    aiClient = new GoogleGenAI({
      apiKey: env.GEMINI_API_KEY,
      ...(env.GEMINI_BASE_URL ? { httpOptions: { baseUrl: env.GEMINI_BASE_URL } } : {}),
    });
    cachedClientKey = cacheSignature;
  }
  return aiClient;
}

/** Converts Zod 3 definitions into Gemini-compatible JSON Schema subsets cleanly. */
function zodToGeminiSchema(schema: ZodType<unknown, ZodTypeDef, unknown>): Record<string, unknown> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const def = (schema as any)._def;
  if (!def) return {};

  switch (def.typeName) {
    case 'ZodString':
      return { type: 'string' };
    case 'ZodNumber':
      return { type: 'number' };
    case 'ZodBoolean':
      return { type: 'boolean' };
    case 'ZodLiteral':
      return { type: typeof def.value === 'string' ? 'string' : 'number', enum: [def.value] };
    case 'ZodEnum':
      return { type: 'string', enum: def.values };
    case 'ZodArray':
      return { type: 'array', items: zodToGeminiSchema(def.type) };
    case 'ZodObject': {
      const shape = typeof def.shape === 'function' ? def.shape() : def.shape;
      const properties: Record<string, unknown> = {};
      const required: string[] = [];
      for (const [key, val] of Object.entries(shape)) {
        const inner = val as ZodType<unknown, ZodTypeDef, unknown>;
        properties[key] = zodToGeminiSchema(inner);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const t = (inner as any)?._def?.typeName;
        if (t !== 'ZodOptional' && t !== 'ZodDefault') {
          required.push(key);
        }
      }
      return { type: 'object', properties, required };
    }
    case 'ZodOptional':
    case 'ZodDefault':
      return zodToGeminiSchema(def.innerType);
    case 'ZodNullable': {
      const inner = zodToGeminiSchema(def.innerType);
      return { ...inner, nullable: true };
    }
    case 'ZodUnion': {
      const options = (def.options as ZodType<unknown, ZodTypeDef, unknown>[]).map(zodToGeminiSchema);
      return { anyOf: options };
    }
    default:
      return {};
  }
}

export interface TokenUsageRecord {
  operation: string;
  model: string;
  promptTokens: number;
  candidateTokens: number;
  totalTokens: number;
  durationMs: number;
}

const recentTokenStats: TokenUsageRecord[] = [];

export function getRecentTokenUsage(): TokenUsageRecord[] {
  return [...recentTokenStats];
}

function recordTokenUsage(entry: TokenUsageRecord): void {
  recentTokenStats.push(entry);
  if (recentTokenStats.length > 50) {
    recentTokenStats.shift();
  }
  log.info('ai_call', {
    operation: entry.operation,
    model: entry.model,
    tokens: entry.totalTokens,
    duration_ms: entry.durationMs,
  });
}

function stripMarkdownJsonFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  return trimmed;
}

function isTransientGeminiError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return [408, 429, 500, 502, 503, 504].includes(error.status);
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      error.name === 'AbortError' ||
      msg.includes('429') ||
      msg.includes('503') ||
      msg.includes('rate limit') ||
      msg.includes('temporarily unavailable') ||
      msg.includes('timeout') ||
      msg.includes('econnreset')
    );
  }
  return false;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface StructuredGenerationOptions<T> {
  operation: string;
  prompt: string;
  schema: ZodType<T, ZodTypeDef, unknown>;
  inlineMedia?: {
    mimeType: string;
    base64Data: string;
  };
  temperature?: number;
  timeoutMs?: number;
  maxRetries?: number;
}

export async function generateStructuredJson<T>(
  options: StructuredGenerationOptions<T>
): Promise<T> {
  const client = getClient();
  const model = env.GEMINI_MODEL;
  const timeoutMs = options.timeoutMs ?? env.GEMINI_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? 2;

  const parts: Part[] = [{ text: options.prompt }];
  if (options.inlineMedia) {
    parts.push({
      inlineData: {
        mimeType: options.inlineMedia.mimeType,
        data: options.inlineMedia.base64Data,
      },
    });
  }

  const responseJsonSchema = zodToGeminiSchema(options.schema as ZodType<unknown, ZodTypeDef, unknown>);
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const startedAt = Date.now();

    try {
      const response = await client.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction: MEDILENS_SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          ...(Object.keys(responseJsonSchema).length > 0 ? { responseJsonSchema } : {}),
          temperature: options.temperature ?? 0.1,
          abortSignal: controller.signal,
        },
      });

      const finish = response.candidates?.[0]?.finishReason;
      if (
        response.promptFeedback?.blockReason ||
        finish === FinishReason.SAFETY ||
        finish === FinishReason.PROHIBITED_CONTENT
      ) {
        throw new AppError(
          'This document could not be processed by the AI safety filter.',
          422,
          'AI_DECLINED'
        );
      }

      const rawText = response.text;
      if (!rawText) {
        throw new AppError('AI model returned an empty response', 502, 'AI_EMPTY_RESPONSE');
      }

      const usage = response.usageMetadata;
      recordTokenUsage({
        operation: options.operation,
        model,
        promptTokens: usage?.promptTokenCount ?? 0,
        candidateTokens: usage?.candidatesTokenCount ?? 0,
        totalTokens: usage?.totalTokenCount ?? 0,
        durationMs: Date.now() - startedAt,
      });

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(stripMarkdownJsonFences(rawText));
      } catch {
        throw new AppError(
          'AI response was not valid JSON and was safely rejected',
          502,
          'AI_MALFORMED_JSON'
        );
      }

      const validated = options.schema.safeParse(parsedJson);
      if (!validated.success) {
        throw new AppError(
          'AI response failed strict clinical schema validation',
          502,
          'AI_SCHEMA_VALIDATION_FAILED',
          validated.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
        );
      }

      return validated.data;
    } catch (error) {
      lastError = error;
      if (error instanceof AppError && error.code === 'AI_DECLINED') {
        throw error;
      }
      const shouldRetry = attempt < maxRetries && isTransientGeminiError(error);
      log.warn('ai_failure', {
        operation: options.operation,
        attempt: attempt + 1,
        code: error instanceof AppError ? error.code : error instanceof ApiError ? String(error.status) : 'unknown',
      });
      if (!shouldRetry) {
        break;
      }
      await sleep(450 * Math.pow(2, attempt) + Math.random() * 200);
    } finally {
      clearTimeout(timer);
    }
  }

  if (lastError instanceof AppError) {
    throw lastError;
  }

  if (lastError instanceof Error && lastError.name === 'AbortError') {
    throw new AppError('AI processing timed out. Please try again.', 504, 'AI_TIMEOUT');
  }

  if (lastError instanceof ApiError && lastError.status === 429) {
    throw new ServiceUnavailableError(
      'The AI explanation service is busy right now. Please try again in a minute.',
      'AI_BUSY'
    );
  }

  throw new AppError(
    'Unable to complete AI analysis right now. Please try again shortly.',
    502,
    'AI_PROVIDER_ERROR'
  );
}
