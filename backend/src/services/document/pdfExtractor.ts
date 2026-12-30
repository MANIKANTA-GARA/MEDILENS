import { PDFParse } from 'pdf-parse';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';

export interface PdfExtractionOutput {
  text: string;
  pageCount: number;
  isScannedPdf: boolean;
  confidence: number;
  renderedPages: Buffer[];
}

export async function extractTextFromPdfBuffer(
  buffer: Buffer,
  options: { maxPages?: number; renderScannedPages?: boolean } = {}
): Promise<PdfExtractionOutput> {
  const maxPages = options.maxPages ?? env.MAX_PDF_PAGES;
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
    throw new AppError(
      'We could not open this PDF file. Please verify it is not damaged and try again.',
      422,
      'DAMAGED_FILE'
    );
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}
