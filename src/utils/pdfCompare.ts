export type CompareViewMode = 'side_by_side' | 'pixel_diff' | 'text_diff';

export interface DiffLineEntry {
  type: 'same' | 'added' | 'removed';
  text: string;
  lineA?: number;
  lineB?: number;
}

export interface TextDiffSummary {
  entries: DiffLineEntry[];
  addedCount: number;
  removedCount: number;
  sameCount: number;
}

export interface PixelDiffResult {
  diffPixels: number;
  totalPixels: number;
  diffPercent: number;
}

export interface ComparedPageReportItem {
  pageNumber: number;
  hasPageA: boolean;
  hasPageB: boolean;
  diffPercent: number | null;
  addedLines: number;
  removedLines: number;
  sampleChanges: string[];
}

export interface RenderedComparePagePair {
  pageIndex: number;
  pageNumber: number;
  hasPageA: boolean;
  hasPageB: boolean;
  dataUrlA: string | null;
  dataUrlB: string | null;
  diffDataUrl: string | null;
  diffPercent: number;
  linesA: string[];
  linesB: string[];
  textDiff: TextDiffSummary;
}

/**
 * Computes a deterministic line-by-line LCS diff between Version A and Version B text lines.
 */
export function computeLineTextDiff(
  linesA: readonly string[],
  linesB: readonly string[]
): TextDiffSummary {
  const normA = linesA.map((l) => l.trimEnd());
  const normB = linesB.map((l) => l.trimEnd());
  const m = normA.length;
  const n = normB.length;

  // Guard huge single-page line counts gracefully
  if (m * n > 250_000) {
    const entries: DiffLineEntry[] = [];
    const setA = new Set(normA);
    const setB = new Set(normB);
    let addedCount = 0;
    let removedCount = 0;
    let sameCount = 0;
    normA.forEach((line, idx) => {
      if (setB.has(line)) {
        sameCount++;
        entries.push({ type: 'same', text: line, lineA: idx + 1 });
      } else {
        removedCount++;
        entries.push({ type: 'removed', text: line, lineA: idx + 1 });
      }
    });
    normB.forEach((line, idx) => {
      if (!setA.has(line)) {
        addedCount++;
        entries.push({ type: 'added', text: line, lineB: idx + 1 });
      }
    });
    return { entries, addedCount, removedCount, sameCount };
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (normA[i] === normB[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const entries: DiffLineEntry[] = [];
  let i = 0;
  let j = 0;
  let addedCount = 0;
  let removedCount = 0;
  let sameCount = 0;

  while (i < m && j < n) {
    if (normA[i] === normB[j]) {
      entries.push({ type: 'same', text: normA[i], lineA: i + 1, lineB: j + 1 });
      sameCount++;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      entries.push({ type: 'removed', text: normA[i], lineA: i + 1 });
      removedCount++;
      i++;
    } else {
      entries.push({ type: 'added', text: normB[j], lineB: j + 1 });
      addedCount++;
      j++;
    }
  }

  while (i < m) {
    entries.push({ type: 'removed', text: normA[i], lineA: i + 1 });
    removedCount++;
    i++;
  }
  while (j < n) {
    entries.push({ type: 'added', text: normB[j], lineB: j + 1 });
    addedCount++;
    j++;
  }

  return { entries, addedCount, removedCount, sameCount };
}

/**
 * Compares two RGBA buffers pixel-by-pixel. Matching pixels are washed out into soft grayscale
 * in `outData`, while differing pixels are highlighted in vibrant crimson/magenta (#E11D48).
 */
export function computePixelDiffStats(
  dataA: Uint8ClampedArray,
  dataB: Uint8ClampedArray,
  outData?: Uint8ClampedArray,
  channelThreshold = 24
): PixelDiffResult {
  const len = Math.min(dataA.length, dataB.length);
  const totalPixels = Math.floor(len / 4);
  if (totalPixels === 0) {
    return { diffPixels: 0, totalPixels: 0, diffPercent: 0 };
  }

  let diffPixels = 0;
  for (let offset = 0; offset + 3 < len; offset += 4) {
    const dr = Math.abs(dataA[offset] - dataB[offset]);
    const dg = Math.abs(dataA[offset + 1] - dataB[offset + 1]);
    const db = Math.abs(dataA[offset + 2] - dataB[offset + 2]);
    const isDiff =
      dr > channelThreshold || dg > channelThreshold || db > channelThreshold;

    if (isDiff) {
      diffPixels++;
      if (outData) {
        outData[offset] = 225; // #E11D48 crimson-magenta highlight
        outData[offset + 1] = 29;
        outData[offset + 2] = 72;
        outData[offset + 3] = 255;
      }
    } else if (outData) {
      // Attenuated grayscale context toward soft white
      const lum = Math.round(
        0.299 * dataA[offset] + 0.587 * dataA[offset + 1] + 0.114 * dataA[offset + 2]
      );
      const muted = Math.round(255 - (255 - lum) * 0.25);
      outData[offset] = muted;
      outData[offset + 1] = muted;
      outData[offset + 2] = muted;
      outData[offset + 3] = 255;
    }
  }

  const diffPercent = Number(((diffPixels / totalPixels) * 100).toFixed(1));
  return { diffPixels, totalPixels, diffPercent };
}

export function buildCompareReportText(params: {
  nameA: string;
  nameB: string;
  pagesA: number;
  pagesB: number;
  pageItems: readonly ComparedPageReportItem[];
}): string {
  const { nameA, nameB, pagesA, pagesB, pageItems } = params;
  const header = [
    'REPORT CONFRONTO DOCUMENTI PDF — PDF Editor Veloce',
    '====================================================',
    `Documento A: ${nameA} (${pagesA} ${pagesA === 1 ? 'pagina' : 'pagine'})`,
    `Documento B: ${nameB} (${pagesB} ${pagesB === 1 ? 'pagina' : 'pagine'})`,
    `Differenza pagine: ${pagesA === pagesB ? 'Nessuna (stesso numero di pagine)' : `${Math.abs(pagesA - pagesB)} pagina/e di differenza`}`,
    '',
  ];

  const body = pageItems.map((item) => {
    if (!item.hasPageA || !item.hasPageB) {
      const missingMsg = !item.hasPageA
        ? 'Presente solo nel Documento B'
        : 'Presente solo nel Documento A';
      return `Pagina ${item.pageNumber}: ${missingMsg}`;
    }
    const diffStr =
      item.diffPercent !== null
        ? `${item.diffPercent.toFixed(1).replace('.', ',')}% area modificata`
        : 'Analisi visiva non eseguita';
    const textStr = `+${item.addedLines} righe aggiunte / -${item.removedLines} righe rimosse`;
    const samples =
      item.sampleChanges.length > 0
        ? `\n  Dettagli:\n  ${item.sampleChanges.slice(0, 6).join('\n  ')}`
        : '';
    return `Pagina ${item.pageNumber}: ${diffStr} | ${textStr}${samples}`;
  });

  return [...header, ...body].join('\n');
}

function extractLinesFromTextContentItems(
  items: readonly unknown[]
): string[] {
  const lines: string[] = [];
  let currentLine = '';
  let lastY: number | null = null;

  for (const raw of items) {
    if (!raw || typeof raw !== 'object' || !('str' in raw)) continue;
    const item = raw as { str: string; transform?: number[] };
    const text = item.str;
    const y = Array.isArray(item.transform) ? item.transform[5] : null;
    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
      if (currentLine.trim()) lines.push(currentLine.trimEnd());
      currentLine = text;
    } else {
      if (currentLine && text && !currentLine.endsWith(' ') && !text.startsWith(' ')) {
        currentLine += ' ';
      }
      currentLine += text;
    }
    if (y !== null) lastY = y;
  }
  if (currentLine.trim()) lines.push(currentLine.trimEnd());
  return lines;
}

export async function getPdfPageCountQuick(bytes: Uint8Array): Promise<number> {
  const pdfjsLib = await import('pdfjs-dist');
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
  }
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
  const doc = await loadingTask.promise;
  try {
    return doc.numPages;
  } finally {
    await loadingTask.destroy();
  }
}

export async function renderComparePagePair(params: {
  bytesA: Uint8Array;
  bytesB: Uint8Array;
  pageIndex: number;
  scale?: number;
}): Promise<RenderedComparePagePair> {
  const { bytesA, bytesB, pageIndex, scale = 1.15 } = params;
  const pdfjsLib = await import('pdfjs-dist');
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
  }

  const taskA = pdfjsLib.getDocument({ data: new Uint8Array(bytesA) });
  const taskB = pdfjsLib.getDocument({ data: new Uint8Array(bytesB) });
  const [docA, docB] = await Promise.all([taskA.promise, taskB.promise]);

  try {
    const pageNum = pageIndex + 1;
    const hasPageA = pageNum >= 1 && pageNum <= docA.numPages;
    const hasPageB = pageNum >= 1 && pageNum <= docB.numPages;

    const renderSingle = async (
      doc: typeof docA,
      exists: boolean
    ): Promise<{
      canvas: HTMLCanvasElement | null;
      dataUrl: string | null;
      lines: string[];
    }> => {
      if (!exists) return { canvas: null, dataUrl: null, lines: [] };
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      }
      const content = await page.getTextContent();
      const lines = extractLinesFromTextContentItems(content.items);
      return {
        canvas,
        dataUrl: canvas.toDataURL('image/png'),
        lines,
      };
    };

    const [resA, resB] = await Promise.all([
      renderSingle(docA, hasPageA),
      renderSingle(docB, hasPageB),
    ]);

    let diffDataUrl: string | null = null;
    let diffPercent = 100;

    if (resA.canvas && resB.canvas) {
      const w = Math.max(resA.canvas.width, resB.canvas.width);
      const h = Math.max(resA.canvas.height, resB.canvas.height);

      const normCanvas = (src: HTMLCanvasElement): Uint8ClampedArray => {
        const tmp = document.createElement('canvas');
        tmp.width = w;
        tmp.height = h;
        const tctx = tmp.getContext('2d', { willReadFrequently: true })!;
        tctx.fillStyle = '#FFFFFF';
        tctx.fillRect(0, 0, w, h);
        tctx.drawImage(src, 0, 0);
        const data = tctx.getImageData(0, 0, w, h).data;
        tmp.width = 0;
        tmp.height = 0;
        return data;
      };

      const pixelsA = normCanvas(resA.canvas);
      const pixelsB = normCanvas(resB.canvas);
      const diffCanvas = document.createElement('canvas');
      diffCanvas.width = w;
      diffCanvas.height = h;
      const dctx = diffCanvas.getContext('2d')!;
      const imgData = dctx.createImageData(w, h);
      const stats = computePixelDiffStats(pixelsA, pixelsB, imgData.data);
      diffPercent = stats.diffPercent;
      dctx.putImageData(imgData, 0, 0);
      diffDataUrl = diffCanvas.toDataURL('image/png');
      diffCanvas.width = 0;
      diffCanvas.height = 0;
    } else if (resA.canvas || resB.canvas) {
      diffPercent = 100;
    } else {
      diffPercent = 0;
    }

    if (resA.canvas) {
      resA.canvas.width = 0;
      resA.canvas.height = 0;
    }
    if (resB.canvas) {
      resB.canvas.width = 0;
      resB.canvas.height = 0;
    }

    const textDiff = computeLineTextDiff(resA.lines, resB.lines);

    return {
      pageIndex,
      pageNumber: pageNum,
      hasPageA,
      hasPageB,
      dataUrlA: resA.dataUrl,
      dataUrlB: resB.dataUrl,
      diffDataUrl,
      diffPercent,
      linesA: resA.lines,
      linesB: resB.lines,
      textDiff,
    };
  } finally {
    await Promise.allSettled([taskA.destroy(), taskB.destroy()]);
  }
}

