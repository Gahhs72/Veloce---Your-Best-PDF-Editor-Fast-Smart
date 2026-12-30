import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUp,
  Circle,
  Copy,
  Download,
  EyeOff,
  FilePlus,
  FilePlus2,
  FileStack,
  FileText,
  FolderOpen,
  Highlighter,
  Image as ImageIcon,
  Layers,
  Lock,
  Maximize2,
  Minus,
  Moon,
  MousePointer2,
  Pencil,
  PenTool,
  Plus,
  Redo2,
  RotateCw,
  Save,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Stamp,
  Sun,
  Trash2,
  Type,
  Undo2,
  User,
  Wrench,
  X,
} from 'lucide-react';
import type {
  EditorToast,
  EditorTool,
  ImageAnnotation,
  PdfAnnotation,
  PdfPageMeta,
  SavedSignature,
  SignatureAnnotation,
  TextAnnotation,
  ToolStyleSettings,
} from './types/pdf';
import {
  alignAnnotations,
  distributeAnnotations,
  getSelectionGroupBounds,
  moveAnnotationUniversal,
  reorderAnnotationZ,
  rotateGroupAnnotations,
  scaleAnnotationUniformly,
  type AlignMode,
  type DistributeAxis,
  type ZOrderAction,
} from './utils/objectTransform';
import {
  clamp01,
  createBlankPdfBytes,
  deletePdfPage,
  duplicatePdfPage,
  exportAnnotatedPdf,
  insertBlankPdfPage,
  mergePdfBytes,
  movePdfPage,
  remapAnnotationsAfterPageAction,
  rotatePdfPage,
} from './utils/pdfEngine';
import { extractPdfMetadataAndThumbnails } from './utils/pdfRenderer';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { ElementsPanel } from './components/ElementsPanel';
import { HighlightDockPopup } from './components/HighlightDockPopup';
import { InspectorPanel } from './components/InspectorPanel';
import { LiquidGlass, type MapSampleProvider } from './components/LiquidGlass';
import { LiquidGlassFilters } from './components/LiquidGlassFilters';
import { LiveNotificationToast } from './components/NotificationCenter';
import { PdfPageCanvas, type PendingImageAsset } from './components/PdfPageCanvas';
import { ShapesDockPopup, type ShapeTool } from './components/ShapesDockPopup';
import { SignatureModal } from './components/SignatureModal';
import { StorePage } from './components/StorePage';
import { PremiumGateModal } from './components/PremiumGateModal';
import { StampsDockPopup } from './components/StampsDockPopup';
import { ThemePopover } from './components/ThemePopover';
import { ToolsMenuPopover } from './components/ToolsMenuPopover';
import { WatermarkModal } from './components/WatermarkModal';
import { CompressPdfModal } from './components/CompressPdfModal';
import { ConvertPdfModal } from './components/ConvertPdfModal';
import { OrganizePagesModal } from './components/OrganizePagesModal';
import { BatchPdfModal } from './components/BatchPdfModal';
import { OcrPdfModal } from './components/OcrPdfModal';
import { ComparePdfModal } from './components/ComparePdfModal';
import { BlankPagesModal } from './components/BlankPagesModal';
import { AutomationsModal } from './components/AutomationsModal';
import {
  applyClientRouteSeo,
  getRoutePath,
  parsePathname,
  type AppRoute,
} from './utils/routeSeo';
import { useAuth } from './context/AuthContext';
import {
  MAX_CUSTOM_AUTOMATIONS,
  MAX_CUSTOM_STAMPS,
  MAX_CUSTOM_TEMPLATES,
  MAX_PREMIUM_SIGNATURES,
  hasTierAccess,
  type BrightFeatureId,
  type LuminousFeatureId,
  type PremiumFeatureId,
} from './lib/planPermissions';
import {
  BUILT_IN_TEMPLATES,
  DEFAULT_ACCENT_HEX,
  DEFAULT_EDITOR_PREFERENCES,
  formatStampDateIt,
  hexToHoverHex,
  hexToRgbTuple,
  isThemeDark,
  mergeEditorPreferences,
  normalizeEditorPreferences,
  renderStampToPngDataUrl,
  sanitizeHexColor,
  type BuiltInTemplateKind,
  type CustomStampConfig,
  type EditorPreferences,
  type EditorThemeId,
  type SavedAutomationWorkflow,
  type SavedCustomTemplate,
} from './lib/ultraLightFeatures';
import type { AutomationStep } from './utils/automationRunner';
import { generateBuiltInTemplatePdf } from './utils/templatePdfGenerator';

const THEME_KEY = 'veloce_theme_v1';
const SIGNATURES_KEY = 'veloce_pdf_signatures_v1';
const EDITOR_PREFS_KEY = 'veloce_editor_prefs_v1';
const CUSTOM_TEMPLATES_KEY = 'veloce_custom_templates_v1';
const MAX_LOCAL_TEMPLATE_BYTES = 2.2 * 1024 * 1024;

type SidebarTab = 'pages' | 'annotations';

interface EditorSnapshot {
  pdfBytes: Uint8Array;
  annotations: PdfAnnotation[];
  currentPageIndex: number;
}

type DockItemId = 'select' | 'text' | 'highlight' | 'draw' | 'shapes' | 'image' | 'signature' | 'redact';

const SHAPE_TOOLS: ShapeTool[] = ['rect', 'circle', 'line', 'arrow'];

const DOCK_ITEMS: Array<{
  id: DockItemId;
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'select', label: 'Sposta', title: 'Sposta, ridimensiona o ruota gli elementi', icon: MousePointer2 },
  { id: 'text', label: 'Testo', title: 'Aggiungi una casella di testo', icon: Type },
  { id: 'highlight', label: 'Evidenzia', title: 'Evidenzia una parte del foglio', icon: Highlighter },
  { id: 'draw', label: 'Disegna', title: 'Disegna a mano libera', icon: Pencil },
  { id: 'shapes', label: 'Forme', title: 'Rettangolo, ellisse, linea o freccia', icon: Shapes },
  { id: 'image', label: 'Immagine', title: 'Inserisci una foto o immagine', icon: ImageIcon },
  { id: 'signature', label: 'Firma', title: 'Crea e inserisci la tua firma', icon: PenTool },
  { id: 'redact', label: 'Oscura', title: 'Copri dati privati con un rettangolo nero', icon: EyeOff },
];

function getToolAccentRgb(tool: EditorTool): [number, number, number] {
  switch (tool) {
    case 'highlight':
      return [234, 179, 8];
    case 'draw':
      return [14, 165, 233];
    case 'image':
      return [16, 185, 129];
    case 'signature':
      return [99, 102, 241];
    case 'redact':
      return [244, 63, 94];
    default:
      return [0, 122, 255];
  }
}

function loadSavedSignatures(): SavedSignature[] {
  try {
    const raw = localStorage.getItem(SIGNATURES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedSignature[];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_PREMIUM_SIGNATURES) : [];
  } catch {
    return [];
  }
}

function loadEditorPreferences(): EditorPreferences {
  try {
    const raw = localStorage.getItem(EDITOR_PREFS_KEY);
    if (raw) {
      return normalizeEditorPreferences(JSON.parse(raw));
    }
    const legacyDark = localStorage.getItem(THEME_KEY) === 'dark';
    return {
      ...DEFAULT_EDITOR_PREFERENCES,
      theme: legacyDark ? 'dark' : 'light',
      customStamps: [],
    };
  } catch {
    return { ...DEFAULT_EDITOR_PREFERENCES, customStamps: [] };
  }
}

