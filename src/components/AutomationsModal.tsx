import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Download,
  Play,
  Plus,
  Trash2,
  Upload,
  Workflow,
  X,
} from 'lucide-react';
import { MAX_CUSTOM_AUTOMATIONS } from '../lib/planPermissions';
import {
  renderStampToPngDataUrl,
  type SavedAutomationWorkflow,
} from '../lib/ultraLightFeatures';
import {
  AUTOMATION_ACTION_CATALOG,
  BUILT_IN_AUTOMATION_PRESETS,
  createDefaultAutomationStep,
  moveAutomationStep,
  runAutomationPipeline,
  runBatchAutomationPipeline,
  type AutomationActionKind,
  type AutomationExecutionDeps,
  type AutomationStep,
} from '../utils/automationRunner';
import { analyzePdfBlankPages } from '../utils/blankPageDetector';
import {
  compressPdfWithProfile,
  downloadBytes,
} from '../utils/brightPdfBrowser';
import { formatBytesIt, type CompressionProfile } from '../utils/brightPdfHelpers';
import { LiquidGlass, type MapSampleProvider } from './LiquidGlass';

interface AutomationsModalProps {
  open: boolean;
  pdfBytes: Uint8Array | null;
  docName: string;
  savedWorkflows: SavedAutomationWorkflow[];
  onClose: () => void;
  onApplyToDocument: (nextBytes: Uint8Array, nextName?: string) => void;
  onSaveWorkflow: (name: string, steps: AutomationStep[]) => void;
  onDeleteWorkflow: (id: string) => void;
  onNotify: (title: string, message: string, kind?: 'info' | 'success' | 'warning') => void;
  sampleProviderRef: React.RefObject<MapSampleProvider | null>;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const AutomationsModal: React.FC<AutomationsModalProps> = ({
  open,
  pdfBytes,
  docName,
  savedWorkflows,
  onClose,
  onApplyToDocument,
  onSaveWorkflow,
  onDeleteWorkflow,
  onNotify,
  sampleProviderRef,
}) => {
  const batchInputRef = useRef<HTMLInputElement | null>(null);

  const [steps, setSteps] = useState<AutomationStep[]>(() =>
    BUILT_IN_AUTOMATION_PRESETS[0].steps.map((s) => ({ ...s }))
  );
  const [workflowName, setWorkflowName] = useState('');
  const [targetMode, setTargetMode] = useState<'single' | 'batch'>('single');
  const [batchFiles, setBatchFiles] = useState<Array<{ id: string; file: File }>>([]);

  const [running, setRunning] = useState(false);
  const [progressText, setProgressText] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setRunning(false);
      setProgressText('');
    }
  }, [open]);

  const updateStep = (id: string, patch: Partial<AutomationStep>) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const addAction = (type: AutomationActionKind) => {
    setSteps((prev) => [...prev, createDefaultAutomationStep(type)]);
  };

  const loadWorkflow = (wf: SavedAutomationWorkflow) => {
    setSteps(wf.steps.map((s) => ({ ...s })));
  };

  const handleSaveCustom = () => {
    const clean = workflowName.trim();
    if (!clean) {
      onNotify('Nome mancante', 'Inserisci un nome per salvare il flusso.', 'warning');
      return;
    }
    if (savedWorkflows.length >= MAX_CUSTOM_AUTOMATIONS) {
      onNotify(
        'Limite raggiunto',
        `Puoi salvare fino a ${MAX_CUSTOM_AUTOMATIONS} flussi personalizzati.`,
        'warning'
      );
      return;
    }
    if (steps.length === 0) {
      onNotify('Flusso vuoto', 'Aggiungi almeno un’azione prima di salvare.', 'warning');
      return;
    }
    onSaveWorkflow(clean, steps);
    setWorkflowName('');
  };

  const buildExecutionDeps = (): AutomationExecutionDeps => ({
    detectBlankIndices: async (bytes) => {
      const analyzed = await analyzePdfBlankPages(bytes, 'balanced');
      return analyzed.filter((p) => p.isBlank).map((p) => p.pageIndex);
    },
    compressPdf: (bytes, profile) => compressPdfWithProfile(bytes, profile),
    renderStampPng: (text, color) => {
      const { dataUrl } = renderStampToPngDataUrl({
        text,
        color,
        shape: 'rect',
        includeDate: true,
      });
      return dataUrlToBytes(dataUrl);
    },
  });

  const handleRunSingle = async () => {
    if (!pdfBytes) {
      onNotify(
        'Nessun PDF aperto',
        'Apri un documento nell’editor o passa alla modalità Multi-documento.',
        'warning'
      );
      return;
    }
    if (steps.filter((s) => s.enabled).length === 0) {
      onNotify('Nessuna azione attiva', 'Attiva almeno un passaggio del flusso.', 'warning');
      return;
    }

    setRunning(true);
    setProgressText('Avvio flusso automatico...');
    try {
      const res = await runAutomationPipeline(
        pdfBytes,
        steps,
        buildExecutionDeps(),
        (stepIdx, totalSteps, label) => {
          setProgressText(`Passaggio ${stepIdx} di ${totalSteps}: ${label}...`);
        }
      );
      onApplyToDocument(res.outputBytes);
      onNotify(
        'Automazione completata',
        res.appliedLogs.join(' · '),
        'success'
      );
      onClose();
    } catch (err) {
      onNotify(
        'Automazione non riuscita',
        err instanceof Error ? err.message : 'Verifica il PDF e riprova.',
        'warning'
      );
    } finally {
      setRunning(false);
      setProgressText('');
    }
  };

  const handleAddBatchFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const next: Array<{ id: string; file: File }> = [];
    for (const file of Array.from(list)) {
      if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
        continue;
      }
      next.push({
        id: `abatch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
      });
    }
    if (next.length > 0) {
      setBatchFiles((prev) => [...prev, ...next]);
    }
  };

  const handleRunBatch = async () => {
    if (batchFiles.length === 0) {
      onNotify('Nessun PDF caricato', 'Aggiungi almeno un file PDF da elaborare.', 'warning');
      return;
    }
    if (steps.filter((s) => s.enabled).length === 0) {
      onNotify('Nessuna azione attiva', 'Attiva almeno un passaggio del flusso.', 'warning');
      return;
    }

    setRunning(true);
    setProgressText('Preparazione file...');
    try {
      const loaded = await Promise.all(
        batchFiles.map(async (item) => ({
          name: item.file.name,
          bytes: new Uint8Array(await item.file.arrayBuffer()),
        }))
      );
      const res = await runBatchAutomationPipeline({
        files: loaded,
        steps,
        deps: buildExecutionDeps(),
        onFileProgress: (idx, total, fname) => {
          setProgressText(`File ${idx} di ${total}: ${fname}...`);
        },
      });
      downloadBytes(res.zipBytes, 'pdf_automazione.zip', 'application/zip');
      onNotify(
        'Flusso multi-documento completato',
        `${res.processedCount} PDF elaborati e salvati in pdf_automazione.zip.`,
        'success'
      );
    } catch {
      onNotify(
        'Errore flusso multi-documento',
        'Uno o più PDF potrebbero essere protetti o danneggiati.',
        'warning'
      );
    } finally {
      setRunning(false);
      setProgressText('');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/35 backdrop-blur-sm"
        >
          <input
            ref={batchInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              handleAddBatchFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <LiquidGlass
            variant="popup"
            sampleProviderRef={sampleProviderRef}
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8, transition: { duration: 0.12 } }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Automazioni e flusso multi-documento"
            data-testid="automations-modal"
            className="w-full max-w-2xl max-h-[88svh] overflow-y-auto glass-scroll rounded-[20px] p-5 sm:p-6 text-slate-900 dark:text-slate-50"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-violet-600/12 dark:bg-violet-400/15 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                  <Workflow className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-display font-semibold text-slate-900 dark:text-white truncate">
                    Automazioni e flusso multi-documento
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Concatena azioni ripetitive su un PDF o su più documenti insieme
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi automazioni"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Built-in Presets & Saved Workflows */}
            <div className="mt-4 space-y-2 pb-3 border-b border-slate-900/10 dark:border-white/10">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Flussi pronti e salvati ({savedWorkflows.length}/{MAX_CUSTOM_AUTOMATIONS} personali)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {BUILT_IN_AUTOMATION_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => loadWorkflow(preset)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.12] transition-colors"
                  >
                    {preset.name}
                  </button>
                ))}
                {savedWorkflows.map((wf) => (
                  <div
                    key={wf.id}
                    className="inline-flex items-center rounded-lg bg-violet-600/10 dark:bg-violet-400/15 text-violet-800 dark:text-violet-200 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => loadWorkflow(wf)}
                      className="px-2.5 py-1.5 text-xs font-semibold hover:bg-violet-600/15"
                    >
                      {wf.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`Elimina flusso ${wf.name}`}
                      onClick={() => onDeleteWorkflow(wf.id)}
                      className="px-1.5 py-1.5 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Ordered steps builder */}
            <div className="mt-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Sequenza azioni ({steps.filter((s) => s.enabled).length} attive)
                </span>
                <div className="flex flex-wrap gap-1">
                  {AUTOMATION_ACTION_CATALOG.map((action) => (
                    <button
                      key={action.type}
                      type="button"
                      onClick={() => addAction(action.type)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-900/[0.05] dark:bg-white/[0.08] hover:bg-slate-900/[0.11]"
                    >
                      <Plus className="w-3 h-3" />
                      {action.label.replace('Rimuovi ', '').replace('Applica ', '').replace('Inserisci ', '')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto glass-scroll pr-0.5">
                {steps.map((step, idx) => {
                  const meta = AUTOMATION_ACTION_CATALOG.find((a) => a.type === step.type);
                  return (
                    <div
                      key={step.id}
                      className="p-2.5 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={step.enabled}
                            onChange={(e) => updateStep(step.id, { enabled: e.target.checked })}
                            className="w-4 h-4 accent-[var(--accent-blue)]"
                          />
                          <span className="text-xs font-semibold truncate">
                            {idx + 1}. {meta?.label}
                          </span>
                        </label>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => setSteps((prev) => moveAutomationStep(prev, idx, -1))}
                            aria-label={`Sposta su ${meta?.label}`}
                            className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.1] disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === steps.length - 1}
                            onClick={() => setSteps((prev) => moveAutomationStep(prev, idx, 1))}
                            aria-label={`Sposta giù ${meta?.label}`}
                            className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.1] disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSteps((prev) => prev.filter((s) => s.id !== step.id))}
                            aria-label={`Rimuovi ${meta?.label}`}
                            className="w-7 h-7 rounded-md flex items-center justify-center text-rose-600 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {step.enabled && step.type === 'watermark' && (
                        <div className="flex flex-wrap items-center gap-2 pl-6 text-xs">
                          <input
                            type="text"
                            maxLength={40}
                            value={step.watermarkText || ''}
                            onChange={(e) => updateStep(step.id, { watermarkText: e.target.value })}
                            placeholder="Testo filigrana"
                            aria-label="Testo filigrana automazione"
                            className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15 flex-1 min-w-[130px]"
                          />
                          <select
                            value={step.watermarkAngle ?? -45}
                            onChange={(e) =>
                              updateStep(step.id, {
                                watermarkAngle: Number(e.target.value) as -45 | 0 | 45,
                              })
                            }
                            aria-label="Angolazione filigrana automazione"
                            className="h-8 px-2 rounded-lg bg-white dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15"
                          >
                            <option value={-45}>-45°</option>
                            <option value={0}>0°</option>
                            <option value={45}>45°</option>
                          </select>
                        </div>
                      )}

                      {step.enabled && step.type === 'stamp' && (
                        <div className="flex flex-wrap items-center gap-2 pl-6 text-xs">
                          <select
                            value={step.stampText || 'APPROVATO'}
                            onChange={(e) => updateStep(step.id, { stampText: e.target.value })}
                            aria-label="Testo timbro automazione"
                            className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15"
                          >
                            <option value="APPROVATO">APPROVATO</option>
                            <option value="RISERVATO">RISERVATO</option>
                            <option value="PAGATO">PAGATO</option>
                            <option value="COPIA CONFORME">COPIA CONFORME</option>
                          </select>
                          <select
                            value={step.stampPosition || 'top_right'}
                            onChange={(e) =>
                              updateStep(step.id, {
                                stampPosition: e.target.value as
                                  | 'top_right'
                                  | 'top_left'
                                  | 'bottom_right'
                                  | 'center',
                              })
                            }
                            aria-label="Posizione timbro automazione"
                            className="h-8 px-2 rounded-lg bg-white dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15"
                          >
                            <option value="top_right">In alto</option>
                            <option value="center">Centro</option>
                            <option value="bottom_right">In basso</option>
                          </select>
                        </div>
                      )}

                      {step.enabled && step.type === 'page_numbers' && (
                        <div className="pl-6">
                          <input
                            type="text"
                            maxLength={40}
                            value={step.pageNumberTemplate || ''}
                            onChange={(e) =>
                              updateStep(step.id, { pageNumberTemplate: e.target.value })
                            }
                            placeholder="Pagina {n} di {total}"
                            aria-label="Formato numerazione automazione"
                            className="w-full h-8 px-2.5 rounded-lg text-xs bg-white dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15"
                          />
                        </div>
                      )}

                      {step.enabled && step.type === 'compress' && (
                        <div className="flex items-center gap-1.5 pl-6">
                          {(['light', 'balanced', 'max'] as const).map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() =>
                                updateStep(step.id, {
                                  compressionProfile: lvl as CompressionProfile,
                                })
                              }
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                                (step.compressionProfile ?? 'balanced') === lvl
                                  ? 'bg-[var(--accent-blue)] text-white'
                                  : 'bg-slate-900/[0.06] dark:bg-white/[0.09] text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {lvl === 'light'
                                ? 'Leggera'
                                : lvl === 'balanced'
                                  ? 'Bilanciata'
                                  : 'Massima'}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Save custom workflow */}
            <div className="mt-3 flex flex-wrap items-center gap-2 pt-3 border-t border-slate-900/10 dark:border-white/10">
              <input
                type="text"
                maxLength={40}
                value={workflowName}
                onChange={(e) => setWorkflowName(e.target.value)}
                placeholder="Nome nuovo flusso personalizzato..."
                aria-label="Nome nuovo flusso"
                className="flex-1 min-w-[180px] h-9 px-3 rounded-xl text-xs bg-white/85 dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/45"
              />
              <button
                type="button"
                data-testid="automation-save-btn"
                onClick={handleSaveCustom}
                className="inline-flex items-center gap-1.5 px-3 py-2 h-9 rounded-xl text-xs font-semibold bg-slate-900/[0.07] dark:bg-white/[0.1] hover:bg-slate-900/[0.12] whitespace-nowrap"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Salva flusso
              </button>
            </div>

            {/* Execution target switch */}
            <div className="mt-4 p-1 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.08] grid grid-cols-2 gap-1">
              <button
                type="button"
                data-testid="automation-target-single"
                onClick={() => setTargetMode('single')}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                  targetMode === 'single'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Esegui sul PDF aperto
              </button>
              <button
                type="button"
                data-testid="automation-target-batch"
                onClick={() => setTargetMode('batch')}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                  targetMode === 'batch'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Multi-documento (.zip)
              </button>
            </div>

            {targetMode === 'single' ? (
              <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300 truncate">
                {pdfBytes
                  ? `Documento pronto: ${docName} (le modifiche potranno essere annullate con Annulla).`
                  : 'Apri o crea un documento nell’editor per eseguire il flusso.'}
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                <button
                  type="button"
                  onClick={() => batchInputRef.current?.click()}
                  className="w-full py-2.5 px-4 rounded-xl border border-dashed border-slate-400/70 dark:border-slate-500/70 hover:border-[var(--accent-blue)] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Upload className="w-4 h-4 text-[var(--accent-blue)]" />
                  Seleziona 2 o più PDF dal computer
                </button>
                {batchFiles.length > 0 && (
                  <div className="max-h-28 overflow-y-auto glass-scroll space-y-1">
                    {batchFiles.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.05] text-xs"
                      >
                        <span className="truncate flex-1">{item.file.name}</span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-500">
                          {formatBytesIt(item.file.size)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setBatchFiles((prev) => prev.filter((f) => f.id !== item.id))
                          }
                          aria-label={`Rimuovi ${item.file.name}`}
                          className="text-rose-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {progressText && (
              <p className="mt-3 text-xs text-violet-700 dark:text-violet-300 font-medium truncate">
                {progressText}
              </p>
            )}

            <div className="mt-5 pt-4 border-t border-slate-900/10 dark:border-white/10 flex justify-end">
              {targetMode === 'single' ? (
                <button
                  type="button"
                  data-testid="automation-run-single-btn"
                  disabled={!pdfBytes || running || steps.filter((s) => s.enabled).length === 0}
                  onClick={() => void handleRunSingle()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white disabled:opacity-45"
                >
                  <Play className="w-3.5 h-3.5" />
                  {running ? 'Esecuzione...' : 'Esegui sul PDF aperto'}
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="automation-run-batch-btn"
                  disabled={
                    batchFiles.length === 0 ||
                    running ||
                    steps.filter((s) => s.enabled).length === 0
                  }
                  onClick={() => void handleRunBatch()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white disabled:opacity-45"
                >
                  <Download className="w-3.5 h-3.5" />
                  {running
                    ? 'Elaborazione...'
                    : `Esegui su ${batchFiles.length || ''} PDF (.zip)`}
                </button>
              )}
            </div>
          </LiquidGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
