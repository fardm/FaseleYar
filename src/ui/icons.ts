import {
  ArrowLeftRight,
  ArrowRight,
  Ban,
  CaseSensitive,
  Check,
  ChevronDown,
  CircleCheck,
  CircleX,
  ClipboardCopy,
  ClipboardList,
  Copy,
  Download,
  Eye,
  FileCode,
  FileDown,
  FileText,
  FileUp,
  FolderOpen,
  Github,
  Info,
  Lock,
  Moon,
  Monitor,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TextCursorInput,
  Trash2,
  TriangleAlert,
  Type,
  Upload,
  WandSparkles,
  X,
} from "lucide";

// Exact glyph used by the header brand and the favicon, so both stay identical.
const TEXT_CURSOR_INPUT = [
  "svg",
  {},
  [
    ["path", { d: "M12 20h-1a2 2 0 0 1-2-2 2 2 0 0 1-2 2H6" }],
    ["path", { d: "M13 8h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-7" }],
    ["path", { d: "M5 16H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h1" }],
    ["path", { d: "M6 4h1a2 2 0 0 1 2 2 2 2 0 0 1 2-2h1" }],
    ["path", { d: "M9 6v12" }],
  ],
] as const;

const ICONS = {
  arrowLeftRight: ArrowLeftRight,
  arrowRight: ArrowRight,
  ban: Ban,
  caseSensitive: CaseSensitive,
  check: Check,
  chevronDown: ChevronDown,
  circleCheck: CircleCheck,
  circleX: CircleX,
  clipboardCopy: ClipboardCopy,
  clipboardList: ClipboardList,
  copy: Copy,
  download: Download,
  eye: Eye,
  fileCode: FileCode,
  fileDown: FileDown,
  fileText: FileText,
  fileUp: FileUp,
  folderOpen: FolderOpen,
  github: Github,
  info: Info,
  lock: Lock,
  moon: Moon,
  monitor: Monitor,
  palette: Palette,
  pencil: Pencil,
  plus: Plus,
  rotateCcw: RotateCcw,
  save: Save,
  search: Search,
  settings: Settings,
  shieldCheck: ShieldCheck,
  sliders: SlidersHorizontal,
  sparkles: Sparkles,
  sun: Sun,
  textCursorInput: TEXT_CURSOR_INPUT as unknown as typeof TextCursorInput,
  trash: Trash2,
  warning: TriangleAlert,
  type: Type,
  upload: Upload,
  wand: WandSparkles,
  x: X,
} as const;

export type IconName = keyof typeof ICONS;

type IconAttr = Record<string, string | number>;
type IconChild = readonly [string, IconAttr];
type IconData = readonly [string, IconAttr, readonly IconChild[]];

function attrsToString(attrs: IconAttr): string {
  return Object.entries(attrs)
    .map(([k, v]) => `${k}="${String(v).replace(/"/g, "&quot;")}"`)
    .join(" ");
}

/** Returns an inline Lucide SVG string. No emoji, no external requests. */
export function icon(name: IconName, size = 16, className = ""): string {
  const data = ICONS[name] as unknown as IconData;
  const children = data[2] as readonly IconChild[];
  const inner = children.map(([tag, attrs]) => `<${tag} ${attrsToString(attrs)} />`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon ${className}" aria-hidden="true" focusable="false">${inner}</svg>`;
}
