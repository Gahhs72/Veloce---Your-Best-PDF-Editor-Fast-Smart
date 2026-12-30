import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronsDown,
  ChevronsUp,
  Circle,
  Eye,
  EyeOff,
  Group,
  Highlighter,
  Image as ImageIcon,
  Lock,
  Minus,
  Pencil,
  PenTool,
  Search,
  Square,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import type { PdfAnnotation } from '../types/pdf';
import type { ZOrderAction } from '../utils/objectTransform';
import { getAnnotationSummary } from '../utils/pdfEngine';

interface ElementsPanelProps {
  annotations: PdfAnnotation[];
  currentPageIndex: number;
  selectedIds: string[];
  onSelectIds: (ids: string[], targetPageIndex?: number) => void;
  onUpdateAnnotation: (ann: PdfAnnotation, pushHistory?: boolean) => void;
  onDeleteIds: (ids: string[]) => void;
  onReorderZ: (ids: string[], action: ZOrderAction) => void;
}

function getKindIcon(ann: PdfAnnotation) {
  switch (ann.kind) {
    case 'text':
      return Type;
    case 'highlight':
    case 'highlight_dot':
    case 'highlight_stroke':
      return Highlighter;
    case 'draw':
      return Pencil;
    case 'rect':
      return Square;
    case 'circle':
      return Circle;
    case 'line':
      return Minus;
    case 'arrow':
      return ArrowUpRight;
    case 'image':
      return ImageIcon;
    case 'signature':
      return PenTool;
    case 'redact':
      return EyeOff;
  }
}

