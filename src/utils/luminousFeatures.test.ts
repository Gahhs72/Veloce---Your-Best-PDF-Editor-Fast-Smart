import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import {
  BLANK_SENSITIVITY_OPTIONS,
  classifyBlankPage,
  computeCanvasBlankMetrics,
  countMeaningfulTextChars,
  removeBlankPagesFromPdf,
} from './blankPageDetector.ts';
import {
  buildCompareReportText,
  computeLineTextDiff,
  computePixelDiffStats,
} from './pdfCompare.ts';
import {
  AUTOMATION_ACTION_CATALOG,
  BUILT_IN_AUTOMATION_PRESETS,
  createDefaultAutomationStep,
  moveAutomationStep,
  runAutomationPipeline,
  runBatchAutomationPipeline,
} from './automationRunner.ts';
import {
  computePdfTextRectFromOcrBox,
  embedSearchableOcrTextLayer,
  formatOcrPlainText,
  resolveOcrPageIndices,
} from './ocrEngine.ts';

async function buildSamplePdf(pageCount = 3): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    const page = doc.addPage([595, 842]);
    if (i === 0) {
      page.drawText('Documento di test Luminous', { x: 40, y: 780, size: 16 });
    }
  }
  return doc.save();
}

test('blankPageDetector classifies text & white coverage accurately across 3 sensitivities and guards last page', async () => {
  assert.equal(BLANK_SENSITIVITY_OPTIONS.length, 3);
  assert.equal(countMeaningfulTextChars('   '), 0);
  assert.equal(countMeaningfulTextChars('Pagina 2 di 5', true), 0);
  assert.equal(countMeaningfulTextChars('Pagina 2 di 5', false) > 0, true);
  assert.equal(countMeaningfulTextChars('Contratto firmato', true), 16);

  // Pure white 2x2 RGBA buffer
  const whiteBuf = new Uint8ClampedArray([
    255, 255, 255, 255,
    255, 255, 255, 255,
    255, 255, 255, 255,
    255, 255, 255, 255,
  ]);
  const whiteMetrics = computeCanvasBlankMetrics(whiteBuf);
  assert.equal(whiteMetrics.whitePercent, 100);
  assert.equal(classifyBlankPage(0, whiteMetrics.whitePercent, 'strict').isBlank, true);

  // 1 dark pixel out of 4 => 75% white -> never blank
  const markedBuf = new Uint8ClampedArray([
    255, 255, 255, 255,
    0, 0, 0, 255,
    255, 255, 255, 255,
    255, 255, 255, 255,
  ]);
  const markedMetrics = computeCanvasBlankMetrics(markedBuf);
  assert.equal(markedMetrics.whitePercent, 75);
  assert.equal(classifyBlankPage(0, markedMetrics.whitePercent, 'aggressive').isBlank, false);

  // Strict vs balanced vs aggressive tolerance on faint noise (99.4% white, 2 chars)
  assert.equal(classifyBlankPage(2, 99.4, 'strict').isBlank, false);
  assert.equal(classifyBlankPage(2, 99.4, 'balanced').isBlank, true);
  assert.equal(classifyBlankPage(12, 98.0, 'balanced').isBlank, false);
  assert.equal(classifyBlankPage(12, 98.0, 'aggressive').isBlank, true);

  const pdf3 = await buildSamplePdf(3);
  const removed = await removeBlankPagesFromPdf(pdf3, [1, 2]);
  assert.equal(removed.removedCount, 2);
  assert.equal(removed.keptCount, 1);
  const checkDoc = await PDFDocument.load(removed.outputBytes);
  assert.equal(checkDoc.getPageCount(), 1);

  await assert.rejects(
    () => removeBlankPagesFromPdf(pdf3, [0, 1, 2]),
    /almeno 1 pagina/i
  );
});

test('pdfCompare computes LCS line diffs, pixel diff percentages, and Italian report export', () => {
  const diff = computeLineTextDiff(
    ['Articolo 1', 'Importo: 100 EUR', 'Firma cliente'],
    ['Articolo 1', 'Importo: 150 EUR', 'Note aggiuntive', 'Firma cliente']
  );
  assert.equal(diff.sameCount, 2);
  assert.equal(diff.removedCount, 1);
  assert.equal(diff.addedCount, 2);

  const bufA = new Uint8ClampedArray([
    255, 255, 255, 255,
    255, 255, 255, 255,
  ]);
  const bufB = new Uint8ClampedArray([
    255, 255, 255, 255,
    10, 10, 10, 255,
  ]);
  const out = new Uint8ClampedArray(8);
  const stats = computePixelDiffStats(bufA, bufB, out);
  assert.equal(stats.totalPixels, 2);
  assert.equal(stats.diffPixels, 1);
  assert.equal(stats.diffPercent, 50);
  // Highlighted pixel uses #E11D48
  assert.equal(out[4], 225);
  assert.equal(out[5], 29);
  assert.equal(out[6], 72);

  const report = buildCompareReportText({
    nameA: 'v1.pdf',
    nameB: 'v2.pdf',
    pagesA: 2,
    pagesB: 1,
    pageItems: [
      {
        pageNumber: 1,
        hasPageA: true,
        hasPageB: true,
        diffPercent: 12.4,
        addedLines: 2,
        removedLines: 1,
        sampleChanges: ['+ Importo: 150 EUR', '- Importo: 100 EUR'],
      },
      {
        pageNumber: 2,
        hasPageA: true,
        hasPageB: false,
        diffPercent: null,
        addedLines: 0,
        removedLines: 0,
        sampleChanges: [],
      },
    ],
  });
  assert.match(report, /v1\.pdf/);
  assert.match(report, /12,4% area modificata/);
  assert.match(report, /Presente solo nel Documento A/);
});

