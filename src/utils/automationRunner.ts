import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import {
  buildZipEntryName,
  type CompressionProfile,
  type WatermarkAngle,
} from './brightPdfHelpers';
import {
  addPageNumbersToPdf,
  applyImageWatermarkToPdf,
  applyTextWatermarkToPdf,
  compressPdfLight,
} from './brightPdfOps';
import { removeBlankPagesFromPdf } from './blankPageDetector';
import type {
  SavedAutomationActionKind,
  SavedAutomationStep,
  SavedAutomationWorkflow,
} from '../lib/ultraLightFeatures';

export type AutomationStep = SavedAutomationStep;
export type AutomationActionKind = SavedAutomationActionKind;
export type AutomationWorkflow = SavedAutomationWorkflow;

export interface AutomationActionMeta {
  type: AutomationActionKind;
  label: string;
  shortDesc: string;
}

export const AUTOMATION_ACTION_CATALOG: readonly AutomationActionMeta[] = [
  {
    type: 'remove_blank_pages',
    label: 'Rimuovi pagine vuote',
    shortDesc: 'Elimina le pagine vuote con sensibilità Bilanciata',
  },
  {
    type: 'watermark',
    label: 'Applica filigrana',
    shortDesc: 'Testo personalizzato su tutte le pagine',
  },
  {
    type: 'stamp',
    label: 'Applica timbro rapido',
    shortDesc: 'Timbro visibile in alto a destra (o centro)',
  },
  {
    type: 'page_numbers',
    label: 'Inserisci numerazione pagine',
    shortDesc: 'Es. Pagina {n} di {total} a piè di pagina',
  },
  {
    type: 'compress',
    label: 'Comprimi PDF',
    shortDesc: 'Ottimizza peso (Leggera, Bilanciata o Massima)',
  },
];

export const BUILT_IN_AUTOMATION_PRESETS: readonly AutomationWorkflow[] = [
  {
    id: 'preset-clean-archive',
    name: 'Archiviazione pulita',
    createdAtMs: 0,
    steps: [
      {
        id: 'stp-clean-1',
        type: 'remove_blank_pages',
        enabled: true,
      },
      {
        id: 'stp-clean-2',
        type: 'page_numbers',
        enabled: true,
        pageNumberTemplate: 'Pagina {n} di {total}',
      },
      {
        id: 'stp-clean-3',
        type: 'compress',
        enabled: true,
        compressionProfile: 'balanced',
      },
    ],
  },
  {
    id: 'preset-confidential-delivery',
    name: 'Consegna riservata',
    createdAtMs: 0,
    steps: [
      {
        id: 'stp-conf-1',
        type: 'watermark',
        enabled: true,
        watermarkText: 'RISERVATO',
        watermarkOpacity: 0.24,
        watermarkAngle: -45,
      },
      {
        id: 'stp-conf-2',
        type: 'stamp',
        enabled: true,
        stampText: 'COPIA CONFORME',
        stampColor: '#475569',
        stampPosition: 'top_right',
      },
      {
        id: 'stp-conf-3',
        type: 'compress',
        enabled: true,
        compressionProfile: 'light',
      },
    ],
  },
];

