import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import sharp from 'sharp';
import { createWorker, type Worker } from 'tesseract.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import { log } from '../../utils/logger.js';

const require = createRequire(import.meta.url);

const TESSERACT_TIMEOUT_MS = 20_000;

function hasLocalTesseractRuntime(): boolean {
  try {
    const corePkgJson = require.resolve('tesseract.js-core/package.json');
    const coreDir = path.dirname(corePkgJson);
    const hasWasm =
      fs.existsSync(path.join(coreDir, 'tesseract-core-simd.wasm')) ||
      fs.existsSync(path.join(coreDir, 'tesseract-core-simd-lstm.wasm')) ||
      fs.existsSync(path.join(coreDir, 'tesseract-core.wasm'));
    return hasWasm;
  } catch {
    return false;
  }
}

function resolveLocalTesseractLangPath(): string | undefined {
  try {
    const pkgJsonPath = require.resolve('@tesseract.js-data/eng/package.json');
    const pkgDir = path.dirname(pkgJsonPath);
    const bestDir = path.join(pkgDir, '4.0.0_best_int');
    if (fs.existsSync(path.join(bestDir, 'eng.traineddata.gz'))) {
      return bestDir;
    }
    const baseDir = path.join(pkgDir, '4.0.0');
    if (fs.existsSync(path.join(baseDir, 'eng.traineddata.gz'))) {
      return baseDir;
    }
  } catch {
    // Fallback to tesseract.js default if local data package is unavailable
  }
  return undefined;
}

export interface OcrOutput {
  text: string;
  confidence: number;
  provider: string;
  preprocessedImageBase64: string;
  preprocessedMimeType: 'image/png';
  lowQualityWarning?: string;
  uncertainWords: string[];
  isRawScan: boolean;
}

let sharedTesseractWorker: Promise<Worker> | null = null;
let workerFailureCallback: ((err: Error) => void) | null = null;

function resetTesseractWorker(err?: unknown): void {
  const workerPromise = sharedTesseractWorker;
  sharedTesseractWorker = null;
  if (workerPromise) {
    void workerPromise.then((w) => w.terminate()).catch(() => undefined);
  }
  if (workerFailureCallback && err !== undefined) {
    const rejectFn = workerFailureCallback;
    workerFailureCallback = null;
    rejectFn(err instanceof Error ? err : new Error(String(err)));
  }
}

function getTesseractWorker(): Promise<Worker> {
  if (!hasLocalTesseractRuntime()) {
    return Promise.reject(new Error('Tesseract WebAssembly binaries are unavailable in this runtime.'));
  }
  if (!sharedTesseractWorker) {
    const localLangPath = resolveLocalTesseractLangPath();
    sharedTesseractWorker = createWorker('eng', 1, {
      ...(localLangPath ? { langPath: localLangPath, gzip: true } : {}),
      cacheMethod: 'none',
      errorHandler: (err) => {
        const msg = String(err);
        if (env.NODE_ENV !== 'test') {
          log.warn('tesseract_worker_warning', { detail: msg.slice(0, 140) });
        }
        if (/aborted|enoent|wasm|runtimeerror/i.test(msg)) {
          resetTesseractWorker(new Error(msg));
        }
      },
    }).catch((err) => {
      sharedTesseractWorker = null;
      throw err;
    });
  }
  return sharedTesseractWorker;
}

export async function closeOcrResources(): Promise<void> {
  if (sharedTesseractWorker) {
    const worker = await sharedTesseractWorker.catch(() => null);
    sharedTesseractWorker = null;
    await worker?.terminate();
  }
}

