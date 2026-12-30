import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import {
  buildZipEntryName,
  computeCompressionSavingPercent,
  estimateCompressedBytes,
  formatBytesIt,
  formatPageNumberTemplate,
  parsePageRange,
  sanitizeWinAnsiText,
  stripFileExtension,
} from './brightPdfHelpers.ts';
import {
  addPageNumbersToPdf,
  applyImageWatermarkToPdf,
  applyTextWatermarkToPdf,
  compressPdfLight,
  extractPdfPages,
  imagesToPdf,
  splitPdfToZip,
} from './brightPdfOps.ts';

async function createSamplePdf(pageCount: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    const page = doc.addPage([400, 600]);
    page.drawText(`Pagina demo ${i + 1}`, { x: 40, y: 540, size: 16 });
  }
  return doc.save();
}

// 1x1 transparent PNG
const TINY_PNG = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
  0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 248, 207, 192, 240, 31, 0, 5,
  0, 1, 255, 137, 153, 61, 29, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
]);

test('formatBytesIt formats bytes, KB, and MB cleanly in Italian', () => {
  assert.equal(formatBytesIt(0), '0 B');
  assert.equal(formatBytesIt(512), '512 B');
  assert.equal(formatBytesIt(2048), '2,0 KB');
  assert.equal(formatBytesIt(245 * 1024), '245 KB');
  assert.equal(formatBytesIt(1.5 * 1024 * 1024), '1,50 MB');
});

test('compression estimates and saving percentages behave monotonically', () => {
  const original = 2_000_000;
  const light = estimateCompressedBytes(original, 'light');
  const balanced = estimateCompressedBytes(original, 'balanced');
  const max = estimateCompressedBytes(original, 'max');
  assert.ok(light > balanced && balanced > max && max > 0);
  assert.equal(computeCompressionSavingPercent(1000, 500), 50);
  assert.equal(computeCompressionSavingPercent(0, 100), 0);
});

test('parsePageRange handles single pages, intervals, reversed ranges, dedupe, and errors', () => {
  assert.deepEqual(parsePageRange('1-3, 5', 6), { indices: [0, 1, 2, 4] });
  assert.deepEqual(parsePageRange('4-2, 2', 5), { indices: [3, 2, 1] });
  assert.ok(parsePageRange('', 5).error);
  assert.ok(parsePageRange('1-8', 5).error);
  assert.ok(parsePageRange('0', 5).error);
  assert.ok(parsePageRange('abc', 5).error);
});

test('page number template, WinAnsi sanitization, and zip entry names are safe', () => {
  assert.equal(formatPageNumberTemplate('Pagina {n} di {total}', 2, 10), 'Pagina 2 di 10');
  assert.equal(formatPageNumberTemplate('', 1, 4), 'Pagina 1 di 4');
  assert.equal(sanitizeWinAnsiText('“Bozza” — prova…'), '"Bozza" - prova...');
  assert.equal(stripFileExtension('report.finale.pdf'), 'report.finale');
  assert.equal(buildZipEntryName('fattura:2026.pdf', 'pagina_01', 'pdf'), 'fattura_2026_pagina_01.pdf');
});

test('applyTextWatermarkToPdf and applyImageWatermarkToPdf produce valid PDFs', async () => {
  const sample = await createSamplePdf(2);
  const withText = await applyTextWatermarkToPdf(sample, {
    text: 'RISERVATO',
    color: '#DC2626',
    fontSize: 42,
    opacity: 0.3,
    angle: -45,
    position: 'grid',
  });
  const textDoc = await PDFDocument.load(withText);
  assert.equal(textDoc.getPageCount(), 2);

  const withImg = await applyImageWatermarkToPdf(sample, {
    imageBytes: TINY_PNG,
    mimeType: 'image/png',
    opacity: 0.5,
    scale: 0.3,
    position: 'center',
  });
  const imgDoc = await PDFDocument.load(withImg);
  assert.equal(imgDoc.getPageCount(), 2);
});

test('compressPdfLight, extractPdfPages, splitPdfToZip, addPageNumbersToPdf, and imagesToPdf work end-to-end', async () => {
  const sample = await createSamplePdf(4);

  const light = await compressPdfLight(sample);
  assert.equal((await PDFDocument.load(light)).getPageCount(), 4);

  const extracted = await extractPdfPages(sample, [0, 2, 3]);
  assert.equal((await PDFDocument.load(extracted)).getPageCount(), 3);

  const { zipBytes, pageCount } = await splitPdfToZip(sample, 'contratto.pdf');
  assert.equal(pageCount, 4);
  const loadedZip = await JSZip.loadAsync(zipBytes);
  assert.equal(Object.keys(loadedZip.files).length, 4);

  const numbered = await addPageNumbersToPdf(sample, {
    template: 'Pagina {n} di {total}',
    vertical: 'bottom',
    horizontal: 'center',
    fontSize: 10,
    color: '#334155',
  });
  assert.equal((await PDFDocument.load(numbered)).getPageCount(), 4);

  const fromImg = await imagesToPdf([
    { bytes: TINY_PNG, mimeType: 'image/png', name: 'a.png' },
    { bytes: TINY_PNG, mimeType: 'image/png', name: 'b.png' },
  ]);
  assert.equal((await PDFDocument.load(fromImg)).getPageCount(), 2);
});