export function createDefaultAutomationStep(
  type: AutomationActionKind
): AutomationStep {
  const uid = `auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  switch (type) {
    case 'remove_blank_pages':
      return { id: uid, type, enabled: true };
    case 'watermark':
      return {
        id: uid,
        type,
        enabled: true,
        watermarkText: 'RISERVATO',
        watermarkOpacity: 0.25,
        watermarkAngle: -45,
      };
    case 'stamp':
      return {
        id: uid,
        type,
        enabled: true,
        stampText: 'APPROVATO',
        stampColor: '#059669',
        stampPosition: 'top_right',
      };
    case 'page_numbers':
      return {
        id: uid,
        type,
        enabled: true,
        pageNumberTemplate: 'Pagina {n} di {total}',
      };
    case 'compress':
      return {
        id: uid,
        type,
        enabled: true,
        compressionProfile: 'balanced',
      };
  }
}

export function moveAutomationStep(
  steps: readonly AutomationStep[],
  index: number,
  delta: -1 | 1
): AutomationStep[] {
  const target = index + delta;
  if (index < 0 || index >= steps.length || target < 0 || target >= steps.length) {
    return [...steps];
  }
  const copy = [...steps];
  const [item] = copy.splice(index, 1);
  copy.splice(target, 0, item);
  return copy;
}

export interface AutomationExecutionDeps {
  detectBlankIndices?: (bytes: Uint8Array) => Promise<number[]>;
  compressPdf?: (bytes: Uint8Array, profile: CompressionProfile) => Promise<Uint8Array>;
  renderStampPng?: (text: string, color: string) => Promise<Uint8Array> | Uint8Array;
}

export interface AutomationRunResult {
  outputBytes: Uint8Array;
  appliedLogs: string[];
  blankPagesRemoved: number;
}

function dataUrlToUint8(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  if (typeof atob === 'function') {
    const bin = atob(base64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }
  return new Uint8Array(Buffer.from(base64, 'base64'));
}

function mapStampPosition(
  pos: SavedAutomationStep['stampPosition']
): 'header' | 'footer' | 'center' {
  if (pos === 'bottom_right') return 'footer';
  if (pos === 'center') return 'center';
  return 'header';
}

export async function runAutomationPipeline(
  inputBytes: Uint8Array,
  steps: readonly AutomationStep[],
  deps: AutomationExecutionDeps = {},
  onStepProgress?: (stepIdx: number, totalSteps: number, label: string) => void
): Promise<AutomationRunResult> {
  const activeSteps = steps.filter((s) => s.enabled);
  if (activeSteps.length === 0) {
    throw new Error('Attiva almeno un’azione nel flusso prima di avviare l’automazione.');
  }

  let currentBytes = new Uint8Array(inputBytes);
  const appliedLogs: string[] = [];
  let blankPagesRemoved = 0;

  for (let i = 0; i < activeSteps.length; i++) {
    const step = activeSteps[i];
    const meta = AUTOMATION_ACTION_CATALOG.find((a) => a.type === step.type);
    onStepProgress?.(i + 1, activeSteps.length, meta?.label || step.type);

    switch (step.type) {
      case 'remove_blank_pages': {
        if (deps.detectBlankIndices) {
          const blanks = await deps.detectBlankIndices(currentBytes);
          const doc = await PDFDocument.load(currentBytes, { ignoreEncryption: true });
          const total = doc.getPageCount();
          const safeToRemove =
            blanks.length >= total ? blanks.slice(0, Math.max(0, total - 1)) : blanks;
          if (safeToRemove.length > 0) {
            const res = await removeBlankPagesFromPdf(currentBytes, safeToRemove);
            currentBytes = new Uint8Array(res.outputBytes);
            blankPagesRemoved += res.removedCount;
            appliedLogs.push(`Rimosse ${res.removedCount} pagine vuote`);
          } else {
            appliedLogs.push('Nessuna pagina vuota da rimuovere');
          }
        } else {
          appliedLogs.push('Controllo pagine vuote saltato (modalità solo testo)');
        }
        break;
      }

      case 'watermark': {
        const text = (step.watermarkText || 'RISERVATO').trim() || 'RISERVATO';
        const angle: WatermarkAngle =
          step.watermarkAngle === 0 || step.watermarkAngle === 45 ? step.watermarkAngle : -45;
        currentBytes = new Uint8Array(
          await applyTextWatermarkToPdf(currentBytes, {
            text,
            color: '#64748B',
            fontSize: 44,
            opacity: step.watermarkOpacity ?? 0.25,
            angle,
            position: 'center',
          })
        );
        appliedLogs.push(`Filigrana «${text}»`);
        break;
      }

      case 'stamp': {
        const stampText = (step.stampText || 'APPROVATO').trim().toUpperCase() || 'APPROVATO';
        const stampColor = step.stampColor || '#059669';
        if (deps.renderStampPng) {
          const pngBytes = await deps.renderStampPng(stampText, stampColor);
          const imageBytes =
            pngBytes instanceof Uint8Array
              ? pngBytes
              : dataUrlToUint8(String(pngBytes));
          currentBytes = new Uint8Array(
            await applyImageWatermarkToPdf(currentBytes, {
              imageBytes,
              mimeType: 'image/png',
              opacity: 0.9,
              scale: 0.22,
              position: mapStampPosition(step.stampPosition),
              angle: 0,
            })
          );
        } else {
          currentBytes = new Uint8Array(
            await applyTextWatermarkToPdf(currentBytes, {
              text: `[${stampText}]`,
              color: stampColor,
              fontSize: 18,
              opacity: 0.88,
              angle: 0,
              position: mapStampPosition(step.stampPosition),
            })
          );
        }
        appliedLogs.push(`Timbro «${stampText}»`);
        break;
      }

      case 'page_numbers': {
        const tpl = step.pageNumberTemplate?.trim() || 'Pagina {n} di {total}';
        currentBytes = new Uint8Array(
          await addPageNumbersToPdf(currentBytes, {
            template: tpl,
            vertical: 'bottom',
            horizontal: 'center',
            fontSize: 10,
            color: '#334155',
          })
        );
        appliedLogs.push('Numerazione pagine');
        break;
      }

      case 'compress': {
        const profile: CompressionProfile = step.compressionProfile ?? 'balanced';
        if (deps.compressPdf) {
          currentBytes = new Uint8Array(await deps.compressPdf(currentBytes, profile));
        } else {
          currentBytes = new Uint8Array(await compressPdfLight(currentBytes));
        }
        appliedLogs.push(`Compressione (${profile})`);
        break;
      }
    }
  }

  return {
    outputBytes: currentBytes,
    appliedLogs,
    blankPagesRemoved,
  };
}

export async function runBatchAutomationPipeline(params: {
  files: ReadonlyArray<{ name: string; bytes: Uint8Array }>;
  steps: readonly AutomationStep[];
  deps?: AutomationExecutionDeps;
  onFileProgress?: (fileIndex: number, totalFiles: number, filename: string) => void;
}): Promise<{ zipBytes: Uint8Array; processedCount: number }> {
  const { files, steps, deps = {}, onFileProgress } = params;
  if (files.length === 0) {
    throw new Error('Seleziona almeno un file PDF per il flusso multi-documento.');
  }

  const zip = new JSZip();
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    onFileProgress?.(i + 1, files.length, file.name);
    const res = await runAutomationPipeline(file.bytes, steps, deps);
    zip.file(buildZipEntryName(file.name, 'auto', 'pdf'), res.outputBytes);
  }

  const zipBytes = await zip.generateAsync({ type: 'uint8array' });
  return { zipBytes, processedCount: files.length };
}