export async function preprocessImageForOcr(imageBuffer: Buffer): Promise<{
  ocrBuffer: Buffer;
  aiBuffer: Buffer;
  width: number;
  height: number;
}> {
  try {
    const baseImage = sharp(imageBuffer, {
      limitInputPixels: 60_000_000,
      failOn: 'error',
    }).rotate();
    const metadata = await baseImage.metadata();
    const longest = Math.max(metadata.width ?? 0, metadata.height ?? 0);
    const ocrTarget = longest > 0 && longest < 1400 ? Math.min(2200, longest * 2) : Math.min(longest || 2200, 2600);

    // High-contrast grayscale PNG with EXIF metadata stripped and transparent backgrounds flattened
    const ocrBuffer = await baseImage
      .clone()
      .resize({
        width: ocrTarget,
        height: ocrTarget,
        fit: 'inside',
        withoutEnlargement: false,
      })
      .flatten({ background: '#ffffff' })
      .grayscale()
      .normalize()
      .sharpen({ sigma: 0.8 })
      .png()
      .toBuffer();

    const aiBuffer = await baseImage
      .clone()
      .resize({
        width: 1800,
        height: 1800,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .flatten({ background: '#ffffff' })
      .png({ quality: 90 })
      .toBuffer();

    return {
      ocrBuffer,
      aiBuffer,
      width: metadata.width ?? 0,
      height: metadata.height ?? 0,
    };
  } catch {
    throw new AppError(
      'This image appears damaged or too large to open. Please try another photograph.',
      422,
      'DAMAGED_FILE'
    );
  }
}

async function runTesseractOcr(pngBuffer: Buffer): Promise<{
  text: string;
  confidence: number;
  uncertainWords: string[];
}> {
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  const workerFailure = new Promise<never>((_resolve, reject) => {
    workerFailureCallback = reject;
    timeoutHandle = setTimeout(() => {
      resetTesseractWorker(new Error('Tesseract OCR timed out'));
    }, TESSERACT_TIMEOUT_MS);
  });

  try {
    const result = await Promise.race([
      (async () => {
        const worker = await getTesseractWorker();
        return worker.recognize(pngBuffer, {}, { text: true, blocks: true });
      })(),
      workerFailure,
    ]);

    const text = (result.data.text || '').trim();
    const rawConf = typeof result.data.confidence === 'number' ? result.data.confidence / 100 : 0.4;
    const clampedConf = Math.max(0.05, Math.min(0.99, Number(rawConf.toFixed(2))));
    const words =
      result.data.blocks?.flatMap((b) =>
        b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words))
      ) ?? [];
    const uncertainWords = words
      .filter((w) => w.confidence < 75 && /\w/.test(w.text))
      .map((w) => w.text.trim());

    return { text, confidence: clampedConf, uncertainWords };
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
    workerFailureCallback = null;
  }
}