test('automationRunner chains actions sequentially, reorders steps, and outputs valid batch ZIPs', async () => {
  assert.equal(AUTOMATION_ACTION_CATALOG.length, 5);
  assert.equal(BUILT_IN_AUTOMATION_PRESETS.length, 2);

  const s1 = createDefaultAutomationStep('remove_blank_pages');
  const s2 = createDefaultAutomationStep('watermark');
  const s3 = createDefaultAutomationStep('page_numbers');
  const reordered = moveAutomationStep([s1, s2, s3], 1, -1);
  assert.deepEqual(
    reordered.map((s) => s.type),
    ['watermark', 'remove_blank_pages', 'page_numbers']
  );

  const pdf = await buildSamplePdf(3);
  const res = await runAutomationPipeline(
    pdf,
    [
      createDefaultAutomationStep('remove_blank_pages'),
      createDefaultAutomationStep('watermark'),
      createDefaultAutomationStep('stamp'),
      createDefaultAutomationStep('page_numbers'),
      createDefaultAutomationStep('compress'),
    ],
    {
      detectBlankIndices: async () => [2],
    }
  );
  assert.equal(res.blankPagesRemoved, 1);
  assert.equal(res.appliedLogs.length, 5);
  const outDoc = await PDFDocument.load(res.outputBytes);
  assert.equal(outDoc.getPageCount(), 2);

  const batchZip = await runBatchAutomationPipeline({
    files: [
      { name: 'doc1.pdf', bytes: pdf },
      { name: 'doc2.pdf', bytes: pdf },
    ],
    steps: [createDefaultAutomationStep('watermark'), createDefaultAutomationStep('page_numbers')],
  });
  assert.equal(batchZip.processedCount, 2);
  const loadedZip = await JSZip.loadAsync(batchZip.zipBytes);
  const entries = Object.keys(loadedZip.files);
  assert.equal(entries.length, 2);
});

test('ocrEngine resolves page ranges with >25 warning, formats text, and embeds invisible searchable layer', async () => {
  const large = resolveOcrPageIndices('all', 0, '', 30);
  assert.equal(large.indices.length, 30);
  assert.equal(large.exceedsLargeWarning, true);

  const curOnly = resolveOcrPageIndices('current', 4, '', 30);
  assert.deepEqual(curOnly.indices, [4]);
  assert.equal(curOnly.exceedsLargeWarning, true);

  const customOk = resolveOcrPageIndices('custom', 0, '1-2, 4', 10);
  assert.deepEqual(customOk.indices, [0, 1, 3]);
  assert.equal(customOk.exceedsLargeWarning, false);

  const invalid = resolveOcrPageIndices('custom', 0, '99', 5);
  assert.ok(invalid.error);

  const formatted = formatOcrPlainText([
    {
      pageIndex: 0,
      pageNumber: 1,
      text: 'Fattura n. 42',
      confidence: 92,
      imageWidth: 1000,
      imageHeight: 1400,
      lines: [{ text: 'Fattura n. 42', bbox: { x0: 100, y0: 120, x1: 420, y1: 160 } }],
    },
  ]);
  assert.match(formatted, /=== Pagina 1 ===/);
  assert.match(formatted, /Fattura n\. 42/);

  const rect = computePdfTextRectFromOcrBox(
    { x0: 100, y0: 140, x1: 500, y1: 200 },
    1000,
    1400,
    595,
    842
  );
  assert.ok(rect.x > 50 && rect.y > 600 && rect.fontSize >= 5);

  const basePdf = await buildSamplePdf(1);
  const searchableBytes = await embedSearchableOcrTextLayer(basePdf, [
    {
      pageIndex: 0,
      pageNumber: 1,
      text: 'Testo ricercabile OCR',
      confidence: 95,
      imageWidth: 1000,
      imageHeight: 1400,
      lines: [{ text: 'Testo ricercabile OCR', bbox: { x0: 100, y0: 200, x1: 500, y1: 240 } }],
    },
  ]);
  const loaded = await PDFDocument.load(searchableBytes);
  assert.equal(loaded.getPageCount(), 1);
  assert.ok(searchableBytes.byteLength > 0);
});
