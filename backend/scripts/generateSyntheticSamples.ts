import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';

const OUTPUT_DIR = path.resolve(process.cwd(), '..', 'sample-documents');

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function createPdf(filePath: string, title: string, lines: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    doc.fontSize(10).fillColor('#64748B').text('SYNTHETIC TEST DOCUMENT - NOT REAL PATIENT DATA');
    doc.moveDown(0.5);
    doc.fontSize(18).fillColor('#0F172A').text(title);
    doc.moveDown(0.8);
    doc.fontSize(11).fillColor('#1E293B');

    for (const line of lines) {
      doc.text(line);
      doc.moveDown(0.35);
    }

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}

async function createPngFromSvg(filePath: string, svgMarkup: string, blurSigma?: number) {
  let pipeline = sharp(Buffer.from(svgMarkup));
  if (blurSigma) {
    pipeline = pipeline.blur(blurSigma).resize(240, 140);
  }
  await pipeline.png().toFile(filePath);
}

async function main() {
  ensureDir(OUTPUT_DIR);

  // 1. Sample blood report PDF
  await createPdf(
    path.join(OUTPUT_DIR, 'sample-blood-report.pdf'),
    'MediLens Synthetic Complete Blood Count Report',
    [
      'Laboratory: Horizon Diagnostic Center (Synthetic Demo)',
      'Patient: Demo Patient   Age: 42 Years   Sex: Female',
      '---------------------------------------------------------------',
      'Test Name             Measured Value    Unit       Reference Range',
      'Hemoglobin            10.5              g/dL       12.0 - 16.0 g/dL',
      'WBC Count             7200              /uL        4000 - 11000 /uL',
      'Platelet Count        245000            /uL        150000 - 450000 /uL',
      'Fasting Blood Glucose 138               mg/dL      70 - 99 mg/dL',
      '---------------------------------------------------------------',
      'Note: Synthetic laboratory values generated strictly for software testing.',
    ]
  );

  // 2. Sample laboratory report photograph (PNG)
  await createPngFromSvg(
    path.join(OUTPUT_DIR, 'sample-lab-report.png'),
    `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="720">
      <rect width="1100" height="720" fill="#ffffff"/>
      <text x="50" y="60" font-family="sans-serif" font-size="22" font-weight="bold" fill="#0f172a">SYNTHETIC LIPID PROFILE REPORT</text>
      <text x="50" y="100" font-family="sans-serif" font-size="18" fill="#475569">Test Document Only - Do Not Use For Medical Decisions</text>
      <line x1="50" y1="125" x2="1050" y2="125" stroke="#cbd5e1" stroke-width="2"/>
      <text x="50" y="180" font-family="monospace" font-size="24" fill="#0f172a">Total Cholesterol: 224 mg/dL (Ref: 120 - 200 mg/dL)</text>
      <text x="50" y="245" font-family="monospace" font-size="24" fill="#0f172a">LDL Cholesterol:   152 mg/dL (Ref: 0 - 100 mg/dL)</text>
      <text x="50" y="310" font-family="monospace" font-size="24" fill="#0f172a">HDL Cholesterol:   52 mg/dL  (Ref: 40 - 60 mg/dL)</text>
      <text x="50" y="375" font-family="monospace" font-size="24" fill="#0f172a">Triglycerides:     140 mg/dL (Ref: 30 - 150 mg/dL)</text>
    </svg>`
  );

  // 3. Written X-ray report (PNG)
  await createPngFromSvg(
    path.join(OUTPUT_DIR, 'sample-xray-report.png'),
    `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="720">
      <rect width="1100" height="720" fill="#ffffff"/>
      <text x="50" y="65" font-family="sans-serif" font-size="24" font-weight="bold" fill="#0f172a">SYNTHETIC RADIOLOGY REPORT - CHEST X-RAY PA VIEW</text>
      <text x="50" y="120" font-family="sans-serif" font-size="20" font-weight="bold" fill="#0f172a">FINDINGS:</text>
      <text x="50" y="160" font-family="sans-serif" font-size="20" fill="#1e293b">Lungs are clear with no focal consolidation or pleural effusion.</text>
      <text x="50" y="198" font-family="sans-serif" font-size="20" fill="#1e293b">Cardiomediastinal silhouette is within normal size limits.</text>
      <text x="50" y="236" font-family="sans-serif" font-size="20" fill="#1e293b">Mild degenerative changes are noted in the thoracic spine.</text>
      <text x="50" y="310" font-family="sans-serif" font-size="20" font-weight="bold" fill="#0f172a">IMPRESSION:</text>
      <text x="50" y="350" font-family="sans-serif" font-size="20" fill="#1e293b">1. No acute cardiopulmonary abnormality identified.</text>
      <text x="50" y="388" font-family="sans-serif" font-size="20" fill="#1e293b">2. Mild thoracic spine degenerative changes.</text>
      <text x="50" y="450" font-family="sans-serif" font-size="18" fill="#475569">SYNTHETIC TEST REPORT FOR MEDILENS VERIFICATION</text>
    </svg>`
  );

  // 4. Sample medicine strip photograph (PNG)
  await createPngFromSvg(
    path.join(OUTPUT_DIR, 'sample-medicine-strip.png'),
    `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="560">
      <rect width="1000" height="560" fill="#f8fafc"/>
      <rect x="40" y="40" width="920" height="480" rx="24" fill="#ffffff" stroke="#0f766e" stroke-width="6"/>
      <text x="80" y="120" font-family="sans-serif" font-size="34" font-weight="bold" fill="#0f172a">SYNTHETIC-MOL 500 Tablets</text>
      <text x="80" y="175" font-family="sans-serif" font-size="24" fill="#1e293b">Active Ingredient: Paracetamol IP 500 mg</text>
      <text x="80" y="230" font-family="sans-serif" font-size="22" fill="#334155">Dosage Form: Uncoated Tablet   Strength: 500 mg</text>
      <text x="80" y="285" font-family="sans-serif" font-size="22" fill="#334155">Manufacturer: Synthetic Pharma Labs Ltd.</text>
      <text x="80" y="340" font-family="monospace" font-size="22" fill="#0f172a">EXP: 2028-10-31   BATCH: SYN2026</text>
      <text x="80" y="420" font-family="sans-serif" font-size="18" fill="#64748b">Keep out of reach of children. Store below 25 C.</text>
    </svg>`
  );

  // 5. Poor-quality / unreadable blurred image
  await createPngFromSvg(
    path.join(OUTPUT_DIR, 'sample-poor-quality.png'),
    `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="500">
      <rect width="900" height="500" fill="#94a3b8"/>
      <text x="60" y="240" font-family="sans-serif" font-size="14" fill="#64748b">...blurry text 12.. mg...</text>
    </svg>`,
    4.5
  );

  // 6. Unsupported document (plain text + disguised file)
  fs.writeFileSync(
    path.join(OUTPUT_DIR, 'sample-unsupported.txt'),
    'This is an unsupported plain text receipt, not a medical PDF or image.\n',
    'utf8'
  );

  // 7. Missing reference ranges PDF
  await createPdf(
    path.join(OUTPUT_DIR, 'sample-missing-ranges.pdf'),
    'Synthetic Laboratory Summary (Reference Ranges Omitted)',
    [
      'SYNTHETIC SAMPLE FOR MISSING REFERENCE RANGE TESTING',
      'Test Name             Measured Value    Unit',
      'Vitamin D (25-OH)     18.4              ng/mL',
      'TSH                   3.2               mIU/L',
      'Serum Ferritin        42                ng/mL',
      'Note: Laboratory reference intervals were omitted from this printout.',
    ]
  );

  console.log('Generated all 7 synthetic sample documents in:', OUTPUT_DIR);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