export async function generateFullCompareReport(params: {
  bytesA: Uint8Array;
  bytesB: Uint8Array;
  nameA: string;
  nameB: string;
}): Promise<string> {
  const { bytesA, bytesB, nameA, nameB } = params;
  const [countA, countB] = await Promise.all([
    getPdfPageCountQuick(bytesA),
    getPdfPageCountQuick(bytesB),
  ]);
  const total = Math.max(countA, countB);
  const pageItems: ComparedPageReportItem[] = [];

  for (let i = 0; i < total; i++) {
    const pair = await renderComparePagePair({
      bytesA,
      bytesB,
      pageIndex: i,
      scale: 0.75,
    });
    const sampleChanges = pair.textDiff.entries
      .filter((e) => e.type !== 'same' && e.text.trim())
      .slice(0, 6)
      .map((e) => `${e.type === 'added' ? '+ ' : '- '}${e.text.trim()}`);
    pageItems.push({
      pageNumber: i + 1,
      hasPageA: pair.hasPageA,
      hasPageB: pair.hasPageB,
      diffPercent: pair.hasPageA && pair.hasPageB ? pair.diffPercent : null,
      addedLines: pair.textDiff.addedCount,
      removedLines: pair.textDiff.removedCount,
      sampleChanges,
    });
  }

  return buildCompareReportText({
    nameA,
    nameB,
    pagesA: countA,
    pagesB: countB,
    pageItems,
  });
}