export const ElementsPanel: React.FC<ElementsPanelProps> = ({
  annotations,
  currentPageIndex,
  selectedIds,
  onSelectIds,
  onUpdateAnnotation,
  onDeleteIds,
  onReorderZ,
}) => {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'page' | 'all'>('page');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const orderedList = useMemo(() => {
    const q = query.trim().toLowerCase();
    const scoped =
      scope === 'page'
        ? annotations.filter((a) => a.pageIndex === currentPageIndex)
        : annotations;

    const filtered = q
      ? scoped.filter((a) => {
          const summary = getAnnotationSummary(a).toLowerCase();
          return summary.includes(q) || `pagina ${a.pageIndex + 1}`.includes(q);
        })
      : scoped;

    // Topmost layer displayed first
    return [...filtered].reverse();
  }, [annotations, currentPageIndex, query, scope]);

  const commitRename = (ann: PdfAnnotation) => {
    const nextName = renameDraft.trim();
    onUpdateAnnotation({ ...ann, name: nextName || undefined }, true);
    setRenamingId(null);
  };

  return (
    <div className="mt-3 flex-1 min-h-0 flex flex-col">
      {/* Scope Switcher */}
      <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-900/5 dark:bg-white/5 mb-2">
        <button
          type="button"
          onClick={() => setScope('page')}
          className={`flex-1 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
            scope === 'page'
              ? 'bg-white/85 dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Questa pagina
        </button>
        <button
          type="button"
          onClick={() => setScope('all')}
          className={`flex-1 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
            scope === 'all'
              ? 'bg-white/85 dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Tutte ({annotations.length})
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cerca..."
          aria-label="Cerca elementi"
          className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-slate-900/[0.04] dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/12 focus:outline-none focus:ring-2 focus:ring-[#0066e0]/50"
        />
      </div>

      {/* Layer Stack */}
      <div className="mt-2.5 flex-1 min-h-0 overflow-y-auto glass-scroll space-y-1 pr-1">
        {orderedList.length === 0 ? (
          <p className="py-10 px-3 text-center text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Non hai ancora aggiunto nulla. Usa la barra in basso per scrivere, evidenziare o inserire una firma.
          </p>
        ) : (
          orderedList.map((ann) => {
            const isSelected = selectedSet.has(ann.id);
            const Icon = getKindIcon(ann);
            const label = getAnnotationSummary(ann);
            const isRenaming = renamingId === ann.id;

            return (
              <div
                key={ann.id}
                data-testid={`layer-item-${ann.id}`}
                className={`p-2 rounded-xl flex items-center gap-1.5 transition-colors ${
                  isSelected
                    ? 'bg-white/95 dark:bg-white/[0.14] ring-1 ring-[#0066e0]/45 shadow-sm'
                    : 'bg-slate-900/[0.03] dark:bg-white/[0.04] hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.09]'
                } ${ann.hidden ? 'opacity-55' : ''}`}
              >
                <span className="w-6 h-6 rounded-lg bg-slate-900/5 dark:bg-white/10 flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200">
                  <Icon className="w-3.5 h-3.5" />
                </span>

                {isRenaming ? (
                  <input
                    autoFocus
                    value={renameDraft}
                    aria-label="Rinomina elemento"
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => commitRename(ann)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename(ann);
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                    className="flex-1 min-w-0 px-2 py-0.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-blue-500 focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      if (e.shiftKey || e.metaKey || e.ctrlKey) {
                        const next = new Set(selectedIds);
                        if (next.has(ann.id)) next.delete(ann.id);
                        else next.add(ann.id);
                        onSelectIds(Array.from(next), ann.pageIndex);
                      } else {
                        onSelectIds([ann.id], ann.pageIndex);
                      }
                    }}
                    onDoubleClick={() => {
                      setRenamingId(ann.id);
                      setRenameDraft(label);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate flex items-center gap-1">
                      <span className="truncate">{label}</span>
                      {ann.groupId && (
                        <Group className="w-3 h-3 text-blue-500 shrink-0" aria-label="In gruppo" />
                      )}
                    </p>
                    {scope === 'all' && (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        Pagina {ann.pageIndex + 1}
                      </p>
                    )}
                  </button>
                )}

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAnnotation({ ...ann, locked: !ann.locked }, true)
                    }
                    aria-label={ann.locked ? `Sblocca ${label}` : `Blocca ${label}`}
                    title={ann.locked ? 'Sblocca' : 'Blocca'}
                    className={`p-1 rounded-lg transition-colors ${
                      ann.locked
                        ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10'
                        : 'text-slate-500 hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                  >
                    {ann.locked ? (
                      <Lock className="w-3 h-3" />
                    ) : (
                      <Unlock className="w-3 h-3" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAnnotation({ ...ann, hidden: !ann.hidden }, true)
                    }
                    aria-label={ann.hidden ? `Mostra ${label}` : `Nascondi ${label}`}
                    title={ann.hidden ? 'Mostra' : 'Nascondi'}
                    className={`p-1 rounded-lg transition-colors ${
                      ann.hidden
                        ? 'text-blue-600 dark:text-blue-400 bg-blue-500/10'
                        : 'text-slate-500 hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                  >
                    {ann.hidden ? (
                      <EyeOff className="w-3 h-3" />
                    ) : (
                      <Eye className="w-3 h-3" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteIds([ann.id])}
                    aria-label={`Elimina ${label}`}
                    title="Elimina"
                    className="p-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Z-Order Footer Controls */}
      {selectedIds.length > 0 && (
        <div className="mt-2 pt-2 border-t border-slate-900/10 dark:border-white/10 flex items-center justify-between gap-1">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-1">
            Livello
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onReorderZ(selectedIds, 'front')}
              aria-label="Porta in cima"
              title="Porta in cima"
              className="p-1.5 rounded-xl bg-white/60 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <ChevronsUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onReorderZ(selectedIds, 'forward')}
              aria-label="Sposta avanti"
              title="Avanti"
              className="p-1.5 rounded-xl bg-white/60 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onReorderZ(selectedIds, 'backward')}
              aria-label="Sposta indietro"
              title="Indietro"
              className="p-1.5 rounded-xl bg-white/60 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onReorderZ(selectedIds, 'back')}
              aria-label="Porta in fondo"
              title="Porta in fondo"
              className="p-1.5 rounded-xl bg-white/60 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <ChevronsDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
