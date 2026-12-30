import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import { log } from '../../utils/logger.js';

function ensurePdfRuntimeGlobals(): void {
  const g = globalThis as Record<string, unknown>;

  if (typeof g.DOMMatrix === 'undefined') {
    g.DOMMatrix = class DOMMatrixPolyfill {
      a = 1;
      b = 0;
      c = 0;
      d = 1;
      e = 0;
      f = 0;
      m11 = 1;
      m12 = 0;
      m13 = 0;
      m14 = 0;
      m21 = 0;
      m22 = 1;
      m23 = 0;
      m24 = 0;
      m31 = 0;
      m32 = 0;
      m33 = 1;
      m34 = 0;
      m41 = 0;
      m42 = 0;
      m43 = 0;
      m44 = 1;
      is2D = true;
      isIdentity = true;

      constructor(init?: number[] | Float32Array | Float64Array) {
        if (init && init.length >= 6) {
          this.a = this.m11 = init[0] ?? 1;
          this.b = this.m12 = init[1] ?? 0;
          this.c = this.m21 = init[2] ?? 0;
          this.d = this.m22 = init[3] ?? 1;
          this.e = this.m41 = init[4] ?? 0;
          this.f = this.m42 = init[5] ?? 0;
        }
      }

      multiplySelf() {
        return this;
      }
      preMultiplySelf() {
        return this;
      }
      translateSelf(tx = 0, ty = 0) {
        this.e += tx;
        this.f += ty;
        this.m41 = this.e;
        this.m42 = this.f;
        return this;
      }
      scaleSelf(sx = 1, sy = sx) {
        this.a *= sx;
        this.d *= sy;
        this.m11 = this.a;
        this.m22 = this.d;
        return this;
      }
      invertSelf() {
        return this;
      }
      transformPoint(point?: { x?: number; y?: number }) {
        const x = point?.x ?? 0;
        const y = point?.y ?? 0;
        return {
          x: this.a * x + this.c * y + this.e,
          y: this.b * x + this.d * y + this.f,
          z: 0,
          w: 1,
        };
      }
    };
  }

  if (typeof g.ImageData === 'undefined') {
    g.ImageData = class ImageDataPolyfill {
      data: Uint8ClampedArray;
      width: number;
      height: number;
      constructor(widthOrData: number | Uint8ClampedArray, width: number, height?: number) {
        if (typeof widthOrData === 'number') {
          this.width = widthOrData;
          this.height = width;
          this.data = new Uint8ClampedArray(widthOrData * width * 4);
        } else {
          this.data = widthOrData;
          this.width = width;
          this.height = height ?? Math.floor(widthOrData.length / (width * 4));
        }
      }
    };
  }

  if (typeof g.Path2D === 'undefined') {
    g.Path2D = class Path2DPolyfill {
      addPath() {}
      closePath() {}
      moveTo() {}
      lineTo() {}
      bezierCurveTo() {}
      quadraticCurveTo() {}
      rect() {}
      arc() {}
    };
  }
}

export interface PdfExtractionOutput {
  text: string;
  pageCount: number;
  isScannedPdf: boolean;
  confidence: number;
  renderedPages: Buffer[];
}

let pdfWorkerInitialized = false;

export async function extractTextFromPdfBuffer(
  buffer: Buffer,
  options: { maxPages?: number; renderScannedPages?: boolean } = {}
): Promise<PdfExtractionOutput> {
  const maxPages = options.maxPages ?? env.MAX_PDF_PAGES;
  ensurePdfRuntimeGlobals();
  const { PDFParse } = await import('pdf-parse');
  if (!pdfWorkerInitialized) {
    const workerModule = await import('pdf-parse/worker');
    PDFParse.setWorker(workerModule.getData());
    pdfWorkerInitialized = true;
  }
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    const pageCount = Math.max(1, result.total || 1);
    if (pageCount > maxPages) {
      throw new AppError(
        `This PDF has ${pageCount} pages. Please upload ${maxPages} pages or fewer.`,
        413,
        'TOO_MANY_PAGES'
      );
    }

    const cleanedText = (result.text || '').replace(/\r\n/g, '\n').replace(/\u0000/g, '').trim();
    const alnumCount = (cleanedText.match(/[a-zA-Z0-9]/g) || []).length;
    const isScannedPdf = alnumCount < 35;

    let renderedPages: Buffer[] = [];
    if (isScannedPdf && options.renderScannedPages !== false) {
      try {
        const shots = await parser.getScreenshot({
          desiredWidth: 1800,
          imageBuffer: true,
          imageDataUrl: false,
        });
        renderedPages = shots.pages.map((p) => Buffer.from(p.data));
      } catch {
        renderedPages = [];
      }
    }

    let confidence = 0.25;
    if (alnumCount >= 200) {
      confidence = 0.94;
    } else if (alnumCount >= 80) {
      confidence = 0.85;
    } else if (alnumCount >= 35) {
      confidence = 0.7;
    }

    return {
      text: cleanedText,
      pageCount,
      isScannedPdf,
      confidence,
      renderedPages,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof Error && /password/i.test(`${error.name} ${error.message}`)) {
      throw new AppError(
        'This PDF is password-protected. Please upload a copy without a password.',
        422,
        'PASSWORD_PROTECTED'
      );
    }
    log.warn('pdf_extract_failed', {
      reason: error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 140) : 'unknown',
    });
    throw new AppError(
      'We could not open this PDF file. Please verify it is not damaged and try again.',
      422,
      'DAMAGED_FILE'
    );
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}