function loadCustomTemplates(): SavedCustomTemplate[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TEMPLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedCustomTemplate[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string')
      .slice(0, MAX_CUSTOM_TEMPLATES);
  } catch {
    return [];
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export default function App() {
  const sampleProviderRef = useRef<MapSampleProvider | null>(null);
  const openInputRef = useRef<HTMLInputElement | null>(null);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const { user, profile, remoteEditorPreferences, saveEditorPreferences } = useAuth();
  const hasUltraLight = hasTierAccess(profile.plan, 'ultra_light');
  const hasBright = hasTierAccess(profile.plan, 'bright');
  const hasLuminous = hasTierAccess(profile.plan, 'luminous');

  const themeBtnRef = useRef<HTMLButtonElement | null>(null);
  const toolsBtnRef = useRef<HTMLButtonElement | null>(null);
  const stampsBtnRef = useRef<HTMLButtonElement | null>(null);
  const saveMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const saveMenuPanelRef = useRef<HTMLDivElement | null>(null);

  const [editorPrefs, setEditorPrefs] = useState<EditorPreferences>(loadEditorPreferences);
  const [customTemplates, setCustomTemplates] =
    useState<SavedCustomTemplate[]>(loadCustomTemplates);
  const [themePopoverOpen, setThemePopoverOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [activeBrightTool, setActiveBrightTool] = useState<BrightFeatureId | null>(null);
  const [activeLuminousTool, setActiveLuminousTool] = useState<LuminousFeatureId | null>(null);
  const [stampsPopupOpen, setStampsPopupOpen] = useState(false);
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState('');
  const [gateFeature, setGateFeature] = useState<PremiumFeatureId | null>(null);
  const [prefsSyncStatus, setPrefsSyncStatus] = useState<'idle' | 'saving' | 'synced' | 'error'>(
    'idle'
  );
  const lastSyncedUpdatedAtRef = useRef<number>(0);

  const effectiveTheme: EditorThemeId =
    hasUltraLight || editorPrefs.theme === 'light' || editorPrefs.theme === 'dark'
      ? editorPrefs.theme
      : isThemeDark(editorPrefs.theme)
        ? 'dark'
        : 'light';
  const effectiveAccent = hasUltraLight
    ? sanitizeHexColor(editorPrefs.accentColor, DEFAULT_ACCENT_HEX)
    : DEFAULT_ACCENT_HEX;
  const isDark = isThemeDark(effectiveTheme);

  const toggleLightDark = useCallback(() => {
    setEditorPrefs((prev) => ({
      ...prev,
      theme: isThemeDark(prev.theme) ? 'light' : 'dark',
      updatedAt: Date.now(),
    }));
  }, []);

  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? parsePathname(window.location.pathname) : 'editor'
  );

  const [focusAccountSignal, setFocusAccountSignal] = useState(0);

  const navigateTo = useCallback((nextRoute: AppRoute, options?: { focusAccount?: boolean }) => {
    const nextPath = getRoutePath(nextRoute);
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({ route: nextRoute }, '', nextPath);
    }
    setRoute(nextRoute);
    if (nextRoute === 'store' && options?.focusAccount) {
      setFocusAccountSignal((n) => n + 1);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    applyClientRouteSeo(route);
  }, [route]);

  const [docName, setDocName] = useState<string>('');
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pagesMeta, setPagesMeta] = useState<PdfPageMeta[]>([]);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [zoom, setZoom] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      return Math.max(0.45, Math.min(0.95, Number(((window.innerWidth - 32) / 595).toFixed(2))));
    }
    return 0.94;
  });
  const manualZoomRef = useRef(false);

  const [activeTool, setActiveTool] = useState<EditorTool>('select');
  const [toolSettings, setToolSettings] = useState<ToolStyleSettings>({
    color: '#007AFF',
    highlightColor: '#FDE047',
    highlightMode: 'square',
    highlightStrokeWidth: 16,
    fontSize: 16,
    fontFamily: 'Helvetica',
    strokeWidth: 2.5,
    opacity: 0.95,
  });

  const [highlightPopupOpen, setHighlightPopupOpen] = useState(false);
  const [shapesPopupOpen, setShapesPopupOpen] = useState(false);
  const highlightHoverOpenTimerRef = useRef<number | null>(null);
  const highlightHoverCloseTimerRef = useRef<number | null>(null);

  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<PdfAnnotation[]>([]);
  const [pendingImage, setPendingImage] = useState<PendingImageAsset | null>(null);
  const [autoEditTextId, setAutoEditTextId] = useState<string | null>(null);

  const [constrainToPage, setConstrainToPage] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [snapRotation, setSnapRotation] = useState(true);
  const [addPageNumbers, setAddPageNumbers] = useState(false);

  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);

  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('pages');
  const [mobileSheet, setMobileSheet] = useState<'layers' | 'inspector' | null>(null);
  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>(loadSavedSignatures);
  const [activeSignature, setActiveSignature] = useState<SavedSignature | null>(
    () => loadSavedSignatures()[0] || null
  );
  const [signatureModalOpen, setSignatureModalOpen] = useState(false);

  const [activeToast, setActiveToast] = useState<EditorToast | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Refs for latest state in event callbacks
  const stateRef = useRef({ pdfBytes, annotations, currentPageIndex });
  stateRef.current = { pdfBytes, annotations, currentPageIndex };

  const pushToast = useCallback(
    (title: string, message: string, kind: EditorToast['kind'] = 'info') => {
      setActiveToast({
        id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        message,
        kind,
        createdAtMs: Date.now(),
      });
    },
    []
  );

  // Sync theme classes & dynamic accent variables on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.classList.toggle('theme-oled', effectiveTheme === 'oled');
    root.classList.toggle('theme-sepia', effectiveTheme === 'sepia');
    root.classList.toggle('theme-slate', effectiveTheme === 'slate');
    const [r, g, b] = hexToRgbTuple(effectiveAccent);
    root.style.setProperty('--accent-blue', effectiveAccent);
    root.style.setProperty('--accent-blue-hover', hexToHoverHex(effectiveAccent));
    root.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`);
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [effectiveTheme, effectiveAccent, isDark]);

  // Persist editor preferences locally
  useEffect(() => {
    try {
      localStorage.setItem(EDITOR_PREFS_KEY, JSON.stringify(editorPrefs));
    } catch {
      // ignore storage errors
    }
  }, [editorPrefs]);

  // Persist custom local templates
  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(customTemplates));
    } catch {
      // ignore storage errors
    }
  }, [customTemplates]);

  // Merge remote editor preferences when available for Ultra Light+ accounts
  useEffect(() => {
    if (!hasUltraLight || !remoteEditorPreferences) return;
    setEditorPrefs((local) => {
      const merged = mergeEditorPreferences(local, remoteEditorPreferences);
      if (merged !== local) {
        lastSyncedUpdatedAtRef.current = merged.updatedAt;
      }
      return merged;
    });
  }, [hasUltraLight, remoteEditorPreferences]);

  // Debounced sync to Supabase user metadata for Ultra Light+ accounts
  useEffect(() => {
    if (!hasUltraLight || !user) return;
    if (editorPrefs.updatedAt <= lastSyncedUpdatedAtRef.current) return;
    const targetUpdatedAt = editorPrefs.updatedAt;
    const timer = window.setTimeout(() => {
      setPrefsSyncStatus('saving');
      void saveEditorPreferences(editorPrefs).then((ok) => {
        if (ok) {
          lastSyncedUpdatedAtRef.current = targetUpdatedAt;
          setPrefsSyncStatus('synced');
        } else {
          setPrefsSyncStatus('error');
        }
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [hasUltraLight, user, editorPrefs, saveEditorPreferences]);

  // Persist signatures locally
  useEffect(() => {
    try {
      localStorage.setItem(SIGNATURES_KEY, JSON.stringify(savedSignatures));
    } catch {
      // ignore storage errors
    }
  }, [savedSignatures]);

  // Auto-dismiss morphing toast
  useEffect(() => {
    if (!activeToast) return;
    const t = window.setTimeout(() => setActiveToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [activeToast]);

  // Close popups if another tool is selected & clean timers
  useEffect(() => {
    if (activeTool !== 'highlight') {
      if (highlightHoverOpenTimerRef.current) {
        window.clearTimeout(highlightHoverOpenTimerRef.current);
      }
      setHighlightPopupOpen(false);
    }
    if (!SHAPE_TOOLS.includes(activeTool as ShapeTool)) {
      setShapesPopupOpen(false);
    }
  }, [activeTool]);

  useEffect(() => {
    return () => {
      if (highlightHoverOpenTimerRef.current) {
        window.clearTimeout(highlightHoverOpenTimerRef.current);
      }
      if (highlightHoverCloseTimerRef.current) {
        window.clearTimeout(highlightHoverCloseTimerRef.current);
      }
    };
  }, []);

  // Keep page fitted to viewport on resize unless user manually zoomed
  useEffect(() => {
    const onResize = () => {
      if (manualZoomRef.current) return;
      const w = window.innerWidth;
      if (w < 1024) {
        setZoom(Math.max(0.45, Math.min(0.95, Number(((w - 32) / 595).toFixed(2)))));
      } else {
        setZoom(0.94);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // No auto-loaded sample document: start clean with the Welcome Screen.

  // Recompute page thumbnails and metadata whenever underlying pdfBytes changes
  useEffect(() => {
    if (!pdfBytes) return;
    let active = true;
    extractPdfMetadataAndThumbnails(pdfBytes)
      .then((meta) => {
        if (active) {
          setPagesMeta(meta);
          setCurrentPageIndex((prev) =>
            Math.max(0, Math.min(prev, Math.max(0, meta.length - 1)))
          );
        }
      })
      .catch((err) => {
        console.error('Errore lettura pagine PDF:', err);
      });
    return () => {
      active = false;
    };
  }, [pdfBytes]);

  const recordUndoSnapshot = useCallback(() => {
    const cur = stateRef.current;
    if (!cur.pdfBytes) return;
    setUndoStack((prev) => [
      ...prev.slice(-24),
      {
        pdfBytes: cur.pdfBytes!,
        annotations: cur.annotations,
        currentPageIndex: cur.currentPageIndex,
      },
    ]);
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      const cur = stateRef.current;
      if (cur.pdfBytes) {
        setRedoStack((r) => [
          ...r,
          {
            pdfBytes: cur.pdfBytes!,
            annotations: cur.annotations,
            currentPageIndex: cur.currentPageIndex,
          },
        ]);
      }
      setPdfBytes(last.pdfBytes);
      setAnnotations(last.annotations);
      setCurrentPageIndex(last.currentPageIndex);
      setSelectedIds([]);
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      const cur = stateRef.current;
      if (cur.pdfBytes) {
        setUndoStack((u) => [
          ...u,
          {
            pdfBytes: cur.pdfBytes!,
            annotations: cur.annotations,
            currentPageIndex: cur.currentPageIndex,
          },
        ]);
      }
      setPdfBytes(next.pdfBytes);
      setAnnotations(next.annotations);
      setCurrentPageIndex(next.currentPageIndex);
      setSelectedIds([]);
      return prev.slice(0, -1);
    });
  }, []);

  const selectedAnns = useMemo(() => {
    const idSet = new Set(selectedIds);
    return annotations.filter((a) => idSet.has(a.id));
  }, [annotations, selectedIds]);

  const currentPageMeta = pagesMeta[currentPageIndex] || null;
  const currentPageAspect = currentPageMeta
    ? currentPageMeta.heightPt / Math.max(1, currentPageMeta.widthPt)
    : 1.414;

  const handleAddAnnotation = useCallback(
    (ann: PdfAnnotation) => {
      recordUndoSnapshot();
      setAnnotations((prev) => [...prev, ann]);
    },
    [recordUndoSnapshot]
  );

  const handleUpdateAnnotation = useCallback(
    (ann: PdfAnnotation, pushHistory = false) => {
      if (pushHistory) {
        recordUndoSnapshot();
      }
      setAnnotations((prev) => prev.map((a) => (a.id === ann.id ? ann : a)));
    },
    [recordUndoSnapshot]
  );

  const handleUpdateAnnotations = useCallback(
    (nextAnns: PdfAnnotation[], pushHistory = false) => {
      if (nextAnns.length === 0) return;
      if (pushHistory) {
        recordUndoSnapshot();
      }
      const map = new Map(nextAnns.map((a) => [a.id, a]));
      setAnnotations((prev) => prev.map((a) => map.get(a.id) ?? a));
    },
    [recordUndoSnapshot]
  );

  const handleDeleteIds = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const targetSet = new Set(ids);
      const targets = stateRef.current.annotations.filter((a) => targetSet.has(a.id));
      const removableIds = new Set(targets.filter((a) => !a.locked).map((a) => a.id));
      if (removableIds.size === 0) {
        pushToast('Elemento bloccato', 'Sblocca l’elemento prima di eliminarlo.', 'warning');
        return;
      }
      recordUndoSnapshot();
      setAnnotations((prev) => prev.filter((a) => !removableIds.has(a.id)));
      setSelectedIds((prev) => prev.filter((id) => !removableIds.has(id)));
    },
    [recordUndoSnapshot, pushToast]
  );

  const handleCopySelected = useCallback(() => {
    if (selectedAnns.length === 0) return;
    setClipboard(selectedAnns.map((a) => ({ ...a })));
    pushToast(
      'Copiato',
      selectedAnns.length === 1
        ? 'Elemento copiato negli appunti.'
        : `${selectedAnns.length} elementi copiati negli appunti.`,
      'info'
    );
  }, [selectedAnns, pushToast]);

  const cloneWithOffset = useCallback(
    (items: PdfAnnotation[], targetPageIndex: number): PdfAnnotation[] => {
      const groupMap = new Map<string, string>();
      const stamp = Date.now();
      return items.map((ann, idx) => {
        let nextGroupId = ann.groupId;
        if (ann.groupId) {
          if (!groupMap.has(ann.groupId)) {
            groupMap.set(ann.groupId, `grp-${stamp}-${idx}`);
          }
          nextGroupId = groupMap.get(ann.groupId);
        }
        const shifted = moveAnnotationUniversal(
          {
            ...ann,
            id: `${ann.id}-copy-${stamp}-${idx}`,
            pageIndex: targetPageIndex,
            locked: false,
            groupId: nextGroupId,
          },
          0.03,
          0.03,
          true,
          currentPageAspect
        );
        return shifted;
      });
    },
    [currentPageAspect]
  );

  const handlePasteClipboard = useCallback(() => {
    if (clipboard.length === 0) return;
    recordUndoSnapshot();
    const cloned = cloneWithOffset(clipboard, currentPageIndex);
    setAnnotations((prev) => [...prev, ...cloned]);
    setSelectedIds(cloned.map((c) => c.id));
    setActiveTool('select');
  }, [clipboard, currentPageIndex, recordUndoSnapshot, cloneWithOffset]);

  const handleDuplicateSelected = useCallback(() => {
    if (selectedAnns.length === 0) return;
    recordUndoSnapshot();
    const cloned = cloneWithOffset(selectedAnns, currentPageIndex);
    setAnnotations((prev) => [...prev, ...cloned]);
    setSelectedIds(cloned.map((c) => c.id));
  }, [selectedAnns, currentPageIndex, recordUndoSnapshot, cloneWithOffset]);

  const handleAlignSelected = useCallback(
    (mode: AlignMode) => {
      if (selectedIds.length < 2) return;
      recordUndoSnapshot();
      setAnnotations((prev) => alignAnnotations(prev, selectedIds, mode, currentPageAspect));
    },
    [selectedIds, currentPageAspect, recordUndoSnapshot]
  );

  const handleDistributeSelected = useCallback(
    (axis: DistributeAxis) => {
      if (selectedIds.length < 3) return;
      recordUndoSnapshot();
      setAnnotations((prev) =>
        distributeAnnotations(prev, selectedIds, axis, currentPageAspect)
      );
    },
    [selectedIds, currentPageAspect, recordUndoSnapshot]
  );

  const handleToggleGroupSelected = useCallback(() => {
    if (selectedAnns.length < 2) return;
    recordUndoSnapshot();
    const firstGroup = selectedAnns[0].groupId;
    const allSameGroup =
      Boolean(firstGroup) && selectedAnns.every((a) => a.groupId === firstGroup);
    const idSet = new Set(selectedIds);
    const nextGroupId = allSameGroup ? undefined : `grp-${Date.now()}`;
    setAnnotations((prev) =>
      prev.map((a) => (idSet.has(a.id) ? { ...a, groupId: nextGroupId } : a))
    );
  }, [selectedAnns, selectedIds, recordUndoSnapshot]);

  const handleRotateSelectedByPresets = useCallback(
    (deg: number) => {
      const unlocked = selectedAnns.filter((a) => !a.locked);
      if (unlocked.length === 0) return;
      recordUndoSnapshot();
      if (unlocked.length === 1) {
        const target = unlocked[0];
        setAnnotations((prev) =>
          prev.map((a) => (a.id === target.id ? { ...a, rotation: deg } : a))
        );
        return;
      }
      const groupBounds = getSelectionGroupBounds(unlocked, currentPageAspect);
      if (!groupBounds) return;
      const rotated = rotateGroupAnnotations(
        unlocked,
        { x: groupBounds.cx, y: groupBounds.cy },
        deg,
        currentPageAspect
      );
      const map = new Map(rotated.map((a) => [a.id, a]));
      setAnnotations((prev) => prev.map((a) => map.get(a.id) ?? a));
    },
    [selectedAnns, currentPageAspect, recordUndoSnapshot]
  );

  const handleScaleSelected = useCallback(
    (factor: number) => {
      const unlocked = selectedAnns.filter((a) => !a.locked);
      if (unlocked.length === 0) return;
      recordUndoSnapshot();
      const scaled = unlocked.map((a) =>
        scaleAnnotationUniformly(a, factor, constrainToPage, currentPageAspect)
      );
      const map = new Map(scaled.map((a) => [a.id, a]));
      setAnnotations((prev) => prev.map((a) => map.get(a.id) ?? a));
    },
    [selectedAnns, constrainToPage, currentPageAspect, recordUndoSnapshot]
  );

  const handleInsertTextBox = useCallback(() => {
    if (!stateRef.current.pdfBytes) return;
    recordUndoSnapshot();
    const existingOnPage = stateRef.current.annotations.filter(
      (a) => a.pageIndex === stateRef.current.currentPageIndex && a.kind === 'text'
    ).length;
    const offset = (existingOnPage % 5) * 0.03;
    const width = 0.34;
    const height = 0.07;
    const id = `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newText: TextAnnotation = {
      id,
      pageIndex: stateRef.current.currentPageIndex,
      kind: 'text',
      x: clamp01(0.5 - width / 2 + offset),
      y: clamp01(0.32 + offset),
      width,
      height,
      text: 'Scrivi qui',
      fontSize: toolSettings.fontSize,
      fontFamily: toolSettings.fontFamily,
      color: toolSettings.color,
      bold: false,
      italic: false,
      fitToBox: false,
    };
    setAnnotations((prev) => [...prev, newText]);
    setSelectedIds([id]);
    setAutoEditTextId(id);
    setActiveTool('select');
    setHighlightPopupOpen(false);
    setShapesPopupOpen(false);
  }, [recordUndoSnapshot, toolSettings.color, toolSettings.fontFamily, toolSettings.fontSize]);

  const handleReorderZ = useCallback(
    (ids: string[], action: ZOrderAction) => {
      if (ids.length === 0) return;
      recordUndoSnapshot();
      setAnnotations((prev) => reorderAnnotationZ(prev, ids, action));
    },
    [recordUndoSnapshot]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingField =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (isEditingField) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        if (isEditingField) return;
        e.preventDefault();
        handleRedo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c' && !isEditingField) {
        if (selectedIds.length > 0) {
          e.preventDefault();
          handleCopySelected();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v' && !isEditingField) {
        if (clipboard.length > 0) {
          e.preventDefault();
          handlePasteClipboard();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && !isEditingField) {
        if (selectedIds.length > 0) {
          e.preventDefault();
          handleDuplicateSelected();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g' && !isEditingField) {
        if (selectedIds.length >= 2) {
          e.preventDefault();
          handleToggleGroupSelected();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (isEditingField) return;
        setSelectedIds([]);
        setActiveTool('select');
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && !isEditingField && selectedIds.length > 0) {
        e.preventDefault();
        handleDeleteIds(selectedIds);
        return;
      }

      if (
        !isEditingField &&
        selectedIds.length > 0 &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 0.015 : 0.0025;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const idSet = new Set(selectedIds);
        const unlocked = stateRef.current.annotations.filter(
          (a) => idSet.has(a.id) && !a.locked
        );
        if (unlocked.length === 0) return;
        recordUndoSnapshot();
        const movedMap = new Map(
          unlocked.map((a) => [
            a.id,
            moveAnnotationUniversal(a, dx, dy, constrainToPage, currentPageAspect),
          ])
        );
        setAnnotations((prev) => prev.map((a) => movedMap.get(a.id) ?? a));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    selectedIds,
    clipboard.length,
    constrainToPage,
    currentPageAspect,
    recordUndoSnapshot,
    handleCopySelected,
    handlePasteClipboard,
    handleDuplicateSelected,
    handleToggleGroupSelected,
    handleDeleteIds,
  ]);

  const scheduleOpenHighlightPopup = useCallback(() => {
    if (highlightHoverCloseTimerRef.current) {
      window.clearTimeout(highlightHoverCloseTimerRef.current);
      highlightHoverCloseTimerRef.current = null;
    }
    if (highlightHoverOpenTimerRef.current) {
      window.clearTimeout(highlightHoverOpenTimerRef.current);
    }
    highlightHoverOpenTimerRef.current = window.setTimeout(() => {
      setHighlightPopupOpen(true);
    }, 150);
  }, []);

  const scheduleCloseHighlightPopup = useCallback(() => {
    if (highlightHoverOpenTimerRef.current) {
      window.clearTimeout(highlightHoverOpenTimerRef.current);
      highlightHoverOpenTimerRef.current = null;
    }
    if (highlightHoverCloseTimerRef.current) {
      window.clearTimeout(highlightHoverCloseTimerRef.current);
    }
    highlightHoverCloseTimerRef.current = window.setTimeout(() => {
      setHighlightPopupOpen(false);
    }, 240);
  }, []);

  const loadPdfFile = async (file: File, mode: 'open' | 'merge') => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      pushToast('Formato non supportato', 'Seleziona un file PDF valido (.pdf).', 'warning');
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const incoming = new Uint8Array(buf);

      if (mode === 'merge' && pdfBytes) {
        recordUndoSnapshot();
        const { bytes: merged, addedCount } = await mergePdfBytes(pdfBytes, incoming);
        setPdfBytes(merged);
        pushToast(
          'Pagine aggiunte',
          `Unite ${addedCount} ${addedCount === 1 ? 'pagina' : 'pagine'} da ${file.name}.`,
          'success'
        );
      } else {
        recordUndoSnapshot();
        setPdfBytes(incoming);
        setDocName(file.name);
        setAnnotations([]);
        setSelectedIds([]);
        setCurrentPageIndex(0);
        pushToast('PDF caricato', `${file.name} è pronto per la modifica.`, 'success');
      }
    } catch {
      pushToast(
        'Non riesco ad aprire il file',
        'Il PDF potrebbe essere protetto da password o danneggiato.',
        'warning'
      );
    }
  };

  const handleImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      pushToast('Formato non supportato', 'Carica un file immagine valido.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) return;
      const img = new Image();
      img.onload = () => {
        const w = Math.max(1, img.naturalWidth);
        const h = Math.max(1, img.naturalHeight);
        const ratio = w / h;
        let finalUrl = rawUrl;
        const isNativePdfImg =
          rawUrl.startsWith('data:image/png') ||
          rawUrl.startsWith('data:image/jpeg') ||
          rawUrl.startsWith('data:image/jpg');
        if (!isNativePdfImg) {
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            finalUrl = canvas.toDataURL('image/png');
          }
        }
        const label = file.name.replace(/\.[^.]+$/, '') || 'Immagine';
        if (stateRef.current.pdfBytes) {
          recordUndoSnapshot();
          const imgWidth = 0.34;
          const imgHeight = Math.min(0.45, Math.max(0.08, (imgWidth / ratio) / currentPageAspect));
          const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const imgAnn: ImageAnnotation = {
            id,
            pageIndex: stateRef.current.currentPageIndex,
            kind: 'image',
            x: clamp01(0.5 - imgWidth / 2),
            y: clamp01(0.5 - imgHeight / 2),
            width: imgWidth,
            height: imgHeight,
            dataUrl: finalUrl,
            label,
            opacity: 1,
          };
          setAnnotations((prev) => [...prev, imgAnn]);
          setSelectedIds([id]);
          setActiveTool('select');
          pushToast(
            'Immagine aggiunta',
            'Puoi spostarla, ingrandirla o ruotarla liberamente.',
            'success'
          );
        } else {
          setPendingImage({
            dataUrl: finalUrl,
            label,
            aspectRatio: ratio,
          });
          setActiveTool('image');
        }
      };
      img.onerror = () => {
        pushToast('Immagine non leggibile', 'Prova con un file PNG o JPG.', 'warning');
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleNewBlankDoc = async () => {
    recordUndoSnapshot();
    const blank = await createBlankPdfBytes();
    setPdfBytes(blank);
    setDocName('Documento vuoto');
    setAnnotations([]);
    setSelectedIds([]);
    setCurrentPageIndex(0);
    pushToast('Foglio bianco pronto', 'Inizia pure a scrivere o disegnare.', 'info');
  };

  const handleRotatePage = async (pageIdx: number, delta: number) => {
    if (!pdfBytes) return;
    recordUndoSnapshot();
    const next = await rotatePdfPage(pdfBytes, pageIdx, delta);
    setPdfBytes(next);
    pushToast('Pagina ruotata', `Pagina ${pageIdx + 1} ruotata di ${delta > 0 ? '+' : ''}${delta}°.`, 'info');
  };

  const handleDuplicatePage = async (pageIdx: number) => {
    if (!pdfBytes) return;
    recordUndoSnapshot();
    const next = await duplicatePdfPage(pdfBytes, pageIdx);
    setPdfBytes(next);
    setAnnotations((prev) =>
      remapAnnotationsAfterPageAction(prev, { type: 'duplicate', index: pageIdx })
    );
    setCurrentPageIndex(pageIdx + 1);
    pushToast('Pagina duplicata', `Creata copia dopo pagina ${pageIdx + 1}.`, 'info');
  };

  const handleInsertBlankPage = async (afterIdx: number) => {
    if (!pdfBytes) return;
    recordUndoSnapshot();
    const next = await insertBlankPdfPage(pdfBytes, afterIdx);
    setPdfBytes(next);
    setAnnotations((prev) =>
      remapAnnotationsAfterPageAction(prev, { type: 'insertAfter', index: afterIdx })
    );
    setCurrentPageIndex(afterIdx + 1);
    pushToast('Pagina inserita', `Nuova pagina aggiunta alla posizione ${afterIdx + 2}.`, 'info');
  };

  const handleDeletePage = async (pageIdx: number) => {
    if (!pdfBytes || pagesMeta.length <= 1) return;
    recordUndoSnapshot();
    const next = await deletePdfPage(pdfBytes, pageIdx);
    setPdfBytes(next);
    setAnnotations((prev) =>
      remapAnnotationsAfterPageAction(prev, { type: 'delete', index: pageIdx })
    );
    setSelectedIds([]);
    setCurrentPageIndex((prev) => Math.max(0, Math.min(prev, pagesMeta.length - 2)));
    pushToast('Pagina eliminata', `Rimossa la pagina ${pageIdx + 1}.`, 'info');
  };

  const handleMovePage = async (fromIdx: number, toIdx: number) => {
    if (!pdfBytes || toIdx < 0 || toIdx >= pagesMeta.length || fromIdx === toIdx) return;
    recordUndoSnapshot();
    const next = await movePdfPage(pdfBytes, fromIdx, toIdx);
    setPdfBytes(next);
    setAnnotations((prev) =>
      remapAnnotationsAfterPageAction(prev, {
        type: 'move',
        fromIndex: fromIdx,
        toIndex: toIdx,
      })
    );
    setCurrentPageIndex(toIdx);
  };

  const handleExportPdf = async () => {
    if (!pdfBytes || exporting) return;
    setExporting(true);
    try {
      const outBytes = await exportAnnotatedPdf(pdfBytes, annotations, {
        addPageNumbers,
      });
      const blobCopy = new Uint8Array(outBytes);
      const blob = new Blob([blobCopy], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const baseName =
        docName === 'Documento vuoto'
          ? 'documento'
          : docName.replace(/\.pdf$/i, '') || 'documento';
      const outName = `${baseName}_modificato.pdf`;
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      pushToast(
        'Il tuo PDF è pronto!',
        `Salvato come ${outName}.`,
        'success'
      );
    } catch {
      pushToast(
        'Salvataggio non riuscito',
        'Riprova tra un momento o controlla che il file non sia protetto.',
        'warning'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleApplySignature = (
    sig: SavedSignature,
    options?: { saveToLibrary?: boolean }
  ) => {
    if (hasUltraLight && options?.saveToLibrary !== false) {
      setSavedSignatures((prev) => {
        const deduped = prev.filter((s) => s.id !== sig.id);
        return [sig, ...deduped].slice(0, MAX_PREMIUM_SIGNATURES);
      });
    }
    setActiveSignature(sig);
    if (stateRef.current.pdfBytes) {
      recordUndoSnapshot();
      const width = 0.26;
      const height = 0.1;
      const id = `sig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const sigAnn: SignatureAnnotation = {
        id,
        pageIndex: stateRef.current.currentPageIndex,
        kind: 'signature',
        x: clamp01(0.5 - width / 2),
        y: clamp01(0.52 - height / 2),
        width,
        height,
        dataUrl: sig.dataUrl,
        label: sig.label,
      };
      setAnnotations((prev) => [...prev, sigAnn]);
      setSelectedIds([id]);
      setActiveTool('select');
      pushToast(
        'Firma aggiunta',
        'Puoi spostarla, ingrandirla o ruotarla liberamente.',
        'success'
      );
    }
  };

  // Close save split menu on outside click or Escape
  useEffect(() => {
    if (!saveMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (gateFeature) return;
      const target = e.target as Node | null;
      if (!target) return;
      if (saveMenuPanelRef.current?.contains(target)) return;
      if (saveMenuBtnRef.current?.contains(target)) return;
      setSaveMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (gateFeature) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        setSaveMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [saveMenuOpen, gateFeature]);

  const handleSelectTheme = useCallback(
    (nextTheme: EditorThemeId) => {
      if (nextTheme !== 'light' && nextTheme !== 'dark' && !hasUltraLight) {
        setGateFeature('themes');
        return;
      }
      setEditorPrefs((prev) => ({
        ...prev,
        theme: nextTheme,
        updatedAt: Date.now(),
      }));
    },
    [hasUltraLight]
  );

  const handleSelectAccentColor = useCallback(
    (hex: string) => {
      if (!hasUltraLight) {
        setGateFeature('themes');
        return;
      }
      setEditorPrefs((prev) => ({
        ...prev,
        accentColor: sanitizeHexColor(hex, DEFAULT_ACCENT_HEX),
        updatedAt: Date.now(),
      }));
    },
    [hasUltraLight]
  );

  const handleForceSyncPreferences = useCallback(() => {
    if (!hasUltraLight) {
      setGateFeature('preferences_sync');
      return;
    }
    const snapshot: EditorPreferences = {
      ...editorPrefs,
      defaultFontSize: toolSettings.fontSize,
      defaultConstrainToPage: constrainToPage,
      defaultSnapEnabled: snapEnabled,
      updatedAt: Date.now(),
    };
    setEditorPrefs(snapshot);
    if (!user) {
      pushToast(
        'Preferenze salvate qui',
        'Accedi al tuo account per sincronizzarle anche su altri dispositivi.',
        'info'
      );
      return;
    }
    setPrefsSyncStatus('saving');
    void saveEditorPreferences(snapshot).then((ok) => {
      if (ok) {
        lastSyncedUpdatedAtRef.current = snapshot.updatedAt;
        setPrefsSyncStatus('synced');
        pushToast(
          'Preferenze sincronizzate',
          'Tema, colore d’accento e timbri sono aggiornati sul tuo account.',
          'success'
        );
      } else {
        setPrefsSyncStatus('error');
        pushToast(
          'Sincronizzazione non riuscita',
          'Le preferenze restano comunque salvate in questo browser.',
          'warning'
        );
      }
    });
  }, [
    hasUltraLight,
    editorPrefs,
    toolSettings.fontSize,
    constrainToPage,
    snapEnabled,
    user,
    saveEditorPreferences,
    pushToast,
  ]);

  const handleApplyStamp = useCallback(
    (stamp: Omit<CustomStampConfig, 'createdAtMs'>) => {
      if (!hasUltraLight) {
        setGateFeature('stamps');
        return;
      }
      if (!stateRef.current.pdfBytes) {
        pushToast(
          'Apri prima un documento',
          'Carica un PDF o crea un foglio bianco per apporre un timbro.',
          'warning'
        );
        return;
      }
      const { dataUrl, aspectRatio } = renderStampToPngDataUrl(stamp);
      recordUndoSnapshot();
      const width = stamp.shape === 'circle' ? 0.2 : 0.28;
      const height = Math.min(0.28, Math.max(0.07, width / Math.max(0.2, aspectRatio) / currentPageAspect));
      const id = `stp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const stampAnn: ImageAnnotation = {
        id,
        pageIndex: stateRef.current.currentPageIndex,
        kind: 'image',
        x: clamp01(0.5 - width / 2),
        y: clamp01(0.45 - height / 2),
        width,
        height,
        dataUrl,
        label: `Timbro: ${stamp.text}`,
        opacity: 0.94,
      };
      setAnnotations((prev) => [...prev, stampAnn]);
      setSelectedIds([id]);
      setActiveTool('select');
      pushToast(
        'Timbro applicato',
        'Puoi spostarlo, ridimensionarlo o ruotarlo sulla pagina.',
        'success'
      );
    },
    [hasUltraLight, currentPageAspect, recordUndoSnapshot, pushToast]
  );

  const handleSaveCustomStamp = useCallback(
    (stamp: Omit<CustomStampConfig, 'id' | 'createdAtMs'>) => {
      if (!hasUltraLight) {
        setGateFeature('stamps');
        return;
      }
      const nextStamp: CustomStampConfig = {
        ...stamp,
        id: `cst-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        createdAtMs: Date.now(),
      };
      setEditorPrefs((prev) => ({
        ...prev,
        customStamps: [nextStamp, ...prev.customStamps].slice(0, MAX_CUSTOM_STAMPS),
        updatedAt: Date.now(),
      }));
      pushToast('Timbro salvato', `«${nextStamp.text}» è pronto nella tua libreria.`, 'success');
    },
    [hasUltraLight, pushToast]
  );

  const handleDeleteCustomStamp = useCallback((id: string) => {
    setEditorPrefs((prev) => ({
      ...prev,
      customStamps: prev.customStamps.filter((s) => s.id !== id),
      updatedAt: Date.now(),
    }));
  }, []);

  const handleOpenBuiltInTemplate = useCallback(
    async (kind: BuiltInTemplateKind) => {
      if (!hasUltraLight) {
        setGateFeature('templates');
        return;
      }
      try {
        const { bytes, filename } = await generateBuiltInTemplatePdf(kind);
        recordUndoSnapshot();
        setPdfBytes(bytes);
        setDocName(filename);
        setAnnotations([]);
        setSelectedIds([]);
        setCurrentPageIndex(0);
        pushToast('Modello pronto', `${filename} aperto e pronto da personalizzare.`, 'success');
      } catch {
        pushToast(
          'Errore creazione modello',
          'Non riesco a generare il modello in questo momento.',
          'warning'
        );
      }
    },
    [hasUltraLight, recordUndoSnapshot, pushToast]
  );

  const handleSaveCurrentAsTemplate = useCallback(
    (name: string) => {
      if (!hasUltraLight) {
        setGateFeature('templates');
        return;
      }
      const cur = stateRef.current;
      if (!cur.pdfBytes) {
        pushToast('Nessun documento aperto', 'Apri o crea un PDF prima di salvarlo.', 'warning');
        return;
      }
      if (customTemplates.length >= MAX_CUSTOM_TEMPLATES) {
        pushToast(
          'Limite modelli raggiunto',
          `Puoi salvare fino a ${MAX_CUSTOM_TEMPLATES} modelli locali. Eliminane uno per aggiungerne altri.`,
          'warning'
        );
        return;
      }
      if (cur.pdfBytes.byteLength > MAX_LOCAL_TEMPLATE_BYTES) {
        pushToast(
          'Documento troppo grande',
          'I modelli locali supportano file fino a circa 2 MB per non riempire il browser.',
          'warning'
        );
        return;
      }
      try {
        const tpl: SavedCustomTemplate = {
          id: `tpl-${Date.now()}`,
          name: name.trim().slice(0, 40) || 'Modello personale',
          createdAtMs: Date.now(),
          pdfBase64: uint8ToBase64(cur.pdfBytes),
          annotationsJson: JSON.stringify(cur.annotations),
        };
        setCustomTemplates((prev) => [tpl, ...prev].slice(0, MAX_CUSTOM_TEMPLATES));
        pushToast('Modello salvato', `«${tpl.name}» salvato in questo browser.`, 'success');
      } catch {
        pushToast(
          'Salvataggio modello non riuscito',
          'Spazio di archiviazione locale insufficiente.',
          'warning'
        );
      }
    },
    [hasUltraLight, customTemplates.length, pushToast]
  );

  const handleOpenCustomTemplate = useCallback(
    (tpl: SavedCustomTemplate) => {
      if (!hasUltraLight) {
        setGateFeature('templates');
        return;
      }
      if (!tpl.pdfBase64) return;
      try {
        const bytes = base64ToUint8(tpl.pdfBase64);
        let parsedAnns: PdfAnnotation[] = [];
        if (tpl.annotationsJson) {
          const raw = JSON.parse(tpl.annotationsJson);
          if (Array.isArray(raw)) parsedAnns = raw as PdfAnnotation[];
        }
        recordUndoSnapshot();
        setPdfBytes(bytes);
        setDocName(`${tpl.name}.pdf`);
        setAnnotations(parsedAnns);
        setSelectedIds([]);
        setCurrentPageIndex(0);
        pushToast('Modello aperto', `«${tpl.name}» caricato nell’editor.`, 'success');
      } catch {
        pushToast(
          'Impossibile aprire il modello',
          'Il modello locale sembra danneggiato.',
          'warning'
        );
      }
    },
    [hasUltraLight, recordUndoSnapshot, pushToast]
  );

  const handleDeleteCustomTemplate = useCallback((id: string) => {
    setCustomTemplates((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleSelectBrightTool = useCallback(
    (tool: BrightFeatureId) => {
      if (!hasBright) {
        setGateFeature(tool);
        return;
      }
      setThemePopoverOpen(false);
      setSaveMenuOpen(false);
      setStampsPopupOpen(false);
      setActiveLuminousTool(null);
      setActiveBrightTool(tool);
    },
    [hasBright]
  );

  const handleSelectLuminousTool = useCallback(
    (tool: LuminousFeatureId) => {
      if (!hasLuminous) {
        setGateFeature(tool);
        return;
      }
      setThemePopoverOpen(false);
      setSaveMenuOpen(false);
      setStampsPopupOpen(false);
      setActiveBrightTool(null);
      setActiveLuminousTool(tool);
    },
    [hasLuminous]
  );

  const handleSaveAutomationWorkflow = useCallback(
    (name: string, steps: AutomationStep[]) => {
      if (!hasLuminous) {
        setGateFeature('automations');
        return;
      }
      const nextWf: SavedAutomationWorkflow = {
        id: `auto-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: name.trim().slice(0, 40) || 'Flusso personalizzato',
        createdAtMs: Date.now(),
        steps: steps.map((s) => ({ ...s })),
      };
      setEditorPrefs((prev) => ({
        ...prev,
        customAutomations: [nextWf, ...(prev.customAutomations ?? [])].slice(
          0,
          MAX_CUSTOM_AUTOMATIONS
        ),
        updatedAt: Date.now(),
      }));
      pushToast('Flusso salvato', `«${nextWf.name}» aggiunto ai tuoi flussi rapidi.`, 'success');
    },
    [hasLuminous, pushToast]
  );

  const handleDeleteAutomationWorkflow = useCallback((id: string) => {
    setEditorPrefs((prev) => ({
      ...prev,
      customAutomations: (prev.customAutomations ?? []).filter((wf) => wf.id !== id),
      updatedAt: Date.now(),
    }));
  }, []);

  const handleApplyBrightPdf = useCallback(
    (nextBytes: Uint8Array, nextName?: string) => {
      recordUndoSnapshot();
      setPdfBytes(nextBytes);
      if (nextName) {
        setDocName(nextName);
        setAnnotations([]);
        setSelectedIds([]);
        setCurrentPageIndex(0);
      }
    },
    [recordUndoSnapshot]
  );

  const handleOpenGeneratedPdf = useCallback(
    (nextBytes: Uint8Array, name: string) => {
      recordUndoSnapshot();
      setPdfBytes(nextBytes);
      setDocName(name);
      setAnnotations([]);
      setSelectedIds([]);
      setCurrentPageIndex(0);
    },
    [recordUndoSnapshot]
  );

  const accentRgb = useMemo(() => getToolAccentRgb(activeTool), [activeTool]);

  return (
    <div
      onDragOver={(e) => {
        if (route === 'store') return;
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (route === 'store') return;
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDraggingFile(false);
      }}
      onDrop={(e) => {
        if (route === 'store') return;
        e.preventDefault();
        setIsDraggingFile(false);
        const file = e.dataTransfer.files?.[0];
        if (!file) return;
        if (file.type.startsWith('image/')) handleImageFile(file);
        else void loadPdfFile(file, 'open');
      }}
      className="relative w-full h-full overflow-hidden bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-50"
    >
      {/* Hidden native file inputs */}
      <input
        ref={openInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadPdfFile(f, 'open');
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={mergeInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadPdfFile(f, 'merge');
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImageFile(f);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Optical SVG displacement filters for authentic Liquid Glass refraction */}
      <LiquidGlassFilters />

      {/* Ambient Optical Mesh Canvas underneath all Liquid Glass panels */}
      <AmbientBackdrop
        isDark={isDark}
        theme={effectiveTheme}
        accentRgb={accentRgb}
        sampleProviderRef={sampleProviderRef}
      />

      {route === 'store' ? (
        <StorePage
          isDark={isDark}
          hasOpenPdf={Boolean(pdfBytes)}
          onToggleDark={toggleLightDark}
          onNavigateEditor={() => navigateTo('editor')}
          sampleProviderRef={sampleProviderRef}
          focusAccountSignal={focusAccountSignal}
        />
      ) : (
        <>
      {/* Top Floating Navigation Bar (3-zone contract) */}
      <header className="fixed top-2.5 left-2.5 right-2.5 sm:left-3 sm:right-3 md:top-3.5 md:left-4 md:right-4 z-30 pointer-events-none">
        <LiquidGlass
          sampleProviderRef={sampleProviderRef}
          className="pointer-events-auto mx-auto max-w-[1440px] rounded-[18px] px-3 sm:px-4 py-2 flex items-center justify-between gap-2 sm:gap-4 md:gap-6 shadow-lg shadow-black/5"
        >
          {/* Zone 1: Single-element Brand Wordmark */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <a
              href="#top"
              aria-label="PDF Editor Veloce — Torna in alto"
              onClick={(e) => e.preventDefault()}
              className="flex items-center gap-2 text-sm sm:text-[15px] font-display font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
            >
              <span className="w-7 h-7 rounded-[9px] bg-[#0066e0] text-white flex items-center justify-center shrink-0 shadow-xs" aria-hidden="true">
                <FileText className="w-4 h-4" />
              </span>
              <span className="hidden sm:inline">PDF Editor Veloce</span>
              <span className="sm:hidden font-bold">Veloce</span>
            </a>
            <span className="h-4 w-px bg-slate-900/15 dark:bg-white/15 hidden md:inline-block" aria-hidden="true" />
          </div>

          {/* Zone 2: Clean single-line utility links */}
          <nav
            aria-label="Azioni documento e strumenti"
            className="flex items-center gap-1 sm:gap-1.5 md:gap-2 text-xs sm:text-[13px] font-semibold text-slate-700 dark:text-slate-200"
          >
            <button
              type="button"
              aria-label="Apri PDF"
              onClick={() => openInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#0066e0] dark:text-blue-400" />
              <span className="hidden sm:inline">Apri PDF</span>
            </button>

            <button
              type="button"
              onClick={handleNewBlankDoc}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
            >
              <FilePlus className="w-3.5 h-3.5" />
              <span>Foglio bianco</span>
            </button>

            <button
              ref={toolsBtnRef}
              type="button"
              data-testid="nav-tools-btn"
              aria-expanded={toolsMenuOpen}
              aria-haspopup="menu"
              onClick={() => {
                setThemePopoverOpen(false);
                setSaveMenuOpen(false);
                setStampsPopupOpen(false);
                setHighlightPopupOpen(false);
                setShapesPopupOpen(false);
                setToolsMenuOpen((v) => !v);
              }}
              aria-label="Strumenti PDF"
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                toolsMenuOpen
                  ? 'bg-slate-900/[0.08] dark:bg-white/[0.12] text-slate-900 dark:text-white'
                  : 'hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] text-slate-700 dark:text-slate-200'
              }`}
            >
              <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Strumenti</span>
              <ChevronDown
                className={`hidden sm:inline w-3 h-3 opacity-70 transition-transform ${
                  toolsMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {pdfBytes && (
              <button
                type="button"
                onClick={() => setMobileSheet((s) => (s === 'layers' ? null : 'layers'))}
                aria-label="Pagine ed elementi"
                className={`lg:hidden inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl transition-colors shrink-0 ${
                  mobileSheet === 'layers'
                    ? 'bg-[#0066e0] text-white'
                    : 'hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
                }`}
              >
                <Layers className="w-4 h-4" />
              </button>
            )}

            {pdfBytes && (
              <button
                type="button"
                onClick={() => setMobileSheet((s) => (s === 'inspector' ? null : 'inspector'))}
                aria-label="Opzioni"
                className={`lg:hidden inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl transition-colors shrink-0 ${
                  mobileSheet === 'inspector'
                    ? 'bg-[#0066e0] text-white'
                    : 'hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            )}

            <a
              href="/store"
              data-testid="nav-premium-link"
              aria-label="Store Premium"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('store');
              }}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold text-[#0066e0] dark:text-blue-400 bg-[#0066e0]/[0.08] dark:bg-blue-400/[0.12] hover:bg-[#0066e0]/[0.14] dark:hover:bg-blue-400/[0.18] transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Premium</span>
            </a>
          </nav>

          {/* Zone 3: User Status Pill + Theme Toggle + Primary CTA */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {user ? (
              <div
                data-testid="nav-account-link"
                onClick={() => navigateTo('store', { focusAccount: true })}
                aria-label={`Account (${user.email ?? 'utente'})`}
                className="cursor-pointer flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-full bg-slate-900/[0.05] dark:bg-white/[0.08] border border-slate-900/10 dark:border-white/12 hover:border-[#0066e0] transition-colors min-h-[36px]"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 hidden md:inline max-w-[120px] truncate">
                  {user.email}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#0066e0]/12 text-[#0066e0] dark:bg-blue-400/20 dark:text-blue-300 text-[11px] font-bold uppercase">
                  {profile.plan === 'free' ? 'Gratuito' : profile.plan === 'ultra_light' ? 'Ultra Light' : profile.plan === 'bright' ? 'Bright' : 'Luminous'}
                </span>
              </div>
            ) : (
              <button
                type="button"
                data-testid="nav-account-link"
                onClick={() => navigateTo('store', { focusAccount: true })}
                aria-label="Accedi"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/[0.11] dark:hover:bg-white/[0.14] text-slate-800 dark:text-slate-100 transition-colors min-h-[36px]"
              >
                <User className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Accedi</span>
              </button>
            )}

            <button
              ref={themeBtnRef}
              type="button"
              data-testid="nav-theme-btn"
              aria-expanded={themePopoverOpen}
              aria-haspopup="dialog"
              onClick={() => {
                setSaveMenuOpen(false);
                setToolsMenuOpen(false);
                setStampsPopupOpen(false);
                setHighlightPopupOpen(false);
                setShapesPopupOpen(false);
                setThemePopoverOpen((v) => !v);
              }}
              aria-label="Tema e colore interfaccia"
              className={`p-2 rounded-xl transition-colors text-slate-700 dark:text-slate-200 min-h-[36px] min-w-[36px] flex items-center justify-center ${
                themePopoverOpen
                  ? 'bg-slate-900/[0.09] dark:bg-white/[0.14]'
                  : 'hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.09]'
              }`}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="relative shrink-0">
              {pdfBytes ? (
                <div className="inline-flex items-stretch rounded-xl bg-[var(--accent-blue)] text-white overflow-hidden shadow-sm shadow-blue-500/20">
                  <button
                    type="button"
                    onClick={() => {
                      setSaveMenuOpen(false);
                      void handleExportPdf();
                    }}
                    disabled={exporting}
                    className="inline-flex items-center gap-1.5 pl-3 sm:pl-3.5 pr-2 py-1.5 sm:py-2 text-xs md:text-[13px] font-semibold hover:brightness-105 disabled:opacity-45 transition-all active:scale-[0.98] whitespace-nowrap shrink-0 min-h-[36px]"
                  >
                    <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span className="hidden sm:inline">
                      {exporting ? 'Salvo...' : 'Salva PDF'}
                    </span>
                    <span className="sm:hidden">Salva</span>
                  </button>
                  <span className="w-px bg-white/25 self-stretch" aria-hidden="true" />
                  <button
                    ref={saveMenuBtnRef}
                    type="button"
                    data-testid="save-menu-toggle"
                    aria-label="Altre opzioni di salvataggio"
                    aria-expanded={saveMenuOpen}
                    aria-haspopup="dialog"
                    onClick={() => {
                      setThemePopoverOpen(false);
                      setToolsMenuOpen(false);
                      setStampsPopupOpen(false);
                      setSaveMenuOpen((v) => !v);
                    }}
                    className="inline-flex items-center justify-center px-2 hover:brightness-105 transition-colors min-h-[36px]"
                  >
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${saveMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs md:text-[13px] font-semibold bg-slate-900/[0.05] dark:bg-white/[0.07] border border-slate-900/10 dark:border-white/10 text-slate-400 dark:text-slate-500 cursor-not-allowed whitespace-nowrap shrink-0 min-h-[36px]"
                >
                  <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span className="hidden sm:inline">Salva PDF</span>
                  <span className="sm:hidden">Salva</span>
                </button>
              )}
            </div>
          </div>
        </LiquidGlass>

        {/* Compact Save / Save as Template Dropdown */}
        <AnimatePresence>
          {saveMenuOpen && pdfBytes && (
            <motion.div
              ref={saveMenuPanelRef}
              initial={{ opacity: 0, y: -6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.97, transition: { duration: 0.12 } }}
              transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto fixed top-[58px] right-2.5 sm:right-4 md:top-[64px] z-50 w-[264px] max-w-[calc(100vw-1.25rem)]"
              style={{ transformOrigin: 'top right' }}
            >
              <LiquidGlass
                variant="popup"
                morphStrength="subtle"
                sampleProviderRef={sampleProviderRef}
                role="dialog"
                aria-label="Opzioni di salvataggio"
                data-testid="save-menu-popover"
                className="rounded-[16px] p-2.5 text-slate-900 dark:text-slate-50 shadow-xl space-y-2"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSaveMenuOpen(false);
                    void handleExportPdf();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.1] transition-colors text-left"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--accent-blue)] shrink-0" />
                  <span>Scarica PDF modificato</span>
                </button>

                <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 px-1 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-700 dark:text-slate-200">
                      <Save className="w-3.5 h-3.5 text-[var(--accent-blue)] shrink-0" />
                      Salva come modello
                    </span>
                    {!hasUltraLight && (
                      <Lock className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <input
                    type="text"
                    maxLength={40}
                    value={saveTemplateName}
                    onChange={(e) => setSaveTemplateName(e.target.value)}
                    placeholder="Nome del modello..."
                    aria-label="Nome modello"
                    className="w-full h-8 px-2.5 rounded-lg text-xs bg-white/85 dark:bg-slate-950/60 border border-slate-900/15 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]/45"
                  />
                  <button
                    type="button"
                    data-testid="save-as-template-btn"
                    onClick={() => {
                      if (!hasUltraLight) {
                        setSaveMenuOpen(false);
                        setGateFeature('templates');
                        return;
                      }
                      handleSaveCurrentAsTemplate(
                        saveTemplateName.trim() || docName.replace(/\.pdf$/i, '') || 'Modello personale'
                      );
                      setSaveTemplateName('');
                      setSaveMenuOpen(false);
                    }}
                    className="w-full h-8 rounded-lg text-xs font-semibold bg-slate-900/[0.07] dark:bg-white/[0.12] hover:bg-slate-900/[0.12] dark:hover:bg-white/[0.18] transition-colors"
                  >
                    {hasUltraLight ? 'Salva nei miei modelli' : 'Sblocca con Ultra Light'}
                  </button>
                </div>
              </LiquidGlass>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Desktop Floating Left Liquid Glass Sidebar: Page Thumbnails & Annotation Layers */}
      {pdfBytes && (
      <aside
        aria-label="Pagine e livelli del documento"
        className="hidden lg:flex fixed top-20 left-4 bottom-4 w-[272px] z-20 flex-col pointer-events-none"
      >
        <LiquidGlass
          sampleProviderRef={sampleProviderRef}
          className="pointer-events-auto flex-1 rounded-[20px] p-4 flex flex-col min-h-0"
        >
          {/* Document summary */}
          <div className="px-1">
            <h1 className="text-sm font-display font-bold text-slate-900 dark:text-white truncate">
              {docName}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {pagesMeta.length} {pagesMeta.length === 1 ? 'pagina' : 'pagine'}
            </p>
          </div>

          {/* Segmented Apple Liquid Tab Switcher */}
          <div
            role="tablist"
            aria-label="Vista barra laterale"
            className="mt-3 p-1 rounded-2xl bg-slate-900/5 dark:bg-white/5 flex items-center gap-1"
          >
            {(
              [
                { id: 'pages', label: `Pagine (${pagesMeta.length})` },
                { id: 'annotations', label: `Elementi (${annotations.length})` },
              ] as const
            ).map((tab) => {
              const active = sidebarTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSidebarTab(tab.id)}
                  className={`relative flex-1 py-1.5 px-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap z-10 ${
                    active
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="sidebar-tab-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-white/85 dark:bg-white/15 shadow-sm -z-10"
                    />
                  )}
                  {tab.label}
                </button>
              );
            })}
          </div>

          {sidebarTab === 'pages' ? (
            <>
              <div className="mt-3 flex-1 min-h-0 overflow-y-auto glass-scroll space-y-2.5 pr-1">
                <AnimatePresence initial={false}>
                  {pagesMeta.map((page) => {
                    const isSelected = page.pageIndex === currentPageIndex;
                    const pageAnnCount = annotations.filter(
                      (a) => a.pageIndex === page.pageIndex
                    ).length;

                    return (
                      <motion.div
                        key={`thumb-${page.pageIndex}-${page.rotation}`}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.94 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                        className={`rounded-2xl p-2.5 transition-colors ${
                          isSelected
                            ? 'bg-white/80 dark:bg-white/15 ring-1 ring-blue-500/45 shadow-sm'
                            : 'bg-white/40 dark:bg-white/5 hover:bg-white/65 dark:hover:bg-white/10'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setCurrentPageIndex(page.pageIndex)}
                          className="w-full flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl"
                        >
                          <div className="w-14 h-[74px] rounded-lg bg-white border border-slate-900/10 overflow-hidden shrink-0 shadow-sm flex items-center justify-center">
                            {page.thumbnailUrl ? (
                              <img
                                src={page.thumbnailUrl}
                                alt={`Anteprima pagina ${page.pageNumber}`}
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <span className="text-[11px] font-mono text-slate-400">
                                {page.pageNumber}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              Pagina {page.pageNumber}
                            </p>
                            {pageAnnCount > 0 && (
                              <p className="text-[11px] text-blue-600 dark:text-blue-400 mt-0.5 font-medium">
                                {pageAnnCount}{' '}
                                {pageAnnCount === 1 ? 'modifica' : 'modifiche'}
                              </p>
                            )}
                          </div>
                        </button>

                        <div className="mt-2 pt-1.5 border-t border-slate-900/10 dark:border-white/10 flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => handleRotatePage(page.pageIndex, 90)}
                            aria-label={`Ruota pagina ${page.pageNumber}`}
                            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleMovePage(page.pageIndex, page.pageIndex - 1)
                            }
                            disabled={page.pageIndex === 0}
                            aria-label={`Sposta su pagina ${page.pageNumber}`}
                            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleMovePage(page.pageIndex, page.pageIndex + 1)
                            }
                            disabled={page.pageIndex === pagesMeta.length - 1}
                            aria-label={`Sposta giù pagina ${page.pageNumber}`}
                            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          {pagesMeta.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeletePage(page.pageIndex)}
                              aria-label={`Elimina pagina ${page.pageNumber}`}
                              className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>

              <button
                type="button"
                onClick={() => handleInsertBlankPage(currentPageIndex)}
                className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl text-xs font-semibold bg-white/65 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 transition-colors"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Aggiungi pagina vuota
              </button>
            </>
          ) : (
            <ElementsPanel
              annotations={annotations}
              currentPageIndex={currentPageIndex}
              selectedIds={selectedIds}
              onSelectIds={(ids, targetPageIdx) => {
                if (typeof targetPageIdx === 'number' && targetPageIdx !== currentPageIndex) {
                  setCurrentPageIndex(targetPageIdx);
                }
                setSelectedIds(ids);
                setActiveTool('select');
              }}
              onUpdateAnnotation={handleUpdateAnnotation}
              onDeleteIds={handleDeleteIds}
              onReorderZ={handleReorderZ}
            />
          )}
        </LiquidGlass>
      </aside>
      )}

      {/* Main Scrollable Center PDF Stage */}
      <main
        className={`relative z-10 w-full h-full overflow-auto glass-scroll pt-20 pb-24 px-3 sm:px-4 flex flex-col items-center ${
          pdfBytes ? 'lg:pl-[296px] lg:pr-[300px]' : ''
        }`}
      >
        {pdfBytes ? (
          <div className="my-auto py-4">
            <PdfPageCanvas
              pdfBytes={pdfBytes}
              pageIndex={currentPageIndex}
              zoom={zoom}
              activeTool={activeTool}
              toolSettings={toolSettings}
              annotations={annotations}
              selectedIds={selectedIds}
              activeSignature={activeSignature}
              pendingImage={pendingImage}
              autoEditTextId={autoEditTextId}
              constrainToPage={constrainToPage}
              snapEnabled={snapEnabled}
              snapRotation={snapRotation}
              onSelectIds={setSelectedIds}
              onAddAnnotation={handleAddAnnotation}
              onUpdateAnnotation={handleUpdateAnnotation}
              onUpdateAnnotations={handleUpdateAnnotations}
              onBeginEditSession={recordUndoSnapshot}
              onAutoSelectTool={() => setActiveTool('select')}
              onRequestSignatureModal={() => setSignatureModalOpen(true)}
              onRequestImagePicker={() => imageInputRef.current?.click()}
              onConsumePendingImage={() => setPendingImage(null)}
              onConsumeAutoEditTextId={() => setAutoEditTextId(null)}
            />
          </div>
        ) : (
          <div id="top" className="w-full flex flex-col items-center">
            <div
              data-testid="welcome-screen"
              className="min-h-[calc(100svh-10.5rem)] w-full max-w-[600px] px-3 sm:px-4 flex flex-col items-center justify-center"
            >
              <LiquidGlass
                variant="popup"
                sampleProviderRef={sampleProviderRef}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="w-full rounded-[20px] p-6 sm:p-8 text-center"
              >
                <div
                  className="w-12 h-12 mx-auto rounded-[14px] bg-[#0066e0] text-white flex items-center justify-center mb-4"
                  aria-hidden="true"
                >
                  <FileText className="w-6 h-6" />
                </div>
                <p className="text-xs font-medium tracking-wide text-[#0066e0] dark:text-blue-400 mb-1.5">
                  PDF Editor Veloce
                </p>
                <h1 className="text-[26px] sm:text-[30px] font-display font-semibold tracking-tight text-slate-900 dark:text-white leading-tight">
                  Apri o crea un PDF
                </h1>
                <p className="text-[15px] text-slate-600 dark:text-slate-300 mt-2.5 leading-relaxed max-w-[40ch] mx-auto">
                  Carica un documento dal dispositivo oppure inizia da un foglio bianco. Puoi scrivere, evidenziare, disegnare e firmare in pochi clic.
                </p>

                <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
                  <button
                    type="button"
                    data-testid="welcome-open-pdf"
                    onClick={() => openInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl text-[15px] font-semibold bg-[var(--accent-blue)] hover:bg-[var(--accent-blue-hover)] text-white transition-colors active:scale-[0.98] whitespace-nowrap"
                  >
                    <FolderOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Apri un PDF
                  </button>
                  <button
                    type="button"
                    data-testid="welcome-new-blank"
                    onClick={() => void handleNewBlankDoc()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl text-[15px] font-semibold bg-slate-900/[0.04] dark:bg-white/[0.08] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.14] text-slate-900 dark:text-white border border-slate-900/10 dark:border-white/15 transition-colors active:scale-[0.98] whitespace-nowrap"
                  >
                    <FilePlus className="w-4 h-4 text-[var(--accent-blue)] shrink-0" aria-hidden="true" />
                    Foglio bianco
                  </button>
                </div>

                {/* Discreet built-in & saved templates row */}
                <div
                  data-testid="welcome-templates-strip"
                  className="mt-6 pt-5 border-t border-slate-900/[0.08] dark:border-white/[0.1] text-left"
                >
                  <div className="flex items-center justify-between gap-2 mb-2.5 px-0.5">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Oppure parti da un modello
                    </span>
                    {!hasUltraLight && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        Ultra Light
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {BUILT_IN_TEMPLATES.map((tpl) => {
                      const shortName =
                        tpl.id === 'contract'
                          ? 'Contratto base'
                          : tpl.id === 'quote'
                            ? 'Preventivo'
                            : tpl.name;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          data-testid={`template-builtin-${tpl.id}`}
                          onClick={() => {
                            if (!hasUltraLight) {
                              setGateFeature('templates');
                              return;
                            }
                            void handleOpenBuiltInTemplate(tpl.id);
                          }}
                          className="group flex flex-col items-start gap-0.5 rounded-xl px-3 py-2.5 border border-slate-900/[0.09] dark:border-white/[0.12] bg-white/55 dark:bg-white/[0.04] hover:border-[var(--accent-blue)]/50 hover:bg-white/85 dark:hover:bg-white/[0.09] transition-colors text-left"
                        >
                          <span className="w-full text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {shortName}
                          </span>
                          <span className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate w-full">
                            {tpl.category}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {customTemplates.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {customTemplates.map((tpl) => (
                        <div
                          key={tpl.id}
                          className="inline-flex items-center rounded-lg border border-slate-900/10 dark:border-white/12 bg-white/60 dark:bg-white/[0.05] overflow-hidden max-w-full"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (!hasUltraLight) {
                                setGateFeature('templates');
                                return;
                              }
                              handleOpenCustomTemplate(tpl);
                            }}
                            title={`Apri modello (${formatStampDateIt(new Date(tpl.createdAtMs))})`}
                            className="px-2.5 py-1 text-[11px] font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.08] truncate max-w-[160px]"
                          >
                            {tpl.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomTemplate(tpl.id)}
                            aria-label={`Elimina modello ${tpl.name}`}
                            className="px-1.5 py-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                  Oppure trascina un file PDF qui dentro.
                </p>
              </LiquidGlass>

              <a
                href="#come-funziona"
                className="mt-5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              >
                Come funziona PDF Editor Veloce ↓
              </a>
            </div>

            <section
              id="come-funziona"
              aria-labelledby="info-veloce-heading"
              className="w-full max-w-[740px] px-4 sm:px-6 pt-10 pb-8 mt-4 border-t border-slate-900/10 dark:border-white/10 text-left"
            >
              <h2
                id="info-veloce-heading"
                className="text-[19px] sm:text-[21px] font-display font-semibold tracking-tight text-slate-900 dark:text-white"
              >
                Cos&apos;è PDF Editor Veloce
              </h2>
              <p className="mt-2.5 text-[14.5px] leading-relaxed text-slate-600 dark:text-slate-300 max-w-[66ch]">
                PDF Editor Veloce è un editor PDF online progettato per aprire, modificare, firmare e creare documenti direttamente nel browser, sia da computer che da smartphone, con un&apos;interfaccia essenziale e facile da usare. In arrivo anche integrazioni gratuite con Google Drive, OneDrive e Dropbox per aprire e salvare i tuoi file direttamente dal tuo spazio personale.
              </p>

              <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
                <div>
                  <h3 className="text-[14.5px] font-semibold text-slate-900 dark:text-white">
                    Principali operazioni disponibili
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                    Puoi aggiungere testo, evidenziare passaggi (con riquadro quadrato, rotondo o a mano libera), disegnare, inserire forme geometriche e immagini, firmare, oscurare aree sensibili e gestire le pagine ruotandole, duplicandole, riordinandole o unendo più file PDF.
                  </p>
                </div>

                <div>
                  <h3 className="text-[14.5px] font-semibold text-slate-900 dark:text-white">
                    Come aprire e modificare un PDF
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                    Premi «Apri un PDF» oppure trascina il documento nella finestra. Seleziona lo strumento dalla barra inferiore, sposta o ridimensiona liberamente ogni elemento aggiunto e utilizza «Salva PDF» per scaricare il file aggiornato.
                  </p>
                </div>

                <div>
                  <h3 className="text-[14.5px] font-semibold text-slate-900 dark:text-white">
                    Come firmare un documento
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                    Una volta aperto il file, scegli lo strumento «Firma» per disegnare la firma, digitarla oppure caricarla da un&apos;immagine. Poi posizionala, ruotala e regolane la dimensione direttamente sulla pagina prima di salvare.
                  </p>
                </div>

                <div>
                  <h3 className="text-[14.5px] font-semibold text-slate-900 dark:text-white">
                    Creare un PDF da zero
                  </h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                    Premi «Foglio bianco» per avviare un documento vuoto. Puoi aggiungere testo, forme, immagini o nuove pagine, inserire i numeri di pagina se necessario ed esportare il risultato in formato PDF.
                  </p>
                </div>
              </div>

              <footer className="mt-9 pt-5 border-t border-slate-900/[0.08] dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>PDF Editor Veloce</span>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>Editor PDF online per aprire, modificare, firmare e creare documenti.</span>
                  <a
                    href="/store"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo('store');
                    }}
                    className="font-medium text-[#0066e0] dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    Store Premium (anteprima)
                  </a>
                </div>
              </footer>
            </section>
          </div>
        )}
      </main>

      {/* Right Floating Liquid Glass Inspector */}
      {pdfBytes && (
        <InspectorPanel
          activeTool={activeTool}
          toolSettings={toolSettings}
          selectedAnns={selectedAnns}
          currentPageMeta={currentPageMeta}
          totalPages={pagesMeta.length}
          addPageNumbers={addPageNumbers}
          constrainToPage={constrainToPage}
          snapEnabled={snapEnabled}
          snapRotation={snapRotation}
          onTogglePageNumbers={setAddPageNumbers}
          onToggleConstrainToPage={setConstrainToPage}
          onToggleSnapEnabled={setSnapEnabled}
          onToggleSnapRotation={setSnapRotation}
          onChangeToolSettings={(patch) =>
            setToolSettings((prev) => ({ ...prev, ...patch }))
          }
          onUpdateAnnotation={handleUpdateAnnotation}
          onCopySelected={handleCopySelected}
          onDuplicateSelected={handleDuplicateSelected}
          onDeleteSelected={() => handleDeleteIds(selectedIds)}
          onDeselectAll={() => setSelectedIds([])}
          onAlignSelected={handleAlignSelected}
          onDistributeSelected={handleDistributeSelected}
          onToggleGroupSelected={handleToggleGroupSelected}
          onRotateSelectedByPresets={handleRotateSelectedByPresets}
          onScaleSelected={handleScaleSelected}
          onReorderZ={handleReorderZ}
          onRotatePage={(delta) => handleRotatePage(currentPageIndex, delta)}
          onDuplicatePage={() => handleDuplicatePage(currentPageIndex)}
          onInsertBlankPage={() => handleInsertBlankPage(currentPageIndex)}
          onDeletePage={() => handleDeletePage(currentPageIndex)}
          onOpenSignatureModal={() => setSignatureModalOpen(true)}
          onBeginEditSession={recordUndoSnapshot}
          sampleProviderRef={sampleProviderRef}
        />
      )}

      {/* Detached Apple Liquid Glass Highlight Mode & RGB Color/Width Popups */}
      {pdfBytes && (
        <HighlightDockPopup
          open={activeTool === 'highlight' && highlightPopupOpen}
          highlightMode={toolSettings.highlightMode}
          highlightColor={toolSettings.highlightColor}
          highlightStrokeWidth={toolSettings.highlightStrokeWidth}
          onSelectMode={(mode) => {
            setToolSettings((prev) => ({ ...prev, highlightMode: mode }));
            if (mode !== 'freehand') {
              setHighlightPopupOpen(false);
            }
          }}
          onChangeColor={(hex) =>
            setToolSettings((prev) => ({ ...prev, highlightColor: hex }))
          }
          onChangeStrokeWidth={(width) =>
            setToolSettings((prev) => ({ ...prev, highlightStrokeWidth: width }))
          }
          onPointerEnterPopup={() => {
            if (highlightHoverCloseTimerRef.current) {
              window.clearTimeout(highlightHoverCloseTimerRef.current);
              highlightHoverCloseTimerRef.current = null;
            }
          }}
          onPointerLeavePopup={scheduleCloseHighlightPopup}
          sampleProviderRef={sampleProviderRef}
        />
      )}

      {/* Detached Apple Liquid Glass Shapes Popup */}
      {pdfBytes && (
        <ShapesDockPopup
          open={shapesPopupOpen}
          activeTool={activeTool}
          color={toolSettings.color}
          onSelectShape={(shape) => {
            setActiveTool(shape);
            setSelectedIds([]);
            setShapesPopupOpen(false);
          }}
          sampleProviderRef={sampleProviderRef}
        />
      )}

      {/* Friendly one-line hint when a drag-to-draw tool is active */}
      {pdfBytes &&
        !highlightPopupOpen &&
        !shapesPopupOpen &&
        (activeTool === 'highlight' ||
          activeTool === 'draw' ||
          activeTool === 'redact' ||
          SHAPE_TOOLS.includes(activeTool as ShapeTool)) && (
          <div className="fixed bottom-[72px] sm:bottom-[84px] left-1/2 -translate-x-1/2 z-20 pointer-events-none">
            <div className="liquid-glass-surface rounded-xl px-3.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap">
              {activeTool === 'highlight'
                ? 'Trascina sulla pagina per evidenziare'
                : activeTool === 'draw'
                  ? 'Trascina sulla pagina per disegnare'
                  : activeTool === 'redact'
                    ? 'Trascina sulla pagina per coprire questa area'
                    : 'Trascina sulla pagina per tracciare la forma'}
            </div>
          </div>
        )}

      {/* Bottom-Center Floating Editing Toolbar */}
      {pdfBytes && (
        <div className="fixed bottom-2.5 sm:bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-0.75rem)] pointer-events-none">
          <LiquidGlass
            variant="dock"
            sampleProviderRef={sampleProviderRef}
            interactive
            morphStrength="subtle"
            className="pointer-events-auto rounded-[16px] sm:rounded-[18px] px-1.5 sm:px-2 py-1 flex items-center gap-0.5 sm:gap-1 overflow-x-auto glass-scroll"
            role="toolbar"
            aria-label="Strumenti di modifica PDF"
          >
            {DOCK_ITEMS.map((item) => {
              const Icon = item.icon;
              const isHighlightBtn = item.id === 'highlight';
              const isShapesBtn = item.id === 'shapes';
              const active = isShapesBtn
                ? SHAPE_TOOLS.includes(activeTool as ShapeTool) || shapesPopupOpen
                : activeTool === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.title}
                  aria-label={item.label}
                  aria-pressed={active}
                  onPointerEnter={() => {
                    if (isHighlightBtn && activeTool === 'highlight') {
                      scheduleOpenHighlightPopup();
                    }
                  }}
                  onPointerLeave={() => {
                    if (isHighlightBtn) {
                      scheduleCloseHighlightPopup();
                    }
                  }}
                  onClick={() => {
                    if (item.id === 'text') {
                      handleInsertTextBox();
                      return;
                    }
                    if (item.id === 'signature') {
                      setHighlightPopupOpen(false);
                      setShapesPopupOpen(false);
                      setSignatureModalOpen(true);
                      return;
                    }
                    if (item.id === 'image') {
                      setHighlightPopupOpen(false);
                      setShapesPopupOpen(false);
                      imageInputRef.current?.click();
                      return;
                    }
                    if (item.id === 'shapes') {
                      setHighlightPopupOpen(false);
                      setShapesPopupOpen((v) => !v);
                      return;
                    }
                    if (isHighlightBtn) {
                      setShapesPopupOpen(false);
                      if (activeTool === 'highlight') {
                        setHighlightPopupOpen((v) => !v);
                      } else {
                        scheduleOpenHighlightPopup();
                      }
                    } else {
                      setShapesPopupOpen(false);
                    }
                    setActiveTool(item.id);
                    if (item.id !== 'select') {
                      setSelectedIds([]);
                    }
                  }}
                  className={`relative inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 z-10 ${
                    active
                      ? 'text-white'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="active-tool-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl liquid-glass-pill-active -z-10"
                    />
                  )}
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}

            <button
              ref={stampsBtnRef}
              type="button"
              data-testid="dock-stamps-btn"
              title="Timbri rapidi e personalizzati"
              aria-label="Timbri"
              aria-expanded={stampsPopupOpen}
              aria-haspopup="dialog"
              onClick={() => {
                setHighlightPopupOpen(false);
                setShapesPopupOpen(false);
                setThemePopoverOpen(false);
                setToolsMenuOpen(false);
                setSaveMenuOpen(false);
                setStampsPopupOpen((v) => !v);
              }}
              className={`relative inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[38px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 z-10 ${
                stampsPopupOpen
                  ? 'text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
              }`}
            >
              {stampsPopupOpen && (
                <motion.span
                  layoutId="active-tool-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl liquid-glass-pill-active -z-10"
                />
              )}
              <Stamp className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Timbri</span>
            </button>

            <div className="w-px h-6 bg-slate-900/10 dark:bg-white/15 mx-0.5 sm:mx-1 shrink-0" />

            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title="Annulla ultima modifica"
              aria-label="Annulla ultima modifica"
              className="w-9 h-9 sm:w-auto sm:h-auto sm:p-2 flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-35 transition-colors shrink-0"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Ripeti modifica"
              aria-label="Ripeti modifica"
              className="w-9 h-9 sm:w-auto sm:h-auto sm:p-2 flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-35 transition-colors shrink-0"
            >
              <Redo2 className="w-4 h-4" />
            </button>

            {/* Compact mobile page navigation inside bottom dock (only when multi-page) */}
            {pagesMeta.length > 1 && (
              <div className="lg:hidden flex items-center gap-0.5 pl-1 border-l border-slate-900/10 dark:border-white/15 shrink-0">
                <button
                  type="button"
                  onClick={() => setCurrentPageIndex((p) => Math.max(0, p - 1))}
                  disabled={currentPageIndex === 0}
                  aria-label="Pagina precedente"
                  className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-30"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-[11px] font-mono px-1 whitespace-nowrap">
                  {currentPageIndex + 1}/{Math.max(1, pagesMeta.length)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentPageIndex((p) => Math.min(pagesMeta.length - 1, p + 1))
                  }
                  disabled={currentPageIndex >= pagesMeta.length - 1}
                  aria-label="Pagina successiva"
                  className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-30"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </LiquidGlass>
        </div>
      )}

      {/* Bottom-Right Floating Zoom & Page Switcher */}
      {pdfBytes && (
        <div className="fixed bottom-4 right-4 z-20 hidden lg:flex items-end gap-2">
          <div className="liquid-glass-surface liquid-glass-dock rounded-[16px] px-1.5 py-1 flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setCurrentPageIndex((p) => Math.max(0, p - 1))}
              disabled={currentPageIndex === 0}
              aria-label="Pagina precedente"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-30"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono px-1.5 text-slate-700 dark:text-slate-200">
              {currentPageIndex + 1}/{Math.max(1, pagesMeta.length)}
            </span>
            <button
              type="button"
              onClick={() =>
                setCurrentPageIndex((p) => Math.min(pagesMeta.length - 1, p + 1))
              }
              disabled={currentPageIndex >= pagesMeta.length - 1}
              aria-label="Pagina successiva"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-30"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="liquid-glass-surface liquid-glass-dock rounded-[16px] p-1 flex flex-col items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                manualZoomRef.current = true;
                setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))));
              }}
              aria-label="Ingrandisci pagina"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
            <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300 py-0.5">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => {
                manualZoomRef.current = true;
                setZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))));
              }}
              aria-label="Riduci zoom"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="w-5 h-px bg-slate-900/10 dark:bg-white/10" />
            <button
              type="button"
              onClick={() => {
                manualZoomRef.current = false;
                setZoom(0.94);
              }}
              aria-label="Adatta alla schermata"
              title="Adatta alla schermata"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile Quick Selection Action Bar (visible < lg when elements selected) */}
      <AnimatePresence>
        {selectedIds.length > 0 && !mobileSheet && (
          <motion.div
            data-testid="mobile-selection-bar"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="lg:hidden fixed bottom-[76px] left-1/2 -translate-x-1/2 z-30 pointer-events-none"
          >
            <LiquidGlass
              sampleProviderRef={sampleProviderRef}
              className="pointer-events-auto rounded-2xl px-2.5 py-1.5 flex items-center gap-1.5 text-xs font-semibold"
            >
              <button
                type="button"
                onClick={() => setMobileSheet('inspector')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-blue-600 text-white"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Modifica
              </button>
              <button
                type="button"
                onClick={handleDuplicateSelected}
                aria-label="Duplica selezione"
                className="p-1.5 rounded-xl bg-white/70 dark:bg-white/10"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleReorderZ(selectedIds, 'front')}
                aria-label="Porta in cima"
                className="p-1.5 rounded-xl bg-white/70 dark:bg-white/10"
              >
                <ChevronsUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteIds(selectedIds)}
                aria-label="Elimina selezione"
                className="p-1.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </LiquidGlass>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Drawer Sheets for Pages/Layers and Inspector (< lg) */}
      <AnimatePresence>
        {mobileSheet && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileSheet(null)}
            className="lg:hidden fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-sm flex items-end justify-center p-3"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 340, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md h-[76vh] flex flex-col gap-2"
            >
              {mobileSheet === 'inspector' ? (
                <div className="flex-1 min-h-0 flex flex-col gap-2">
                  <div className="flex justify-end px-1">
                    <button
                      type="button"
                      onClick={() => setMobileSheet(null)}
                      aria-label="Chiudi pannello opzioni"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 dark:bg-slate-900/85 text-slate-900 dark:text-white text-xs font-semibold shadow-md backdrop-blur-md"
                    >
                      <X className="w-3.5 h-3.5" />
                      Chiudi
                    </button>
                  </div>
                  <InspectorPanel
                    isMobileDrawer
                    activeTool={activeTool}
                    toolSettings={toolSettings}
                    selectedAnns={selectedAnns}
                    currentPageMeta={currentPageMeta}
                    totalPages={pagesMeta.length}
                    addPageNumbers={addPageNumbers}
                    constrainToPage={constrainToPage}
                    snapEnabled={snapEnabled}
                    snapRotation={snapRotation}
                    onTogglePageNumbers={setAddPageNumbers}
                    onToggleConstrainToPage={setConstrainToPage}
                    onToggleSnapEnabled={setSnapEnabled}
                    onToggleSnapRotation={setSnapRotation}
                    onChangeToolSettings={(patch) =>
                      setToolSettings((prev) => ({ ...prev, ...patch }))
                    }
                    onUpdateAnnotation={handleUpdateAnnotation}
                    onCopySelected={handleCopySelected}
                    onDuplicateSelected={handleDuplicateSelected}
                    onDeleteSelected={() => handleDeleteIds(selectedIds)}
                    onDeselectAll={() => setSelectedIds([])}
                    onAlignSelected={handleAlignSelected}
                    onDistributeSelected={handleDistributeSelected}
                    onToggleGroupSelected={handleToggleGroupSelected}
                    onRotateSelectedByPresets={handleRotateSelectedByPresets}
                    onScaleSelected={handleScaleSelected}
                    onReorderZ={handleReorderZ}
                    onRotatePage={(delta) => handleRotatePage(currentPageIndex, delta)}
                    onDuplicatePage={() => handleDuplicatePage(currentPageIndex)}
                    onInsertBlankPage={() => handleInsertBlankPage(currentPageIndex)}
                    onDeletePage={() => handleDeletePage(currentPageIndex)}
                    onOpenSignatureModal={() => {
                      setMobileSheet(null);
                      setSignatureModalOpen(true);
                    }}
                    onBeginEditSession={recordUndoSnapshot}
                    sampleProviderRef={sampleProviderRef}
                  />
                </div>
              ) : (
                <LiquidGlass
                  sampleProviderRef={sampleProviderRef}
                  className="flex-1 min-h-0 rounded-[20px] p-4 flex flex-col text-slate-900 dark:text-slate-50"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-900/10 dark:border-white/10">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void handleNewBlankDoc();
                          setMobileSheet(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium bg-slate-900/[0.04] dark:bg-white/[0.08] border border-slate-900/8 dark:border-white/10"
                      >
                        <FilePlus className="w-3.5 h-3.5" />
                        Foglio bianco
                      </button>
                      <button
                        type="button"
                        onClick={() => mergeInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium bg-slate-900/[0.04] dark:bg-white/[0.08] border border-slate-900/8 dark:border-white/10"
                      >
                        <FileStack className="w-3.5 h-3.5" />
                        Unisci
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileSheet(null)}
                      aria-label="Chiudi pannello pagine ed elementi"
                      className="w-9 h-9 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.1] flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-2 p-1 rounded-2xl bg-slate-900/5 dark:bg-white/5 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSidebarTab('pages')}
                      className={`flex-1 py-1.5 rounded-xl text-xs font-semibold ${
                        sidebarTab === 'pages'
                          ? 'bg-white/85 dark:bg-white/15 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Pagine ({pagesMeta.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSidebarTab('annotations')}
                      className={`flex-1 py-1.5 rounded-xl text-xs font-semibold ${
                        sidebarTab === 'annotations'
                          ? 'bg-white/85 dark:bg-white/15 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Elementi ({annotations.length})
                    </button>
                  </div>

                  {sidebarTab === 'pages' ? (
                    <div className="mt-2 flex-1 min-h-0 flex flex-col">
                      <div className="flex-1 overflow-y-auto glass-scroll space-y-2 pr-1">
                        {pagesMeta.map((page) => (
                          <div
                            key={`mob-page-${page.pageIndex}`}
                            className={`rounded-2xl p-2 flex items-center justify-between gap-2 ${
                              page.pageIndex === currentPageIndex
                                ? 'bg-white/80 dark:bg-white/15 ring-1 ring-blue-500/45'
                                : 'bg-white/45 dark:bg-white/5'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setCurrentPageIndex(page.pageIndex);
                                setMobileSheet(null);
                              }}
                              className="flex-1 text-left text-xs font-semibold"
                            >
                              Pagina {page.pageNumber}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRotatePage(page.pageIndex, 90)}
                              aria-label={`Ruota pagina ${page.pageNumber}`}
                              className="p-1.5 rounded-lg bg-black/5 dark:bg-white/10"
                            >
                              <RotateCw className="w-3.5 h-3.5" />
                            </button>
                            {pagesMeta.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleDeletePage(page.pageIndex)}
                                aria-label={`Elimina pagina ${page.pageNumber}`}
                                className="p-1.5 rounded-lg text-rose-600 bg-rose-500/10"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleInsertBlankPage(currentPageIndex)}
                        className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold bg-white/70 dark:bg-white/10"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" />
                        Aggiungi pagina vuota
                      </button>
                    </div>
                  ) : (
                    <ElementsPanel
                      annotations={annotations}
                      currentPageIndex={currentPageIndex}
                      selectedIds={selectedIds}
                      onSelectIds={(ids, targetPageIdx) => {
                        if (typeof targetPageIdx === 'number' && targetPageIdx !== currentPageIndex) {
                          setCurrentPageIndex(targetPageIdx);
                        }
                        setSelectedIds(ids);
                        setActiveTool('select');
                      }}
                      onUpdateAnnotation={handleUpdateAnnotation}
                      onDeleteIds={handleDeleteIds}
                      onReorderZ={handleReorderZ}
                    />
                  )}
                </LiquidGlass>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Drag & Drop File Overlay */}
      <AnimatePresence>
        {isDraggingFile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-blue-600/15 backdrop-blur-md flex items-center justify-center p-6 pointer-events-none"
          >
            <LiquidGlass
              sampleProviderRef={sampleProviderRef}
              className="rounded-[20px] px-8 py-6 text-center max-w-md"
            >
              <FolderOpen className="w-9 h-9 text-[#0066e0] dark:text-blue-400 mx-auto mb-2.5" />
              <p className="text-base font-display font-semibold text-slate-900 dark:text-white">
                Rilascia qui il tuo PDF
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Si aprirà subito pronto per la modifica.
              </p>
            </LiquidGlass>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Morphing Liquid Glass Toast Notification */}
      <LiveNotificationToast
        toast={activeToast}
        onDismiss={() => setActiveToast(null)}
        sampleProviderRef={sampleProviderRef}
      />

      {/* Signature Pad Liquid Glass Modal */}
      <SignatureModal
        open={signatureModalOpen}
        savedSignatures={savedSignatures}
        canSaveLibrary={hasUltraLight}
        onClose={() => setSignatureModalOpen(false)}
        onApplySignature={handleApplySignature}
        onDeleteSavedSignature={(id) => {
          setSavedSignatures((prev) => prev.filter((s) => s.id !== id));
          setActiveSignature((cur) => (cur?.id === id ? null : cur));
        }}
        onRequireUpgrade={() => setGateFeature('signatures_library')}
        sampleProviderRef={sampleProviderRef}
      />

      {/* Compact Header Theme & Accent Popover */}
      <ThemePopover
        open={themePopoverOpen}
        anchorRef={themeBtnRef}
        userPlan={profile.plan}
        isAuthenticated={Boolean(user)}
        theme={effectiveTheme}
        accentColor={effectiveAccent}
        syncStatus={prefsSyncStatus}
        suppressEscape={Boolean(gateFeature)}
        onClose={() => setThemePopoverOpen(false)}
        onSelectTheme={handleSelectTheme}
        onSelectAccentColor={handleSelectAccentColor}
        onForceSyncPreferences={handleForceSyncPreferences}
        onRequireUpgrade={(featureId) => setGateFeature(featureId)}
        sampleProviderRef={sampleProviderRef}
      />

      {/* Compact Floating Stamps Popover anchored above the bottom toolbar */}
      {pdfBytes && (
        <StampsDockPopup
          open={stampsPopupOpen}
          anchorRef={stampsBtnRef}
          userPlan={profile.plan}
          customStamps={editorPrefs.customStamps}
          suppressEscape={Boolean(gateFeature)}
          onClose={() => setStampsPopupOpen(false)}
          onApplyStamp={handleApplyStamp}
          onSaveCustomStamp={handleSaveCustomStamp}
          onDeleteCustomStamp={handleDeleteCustomStamp}
          onRequireUpgrade={(featureId) => setGateFeature(featureId)}
          sampleProviderRef={sampleProviderRef}
        />
      )}

      {/* Compact Header Tools Dropdown (Merge PDF + Bright & Luminous Tools) */}
      <ToolsMenuPopover
        open={toolsMenuOpen}
        anchorRef={toolsBtnRef}
        userPlan={profile.plan}
        hasOpenPdf={Boolean(pdfBytes)}
        suppressEscape={
          Boolean(gateFeature) || Boolean(activeBrightTool) || Boolean(activeLuminousTool)
        }
        onClose={() => setToolsMenuOpen(false)}
        onMergePdf={() => {
          if (!pdfBytes) {
            pushToast(
              'Apri prima un documento',
              'Carica un PDF o crea un foglio bianco per unirne un altro.',
              'info'
            );
            openInputRef.current?.click();
            return;
          }
          mergeInputRef.current?.click();
        }}
        onSelectBrightTool={handleSelectBrightTool}
        onSelectLuminousTool={handleSelectLuminousTool}
        sampleProviderRef={sampleProviderRef}
      />

      {/* Dedicated Single-Purpose Bright Tool Modals */}
      <WatermarkModal
        open={activeBrightTool === 'watermark'}
        pdfBytes={pdfBytes}
        docName={docName}
        onClose={() => setActiveBrightTool(null)}
        onApplyToDocument={handleApplyBrightPdf}
        onNotify={pushToast}
        sampleProviderRef={sampleProviderRef}
      />
      <CompressPdfModal
        open={activeBrightTool === 'compress_pdf'}
        pdfBytes={pdfBytes}
        docName={docName}
        onClose={() => setActiveBrightTool(null)}
        onApplyToDocument={handleApplyBrightPdf}
        onNotify={pushToast}
        sampleProviderRef={sampleProviderRef}
      />
      <ConvertPdfModal
        open={activeBrightTool === 'convert_pdf'}
        pdfBytes={pdfBytes}
        docName={docName}
        onClose={() => setActiveBrightTool(null)}
        onOpenGeneratedPdf={handleOpenGeneratedPdf}
        onNotify={pushToast}
        sampleProviderRef={sampleProviderRef}
      />
      <OrganizePagesModal
        open={activeBrightTool === 'organize_pages'}
        pdfBytes={pdfBytes}
        docName={docName}
        pageCount={pagesMeta.length}
        onClose={() => setActiveBrightTool(null)}
        onApplyToDocument={handleApplyBrightPdf}
        onNotify={pushToast}
        sampleProviderRef={sampleProviderRef}
      />
      <BatchPdfModal
        open={activeBrightTool === 'batch_pdf'}
        onClose={() => setActiveBrightTool(null)}
        onNotify={pushToast}
        sampleProviderRef={sampleProviderRef}
      />

      {/* Dedicated Single-Purpose Luminous Tool Modals */}
      <OcrPdfModal
        open={activeLuminousTool === 'ocr_pdf'}
        pdfBytes={pdfBytes}
        docName={docName}
        pageCount={pagesMeta.length}
        currentPageIndex={currentPageIndex}
        onClose={() => setActiveLuminousTool(null)}
        onApplyToDocument={handleApplyBrightPdf}
        onNotify={pushToast}
        sampleProviderRef={sampleProviderRef}
      />
      <ComparePdfModal
        open={activeLuminousTool === 'compare_pdf'}
        pdfBytes={pdfBytes}
        docName={docName}
        pageCount={pagesMeta.length}
        onClose={() => setActiveLuminousTool(null)}
        onNotify={pushToast}
        sampleProviderRef={sampleProviderRef}
      />
      <BlankPagesModal
        open={activeLuminousTool === 'blank_pages'}
        pdfBytes={pdfBytes}
        docName={docName}
        onClose={() => setActiveLuminousTool(null)}
        onApplyToDocument={handleApplyBrightPdf}
        onNotify={pushToast}
        sampleProviderRef={sampleProviderRef}
      />
      <AutomationsModal
        open={activeLuminousTool === 'automations'}
        pdfBytes={pdfBytes}
        docName={docName}
        savedWorkflows={editorPrefs.customAutomations ?? []}
        onClose={() => setActiveLuminousTool(null)}
        onApplyToDocument={handleApplyBrightPdf}
        onSaveWorkflow={handleSaveAutomationWorkflow}
        onDeleteWorkflow={handleDeleteAutomationWorkflow}
        onNotify={pushToast}
        sampleProviderRef={sampleProviderRef}
      />

      {/* Gentle Non-Intrusive Upgrade Invitation Modal */}
      <PremiumGateModal
        featureId={gateFeature}
        onClose={() => setGateFeature(null)}
        onGoToStore={() => {
          setGateFeature(null);
          setThemePopoverOpen(false);
          setToolsMenuOpen(false);
          setStampsPopupOpen(false);
          setSaveMenuOpen(false);
          setActiveBrightTool(null);
          setActiveLuminousTool(null);
          navigateTo('store');
        }}
        sampleProviderRef={sampleProviderRef}
      />
        </>
      )}
    </div>
  );
}