async function runGoogleVisionOcr(pngBuffer: Buffer): Promise<{ text: string; confidence: number }> {
  const response = await fetch('https://vision.googleapis.com/v1/images:annotate', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': env.OCR_API_KEY,
    },
    body: JSON.stringify({
      requests: [
        {
          image: { content: pngBuffer.toString('base64') },
          features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
        },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new AppError('The text reading service could not be reached right now.', 502, 'OCR_UNAVAILABLE');
  }

  const body = (await response.json()) as {
    responses?: Array<{
      error?: unknown;
      fullTextAnnotation?: { text?: string; pages?: Array<{ confidence?: number }> };
    }>;
  };
  const first = body.responses?.[0];
  if (first?.error) {
    throw new AppError('The text reading service returned an error.', 502, 'OCR_UNAVAILABLE');
  }
  const text = first?.fullTextAnnotation?.text?.trim() ?? '';
  const confidence = first?.fullTextAnnotation?.pages?.[0]?.confidence ?? (text.length > 40 ? 0.88 : 0.4);
  return { text, confidence };
}

async function runOcrSpaceApi(pngBuffer: Buffer): Promise<{ text: string; confidence: number }> {
  const formData = new FormData();
  const blob = new Blob([new Uint8Array(pngBuffer)], { type: 'image/png' });
  formData.append('file', blob, 'medical-upload.png');
  formData.append('language', 'eng');
  formData.append('isOverlayRequired', 'false');
  formData.append('OCREngine', '2');

  const response = await fetch('https://api.ocr.space/parse/image', {
    method: 'POST',
    headers: { apikey: env.OCR_API_KEY },
    body: formData,
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(`OCR.Space API returned ${response.status}`);
  }

  const payload = (await response.json()) as {
    ParsedResults?: Array<{ ParsedText?: string }>;
  };

  const parsedText = payload.ParsedResults?.map((r) => r.ParsedText || '').join('\n').trim() || '';
  const confidence = parsedText.length > 40 ? 0.85 : 0.4;
  return { text: parsedText, confidence };
}

export async function extractTextFromImageBuffer(
  imageBuffer: Buffer,
  options: {
    geminiTranscriber?: (media: { mimeType: 'image/png'; base64Data: string }) => Promise<{
      text: string;
      confidence: number;
      is_raw_medical_scan: boolean;
    }>;
  } = {}
): Promise<OcrOutput> {
  const { ocrBuffer, aiBuffer, width, height } = await preprocessImageForOcr(imageBuffer);
  const preprocessedImageBase64 = aiBuffer.toString('base64');

  let text = '';
  let confidence = 0.2;
  let uncertainWords: string[] = [];
  let isRawScan = false;
  const provider = env.OCR_PROVIDER;
  let effectiveProvider: string = provider;

  try {
    if (provider === 'gemini' && options.geminiTranscriber) {
      const res = await options.geminiTranscriber({
        mimeType: 'image/png',
        base64Data: preprocessedImageBase64,
      });
      text = res.text.trim();
      confidence = res.confidence;
      isRawScan = res.is_raw_medical_scan;
    } else if (provider === 'google_vision' && env.OCR_API_KEY) {
      const res = await runGoogleVisionOcr(ocrBuffer);
      text = res.text;
      confidence = res.confidence;
    } else if (provider === 'ocr_space' && env.OCR_API_KEY) {
      const res = await runOcrSpaceApi(ocrBuffer);
      text = res.text;
      confidence = res.confidence;
    } else if (provider !== 'none') {
      const res = await runTesseractOcr(ocrBuffer);
      text = res.text;
      confidence = res.confidence;
      uncertainWords = res.uncertainWords;
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    log.warn('ocr_fallback_triggered', {
      provider,
      reason: error instanceof Error ? error.message.slice(0, 140) : 'unknown',
    });
    if (options.geminiTranscriber && provider !== 'gemini' && provider !== 'none') {
      try {
        const res = await options.geminiTranscriber({
          mimeType: 'image/png',
          base64Data: preprocessedImageBase64,
        });
        text = res.text.trim();
        confidence = res.confidence;
        isRawScan = res.is_raw_medical_scan;
        effectiveProvider = 'gemini';
      } catch (fallbackErr) {
        if (fallbackErr instanceof AppError) throw fallbackErr;
        log.warn('ocr_gemini_fallback_failed', {
          reason: fallbackErr instanceof Error ? fallbackErr.message.slice(0, 140) : 'unknown',
        });
      }
    }
  }

  const alnumCount = (text.match(/[a-zA-Z0-9]/g) || []).length;
  let lowQualityWarning: string | undefined;

  if (isRawScan) {
    lowQualityWarning =
      'This looks like a raw medical scan picture (X-ray, CT, MRI, or ultrasound). MediLens explains written radiology reports only and cannot diagnose from scan pixels.';
  } else if (width > 0 && height > 0 && (width < 250 || height < 250)) {
    confidence = Math.min(confidence, 0.45);
    lowQualityWarning =
      'The uploaded image resolution is very low. Please upload a sharper, higher resolution photograph if text appears incomplete.';
  } else if (alnumCount < 15 || confidence < 0.55) {
    lowQualityWarning =
      'Extracted text clarity is low or partial. Please confirm extracted values carefully or capture a clearer, well lit photograph.';
  }

  return {
    text,
    confidence,
    provider: effectiveProvider,
    preprocessedImageBase64,
    preprocessedMimeType: 'image/png',
    lowQualityWarning,
    uncertainWords,
    isRawScan,
  };
}
