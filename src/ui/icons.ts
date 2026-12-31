import {
  ArrowLeftFromLine,
  ArrowLeftRight,
  ArrowRight,
  ArrowRightFromLine,
  Ban,
  CaseSensitive,
  Check,
  ChevronDown,
  CircleCheck,
  CircleHelp,
  CircleX,
  ClipboardCopy,
  ClipboardList,
  Copy,
  Download,
  Eraser,
  Eye,
  FileCode,
  FileDown,
  FileText,
  FileUp,
  Flag,
  FolderOpen,
  Github,
  Heart,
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
  Send,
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

const SQUARE_AXIS_VERTICAL = [
  "svg",
  {},
  [
    ["path", { d: "M12 2v20" }],
    ["path", { d: "M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" }],
    ["path", { d: "M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3" }],
  ],
] as const;

const TEXT_INITIAL = [
  "svg",
  {},
  [
    ["path", { d: "M15 5h6" }],
    ["path", { d: "M15 12h6" }],
    ["path", { d: "M3 19h18" }],
    ["path", { d: "m3 12 3.553-7.724a.5.5 0 0 1 .894 0L11 12" }],
    ["path", { d: "M3.92 10h6.16" }],
  ],
] as const;

const ICONS = {
  arrowLeftFromLine: ArrowLeftFromLine,
  arrowLeftRight: ArrowLeftRight,
  arrowRight: ArrowRight,
  arrowRightFromLine: ArrowRightFromLine,
  ban: Ban,
  caseSensitive: CaseSensitive,
  check: Check,
  chevronDown: ChevronDown,
  circleCheck: CircleCheck,
  circleQuestionMark: CircleHelp,
  circleX: CircleX,
  clipboardCopy: ClipboardCopy,
  clipboardList: ClipboardList,
  copy: Copy,
  download: Download,
  eraser: Eraser,
  eye: Eye,
  fileCode: FileCode,
  fileDown: FileDown,
  fileText: FileText,
  fileUp: FileUp,
  flag: Flag,
  folderOpen: FolderOpen,
  github: Github,
  heart: Heart,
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
  send: Send,
  settings: Settings,
  shieldCheck: ShieldCheck,
  sliders: SlidersHorizontal,
  sparkles: Sparkles,
  squareAxisVertical: SQUARE_AXIS_VERTICAL as unknown as typeof ArrowLeftFromLine,
  sun: Sun,
  textCursorInput: TEXT_CURSOR_INPUT as unknown as typeof TextCursorInput,
  textInitial: TEXT_INITIAL as unknown as typeof TextCursorInput,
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
