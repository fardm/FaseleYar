import { buildCorrectedDocx, extractDocxText, DocxError, DOCX_MIME } from "../core/docx";
import { fixText } from "../core/fixer";
import { formatReportText } from "../core/reporter";
import type { Category, ExceptionRule } from "../core/types";
import {
  clearSavedInput,
  defaultSettings,
  exportSettingsJson,
  importSettingsJson,
  loadSavedInput,
  loadSettings,
  saveInput,
  saveSettings,
} from "../preferences/settings";
import { getBrowserStorage } from "../preferences/storage";
import { renderWorkspace } from "./editor";
import { renderFeedbackModal } from "./feedback";
import { countWords, escapeHtml, faNum } from "./format";
import { icon, type IconName } from "./icons";
import { renderSettingsTab } from "./settings";
import { renderHelpTab, loadHelpContent } from "./help";
import type { AppState, ExceptionDraft, SettingsTab, SourceFormat, TabId } from "./state";

const storage = getBrowserStorage();
const THEME_COLORS = { light: "روشن", dark: "تاریک" } as const;

let state: AppState;
let root: HTMLElement;
let toastLayer: HTMLElement;
let saveTimer: number | null = null;
let inlineEditor: HTMLElement | null = null;
let editMenu: HTMLElement | null = null;

const DARK_MQ = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

/** Minimal shape of the File System Access API handles we use. */
type WritableLike = { write(data: string | Blob): Promise<void>; close(): Promise<void> };
type SaveableFileHandle = {
  name: string;
  getFile(): Promise<File>;
  createWritable(options?: { keepExistingData?: boolean }): Promise<WritableLike>;
  queryPermission?(desc: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission?(desc: { mode: "readwrite" }): Promise<PermissionState>;
};
type FilePickerWindow = Window & {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    excludeAcceptAllOption?: boolean;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<SaveableFileHandle[]>;
};
type HandleDropItem = DataTransferItem & { getAsFileSystemHandle?: () => Promise<{ kind: string } | null> };

const SOURCE_FILE_TYPES = [
  {
    description: "متن، Markdown یا Word",
    accept: {
      "text/plain": [".txt"],
      "text/markdown": [".md", ".markdown"],
      [DOCX_MIME]: [".docx"],
    },
  },
];

/** Write handle of the opened file, when the browser gave us one. */
let sourceHandle: SaveableFileHandle | null = null;
/** Raw bytes of the opened DOCX, used to rebuild the file with corrections. */
let docxBytes: ArrayBuffer | null = null;
/** Original file started with a UTF-8 BOM; keep it when saving. */
let sourceHadBom = false;

function createInitialState(): AppState {
  const settings = loadSettings(storage);
  const saved = settings.saveInputText ? loadSavedInput(storage) : null;
  return {
    settings,
    tab: "workspace",
    settingsTab: "general",
    helpHtml: null,
    helpLoading: false,
    helpError: null,
    input: saved ?? "",
    file: null,
    result: null,
    resultInput: null,
    fileSaved: false,
    accepted: [],
    filter: { category: undefined, kind: "all", query: "" },
    reportSort: { column: null, dir: "asc" },
    compare: false,
    manualOverrides: {},
    menuOpen: false,
    confirmSave: false,
    feedbackOpen: false,
    busy: false,
    exDraft: null,
    exError: null,
    settingsError: null,
    settingsNotice: null,
  };
}

// ---------------------------------------------------------------------------
// Theme
// ---------------------------------------------------------------------------

function resolvedTheme(): "light" | "dark" {
  const t = state.settings.theme;
  if (t === "system") return DARK_MQ?.matches ? "dark" : "light";
  return t;
}

function applyTheme(): void {
  const theme = resolvedTheme();
  document.documentElement.dataset.theme = theme;
  document.documentElement.lang = "fa";
  document.documentElement.dir = "rtl";
}

// ---------------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------------

function toast(message: string, type: "success" | "error" | "info" = "info"): void {
  if (!toastLayer) return;
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  const ic: IconName = type === "success" ? "circleCheck" : type === "error" ? "circleX" : "info";
  el.innerHTML = `${icon(ic, 18)}<span>${escapeHtml(message)}</span>`;
  toastLayer.appendChild(el);
  window.setTimeout(() => {
    el.classList.add("is-leaving");
    window.setTimeout(() => el.remove(), 250);
  }, 3200);
}

// ---------------------------------------------------------------------------
// Engine helpers
// ---------------------------------------------------------------------------

function engineOptions(accepted: string[] = state.accepted) {
  return {
    categories: state.settings.categories,
    normalizationSub: state.settings.normalizationSub,
    exceptions: state.settings.exceptions,
    markdown: state.file ? state.file.format === "md" || state.file.format === "markdown" : false,
    accepted,
  };
}

function persistSettings(): void {
  saveSettings(state.settings, storage);
}

/** Re-runs the engine on the current input when a result is already shown. */
function recompute(): void {
  persistSettings();
  if (state.result) {
    state.result = applyManualOverrides(fixText(state.input, engineOptions(state.accepted)));
    state.resultInput = state.input;
    state.fileSaved = false;
  }
  render();
}

function applyManualOverrides(res: ReturnType<typeof fixText>): ReturnType<typeof fixText> {
  const applied = res.changes.filter((c) => c.applied).sort((a, b) => a.position - b.position);
  for (const c of applied) {
    if (Object.prototype.hasOwnProperty.call(state.manualOverrides, c.id)) {
      c.corrected = state.manualOverrides[c.id];
    }
  }
  let output = "";
  let cursor = 0;
  for (const c of applied) {
    output += state.input.slice(cursor, c.position);
    output += c.corrected;
    cursor = c.position + c.original.length;
  }
  output += state.input.slice(cursor);
  res.text = output;
  return res;
}

function scheduleSavedInput(): void {
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    if (state.settings.saveInputText) saveInput(state.input, storage);
  }, 350);
}

function runFix(): void {
  if (state.busy || !state.input.trim()) return;
  state.busy = true;
  render();
  window.setTimeout(() => {
    try {
      const res = applyManualOverrides(fixText(state.input, engineOptions([])));
      state.accepted = [];
      state.result = res;
      state.resultInput = state.input;
      state.busy = false;
      state.fileSaved = false;
      state.compare = true;
      state.filter = { category: undefined, kind: "all", query: "" };
      render();
      if (res.changes.length === 0 && res.suggestions.length === 0) {
        toast("متن از قبل درست است؛ تغییر لازم نبود", "info");
      }
    } catch (err) {
      state.busy = false;
      render();
      toast("خطا در پردازش متن: " + (err instanceof Error ? err.message : String(err)), "error");
    }
  }, 30);
}

function acceptSuggestion(id: string): void {
  if (!state.result) return;
  state.accepted = Array.from(new Set([...state.accepted, id]));
  state.result = applyManualOverrides(fixText(state.input, engineOptions(state.accepted)));
  state.resultInput = state.input;
  state.fileSaved = false;
  render();
  toast("پیشنهاد اعمال شد.", "success");
}

function closeInlineEditor(): void {
  if (inlineEditor) {
    inlineEditor.remove();
    inlineEditor = null;
  }
}

function closeEditMenu(): void {
  if (editMenu) {
    editMenu.remove();
    editMenu = null;
  }
}

function openEditMenu(target: HTMLElement): void {
  const id = target.dataset.changeId;
  if (!id) return;
  closeEditMenu();
  closeInlineEditor();
  const rect = target.getBoundingClientRect();
  const menu = document.createElement("div");
  menu.className = "edit-menu";
  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "edit-menu-item";
  editBtn.innerHTML = `${icon("pencil", 14)} ویرایش`;
  const exBtn = document.createElement("button");
  exBtn.type = "button";
  exBtn.className = "edit-menu-item";
  exBtn.innerHTML = `${icon("ban", 14)} افزودن به استثنا`;
  menu.appendChild(editBtn);
  const divider = document.createElement("div");
  divider.className = "edit-menu-divider";
  menu.appendChild(divider);
  menu.appendChild(exBtn);
  document.body.appendChild(menu);
  menu.style.position = "fixed";
  let left = rect.left;
  let top = rect.bottom + 6;
  if (top + 80 > window.innerHeight) top = Math.max(8, rect.top - 80);
  if (left + 160 > window.innerWidth) left = Math.max(8, window.innerWidth - 170);
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  editMenu = menu;

  const corrected = (target.textContent ?? "").replace(/\u200C/g, "\u200C").trim();

  editBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeEditMenu();
    openInlineEditor(target);
  });
  exBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeEditMenu();
    addExceptionFromWord(corrected);
  });

  window.setTimeout(() => {
    const outside = (ev: MouseEvent) => {
      if (editMenu && !editMenu.contains(ev.target as Node)) {
        closeEditMenu();
        document.removeEventListener("mousedown", outside, true);
      }
    };
    document.addEventListener("mousedown", outside, true);
  }, 0);
}

async function addExceptionFromWord(word: string): Promise<void> {
  await switchTab("settings");
  state.settingsTab = "exceptions";
  state.exDraft = { id: null, type: "ignore", phrase: word, replacement: "" };
  state.exError = null;
  state.settingsError = null;
  state.settingsNotice = null;
  render();
  document.querySelector<HTMLFormElement>('[data-form="ex"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
  document.getElementById("ex-phrase")?.focus({ preventScroll: true });
}

function openInlineEditor(target: HTMLElement): void {
  const id = target.dataset.changeId;
  if (!id) return;
  closeInlineEditor();
  const rect = target.getBoundingClientRect();
  const container = document.createElement("div");
  container.className = "inline-edit";
  const input = document.createElement("input");
  input.type = "text";
  input.className = "inline-edit-input";
  input.value = (target.textContent ?? "").replace(/\u200C/g, "\u200C");
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "inline-edit-confirm";
  btn.innerHTML = icon("check", 14);
  container.appendChild(input);
  container.appendChild(btn);
  document.body.appendChild(container);
  container.style.position = "fixed";
  const containerWidth = 220;
  let left = rect.left;
  if (left + containerWidth > window.innerWidth - 8) left = Math.max(8, window.innerWidth - containerWidth - 8);
  let top = rect.top - 36;
  if (top < 8) top = Math.max(8, rect.bottom + 6);
  container.style.left = `${left}px`;
  container.style.top = `${top}px`;
  inlineEditor = container;

  const confirm = () => applyManualEdit(id, input.value);
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    confirm();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      confirm();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeInlineEditor();
    }
  });
  window.setTimeout(() => {
    const outside = (ev: MouseEvent) => {
      if (inlineEditor && !inlineEditor.contains(ev.target as Node)) {
        closeInlineEditor();
        document.removeEventListener("mousedown", outside, true);
      }
    };
    document.addEventListener("mousedown", outside, true);
  }, 0);
  input.focus();
  input.select();
}

function applyManualEdit(id: string, value: string): void {
  const v = value.trim();
  if (!v) return;
  state.manualOverrides[id] = v;
  if (state.result) {
    state.result = applyManualOverrides(fixText(state.input, engineOptions(state.accepted)));
    state.resultInput = state.input;
    state.fileSaved = false;
  }
  closeInlineEditor();
  render();
}

function acceptAllSuggestions(): void {
  if (!state.result || state.result.suggestions.length === 0) return;
  const count = state.result.suggestions.length;
  state.accepted = Array.from(new Set([...state.accepted, ...state.result.suggestions.map((s) => s.id)]));
  state.result = applyManualOverrides(fixText(state.input, engineOptions(state.accepted)));
  state.resultInput = state.input;
  state.fileSaved = false;
  render();
  toast(`${faNum(count)} پیشنهاد اعمال شد.`, "success");
}

// ---------------------------------------------------------------------------
// File, clipboard and download helpers
// ---------------------------------------------------------------------------

function formatOfFile(name: string): SourceFormat | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "txt") return "txt";
  if (ext === "md") return "md";
  if (ext === "markdown") return "markdown";
  if (ext === "docx") return "docx";
  return null;
}

async function handleDocumentFile(file: File, handle: SaveableFileHandle | null = null): Promise<void> {
  const format = formatOfFile(file.name);
  if (!format) {
    toast("فقط فایل‌های TXT، MD و DOCX پشتیبانی می‌شوند.", "error");
    return;
  }
  const maxSize = format === "docx" ? 25 * 1024 * 1024 : 5 * 1024 * 1024;
  if (file.size > maxSize) {
    toast(format === "docx" ? "حجم فایل DOCX بیشتر از ۲۵ مگابایت است." : "حجم فایل بیشتر از ۵ مگابایت است.", "error");
    return;
  }
  try {
    if (format === "docx") {
      const buffer = await file.arrayBuffer();
      let text: string;
      try {
        text = await extractDocxText(buffer);
      } catch (err) {
        toast(err instanceof DocxError ? err.message : "خواندن فایل DOCX ممکن نشد.", "error");
        return;
      }
      docxBytes = buffer;
      sourceHandle = handle;
      sourceHadBom = false;
      state.input = text;
      state.file = { name: file.name, size: file.size, format };
      state.result = null;
      state.resultInput = null;
      state.fileSaved = false;
      state.accepted = [];
      state.compare = false;
      state.manualOverrides = {};
      render();
      return;
    }
    const raw = await file.text();
    docxBytes = null;
    sourceHandle = handle;
    sourceHadBom = raw.startsWith("\uFEFF");
    const text = raw.replace(/^\uFEFF/, "");
    state.input = text;
    state.file = { name: file.name, size: file.size, format };
    state.result = null;
    state.resultInput = null;
    state.fileSaved = false;
    state.accepted = [];
    state.compare = false;
    if (state.settings.saveInputText) saveInput(state.input, storage);
    render();
  } catch {
    toast("خواندن فایل ممکن نشد.", "error");
  }
}

/** Keeps the write handle that a drag-and-drop file may provide. */
async function handleDroppedFile(file: File, item?: HandleDropItem): Promise<void> {
  let handle: SaveableFileHandle | null = null;
  if (item && typeof item.getAsFileSystemHandle === "function") {
    try {
      const dropped = await item.getAsFileSystemHandle();
      if (dropped && dropped.kind === "file") handle = dropped as unknown as SaveableFileHandle;
    } catch {
      // The browser did not give a write handle; saving will ask for the file again.
    }
  }
  await handleDocumentFile(file, handle);
}

function updateCounters(value: string): void {
  const cc = document.getElementById("char-count");
  if (cc) cc.textContent = `${faNum(value.length)} کاراکتر`;
  const wc = document.getElementById("word-count");
  if (wc) wc.textContent = `${faNum(countWords(value))} کلمه`;
  const clearBtn = root.querySelector<HTMLButtonElement>('[data-action="clear-input"]');
  if (clearBtn) clearBtn.disabled = !value.trim();
  const fixBtn = root.querySelector<HTMLButtonElement>('[data-action="fix"]');
  const unchanged = !!state.result && state.input === state.resultInput;
  if (fixBtn) fixBtn.disabled = !value.trim() || state.busy || unchanged;
}

function onMainInput(value: string): void {
  state.input = value;
  state.fileSaved = false;
  if (state.result && state.input !== state.resultInput) {
    state.compare = false;
  }
  updateCounters(value);
  // Typing clears the highlight marks, so the backdrop shows the plain text again.
  const backdrop = document.getElementById("input-backdrop");
  if (backdrop) backdrop.innerHTML = escapeHtml(value) + (value.endsWith("\n") ? "\n" : "");
  if (state.settings.saveInputText) scheduleSavedInput();
}

async function copyText(text: string, okMessage: string): Promise<void> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      toast(okMessage, "success");
      return;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    toast(ok ? okMessage : "کپی ممکن نشد؛ متن را دستی انتخاب و کپی کنید.", ok ? "success" : "error");
  } catch {
    toast("کپی ممکن نشد؛ متن را دستی انتخاب و کپی کنید.", "error");
  }
}

function downloadBlob(filename: string, content: string, mime: string): void {
  downloadBlobData(filename, new Blob([content], { type: mime }));
}

function downloadBlobData(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function downloadOutput(kind: "txt" | "md"): void {
  if (!state.result) return;
  const base = state.file ? state.file.name.replace(/\.[^.]+$/, "") : "fasele-yar";
  const filename = `${base}-اصلاح‌شده.${kind}`;
  if (kind === "txt") {
    downloadBlob(filename, "\uFEFF" + state.result.text, "text/plain;charset=utf-8");
  } else {
    downloadBlob(filename, state.result.text, "text/markdown;charset=utf-8");
  }
  toast(`فایل ${kind === "txt" ? "TXT" : "Markdown"} دانلود شد.`, "success");
}

async function downloadOutputDocx(): Promise<void> {
  if (!state.result || !docxBytes || !state.file) return;
  try {
    const blob = await buildCorrectedDocx(docxBytes, engineOptions(state.accepted), state.manualOverrides);
    const base = state.file.name.replace(/\.[^.]+$/, "");
    downloadBlobData(`${base}-corrected.docx`, blob);
    toast("فایل DOCX دانلود شد.", "success");
  } catch (err) {
    toast(err instanceof DocxError ? err.message : "ساخت فایل DOCX ممکن نشد.", "error");
  }
}

/** Asks the browser for read/write access to a handle. Returns true when granted. */
async function ensureWritePermission(handle: SaveableFileHandle): Promise<boolean> {
  try {
    if (handle.queryPermission && (await handle.queryPermission({ mode: "readwrite" })) === "granted") return true;
    if (handle.requestPermission) return (await handle.requestPermission({ mode: "readwrite" })) === "granted";
    // Older implementations have no permission helpers; createWritable reports the result.
    return true;
  } catch {
    return false;
  }
}

/** Opens a file with the File System Access API so a write handle is kept for saving. */
async function pickSourceFile(): Promise<void> {
  const pickerWindow = window as FilePickerWindow;
  if (!pickerWindow.showOpenFilePicker) {
    // Browsers without the File System Access API can read but not save in place.
    document.getElementById("file-input")?.click();
    return;
  }
  try {
    const picked = await pickerWindow.showOpenFilePicker({
      multiple: false,
      excludeAcceptAllOption: false,
      types: SOURCE_FILE_TYPES,
    });
    const handle = picked[0];
    if (!handle) return;
    const granted = await ensureWritePermission(handle);
    const file = await handle.getFile();
    await handleDocumentFile(file, handle);
    if (!granted) {
      toast("اجازه نوشتن داده نشد؛ هنگام ذخیره می‌توانید دوباره اجازه بدهید.", "info");
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") return;
    const message = err instanceof Error ? err.message : String(err);
    toast("باز کردن فایل ممکن نشد: " + message, "error");
  }
}

async function pasteFromClipboard(): Promise<void> {
  try {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      toast("پیست از حافظه در این مرورگر پشتیبانی نمی‌شود.", "error");
      return;
    }
    const text = await navigator.clipboard.readText();
    if (!text) {
      toast("حافظه خالی است.", "info");
      return;
    }
    // Clear file association since we're pasting plain text
    state.file = null;
    state.fileSaved = false;
    sourceHandle = null;
    sourceHadBom = false;
    docxBytes = null;
    state.input = text;
    state.result = null;
    state.resultInput = null;
    state.accepted = [];
    state.compare = false;
    if (state.settings.saveInputText) saveInput(text, storage);
    render();
    document.getElementById("input-text")?.focus();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    toast("پیست از حافظه ممکن نشد: " + message, "error");
  }
}

/** Saves the corrected text back to the opened file, after asking for write permission. */
function saveToSourceFile(): void {
  if (!state.result || !state.file) return;
  void writeCorrectedFile();
}

async function writeCorrectedFile(): Promise<void> {
  const res = state.result;
  const info = state.file;
  if (!res || !info) return;
  let content: string | Blob = (sourceHadBom ? "\uFEFF" : "") + res.text;
  if (info.format === "docx") {
    if (!docxBytes) {
      toast("داده‌های فایل DOCX برای ذخیره در دسترس نیست.", "error");
      return;
    }
    try {
      content = await buildCorrectedDocx(docxBytes, engineOptions(state.accepted), state.manualOverrides);
    } catch (err) {
      toast(err instanceof DocxError ? err.message : "ساخت فایل DOCX ممکن نشد.", "error");
      return;
    }
  }
  const handle = sourceHandle;
  if (!handle) {
    const reason = (window as FilePickerWindow).showOpenFilePicker
      ? "برای این فایل دسترسی نوشتن در دسترس نیست. فایل را با دکمه «انتخاب از حافظه» باز کنید تا مجوز نوشتن بگیرید."
      : "این مرورگر امکان نوشتن روی فایل اصلی را ندارد. از Chrome یا Edge استفاده کنید یا نسخه اصلاح‌شده را با «دانلود» بگیرید.";
    toast(reason, "error");
    return;
  }

  try {
    const granted = await ensureWritePermission(handle);
    if (!granted) {
      toast("اجازه نوشتن روی فایل داده نشد؛ فایل اصلی ذخیره نشد.", "error");
      return;
    }

    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();

    sourceHandle = handle;
    state.fileSaved = true;
    state.file = { ...info, size: content instanceof Blob ? content.size : new Blob([content]).size };
    render();
    toast(`تغییرات روی فایل «${handle.name}» ذخیره شد.`, "success");
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    if (name === "AbortError") {
      toast("ذخیره روی فایل لغو شد.", "info");
      return;
    }
    const message = err instanceof Error ? err.message : String(err);
    toast(`ذخیره روی فایل اصلی ممکن نشد: ${message}`, "error");
  }
}

function copyReport(): void {
  if (!state.result) return;
  const all = [...state.result.changes, ...state.result.suggestions].sort((a, b) => a.position - b.position);
  if (all.length === 0) {
    toast("گزارشی برای کپی وجود ندارد.", "info");
    return;
  }
  void copyText(formatReportText(all), "گزارش تغییرات کپی شد.");
}

async function handleSettingsImport(file: File): Promise<void> {
  try {
    const text = await file.text();
    const imported = importSettingsJson(text);
    state.settings = imported;
    state.exDraft = null;
    state.exError = null;
    state.settingsError = null;
    state.settingsNotice = "تنظیمات با موفقیت وارد شد.";
    if (!imported.saveInputText) clearSavedInput(storage);
    else saveInput(state.input, storage);
    applyTheme();
    recompute();
    toast("تنظیمات وارد شد.", "success");
  } catch (err) {
    state.settingsNotice = null;
    state.settingsError = err instanceof Error ? err.message : "خواندن فایل تنظیمات ممکن نشد.";
    render();
    toast("فایل تنظیمات معتبر نیست.", "error");
  }
}

// ---------------------------------------------------------------------------
// Header and page shell
// ---------------------------------------------------------------------------

function renderHeader(): string {
  return `
    <header class="topbar">
      <div class="topbar-inner">
        <a class="brand" href="./">
          <div class="brand-mark">${icon("textCursorInput", 22)}</div>
          <div class="brand-text">
            <h1>فاصله‌یار</h1>
          </div>
        </a>
        <div class="header-actions">
          <button class="btn btn-soft header-btn" data-action="set-tab" data-tab="settings">
            ${icon("settings", 16)} <span class="header-btn-label">تنظیمات</span>
          </button>
          <button class="btn btn-soft header-btn" data-action="open-feedback">${icon("flag", 16)} <span class="header-btn-label">ارسال گزارش</span></button>
          <button class="btn btn-soft header-btn" data-action="set-tab" data-tab="help">
            ${icon("circleQuestionMark", 16)} <span class="header-btn-label">راهنما</span>
          </button>
        </div>
      </div>
    </header>`;
}

function renderCurrentTab(): string {
  return state.tab === "settings"
    ? renderSettingsTab(state)
    : state.tab === "help"
      ? renderHelpTab(state)
      : renderWorkspace(state);
}

function renderSaveModal(): string {
  if (!state.confirmSave || !state.file || !state.result) return "";
  return `
    <div class="modal-backdrop" data-modal="save">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="save-modal-title">
        <div class="modal-head">
          <span class="modal-icon">${icon("save", 18)}</span>
          <h2 id="save-modal-title">ذخیره روی فایل اصلی</h2>
        </div>
        <p class="modal-text">
          ${state.file.format === "docx" ? "نسخهٔ اصلاح‌شده" : "متن اصلاح‌شده"} جایگزین محتوای فایل «${escapeHtml(state.file.name)}» می‌شود.
          بخش‌های اصلاح‌نشده، ساختار و قالب‌بندی فایل بدون تغییر می‌مانند.
        </p>
        <div class="modal-actions">
          <button class="btn btn-soft" data-action="save-cancel">${icon("x", 15)} انصراف</button>
          <button class="btn btn-primary" id="save-confirm-btn" data-action="save-confirm">${icon("save", 15)} تأیید و ذخیره</button>
        </div>
      </div>
    </div>`;
}

function renderAppHtml(): string {
  return `
    <div class="app-shell">
      ${renderHeader()}
      <main class="content">${renderCurrentTab()}</main>
      <footer class="footer">
        <div class="footer-inner" dir="ltr">
          <span>© ${new Date().getFullYear()} FaseleYar</span>
          <div class="footer-links">
            <a class="footer-link footer-icon-link" href="https://github.com/fardm/FaseleYar" target="_blank" rel="noopener noreferrer" aria-label="گیت هاب" title="گیت هاب">${icon("github", 16)}</a>
            <a class="footer-link footer-icon-link" href="https://t.me/ifard_ir/" target="_blank" rel="noopener noreferrer" aria-label="تلگرام" title="تلگرام">${icon("send", 16)}</a>
            <a class="footer-link footer-icon-link" href="https://coffeete.ir/ifard" target="_blank" rel="noopener noreferrer" aria-label="دونیت" title="دونیت">${icon("heart", 16)}</a>
          </div>
        </div>
      </footer>
    </div>
    ${renderSaveModal()}
    ${renderFeedbackModal(state)}`;
}

/**
 * Full re-render. Focus, caret and scroll position are restored so typing in an
 * input is not interrupted when a re-render is triggered from it.
 */
function render(): void {
  closeInlineEditor();
  const active = document.activeElement as HTMLElement | null;
  const activeId = active && active.id ? active.id : null;
  let selStart: number | null = null;
  let selEnd: number | null = null;
  if (activeId) {
    const field = active as unknown as HTMLInputElement | HTMLTextAreaElement;
    if (typeof field.selectionStart === "number") {
      selStart = field.selectionStart;
      selEnd = field.selectionEnd;
    }
  }
  const scrollY = window.scrollY;
  // A re-render inside the open feedback modal must not replay its entry
  // animation or reset the modal's own scroll position.
  const prevFeedbackModal = root.querySelector<HTMLElement>(".modal-feedback");
  const prevFeedbackScroll = prevFeedbackModal ? prevFeedbackModal.scrollTop : null;

  root.innerHTML = renderAppHtml();
  root.dataset.ready = "true";

  if (prevFeedbackModal && state.feedbackOpen) {
    root.querySelector<HTMLElement>('.modal-backdrop[data-modal="feedback"]')?.classList.add("is-stable");
    const modal = root.querySelector<HTMLElement>(".modal-feedback");
    if (modal && prevFeedbackScroll !== null) modal.scrollTop = prevFeedbackScroll;
  }

  if (activeId) {
    const el = document.getElementById(activeId) as HTMLInputElement | HTMLTextAreaElement | null;
    if (el && !("disabled" in el && (el as HTMLButtonElement).disabled)) {
      el.focus({ preventScroll: true });
      if (selStart !== null && selEnd !== null) {
        try {
          el.setSelectionRange(selStart, selEnd);
        } catch {
          // some input types (checkbox, radio, file) do not support selection
        }
      }
    }
  }
  // Syncs the input backdrop with the textarea so highlights line up while scrolling.
  const inputTextEl = document.getElementById("input-text") as HTMLTextAreaElement | null;
  const inputBackdrop = document.getElementById("input-backdrop");
  if (inputTextEl && inputBackdrop) {
    const syncBackdrop = () => {
      inputBackdrop.scrollTop = inputTextEl.scrollTop;
      inputBackdrop.scrollLeft = inputTextEl.scrollLeft;
      const scrollbar = inputTextEl.offsetWidth - inputTextEl.clientWidth;
      inputBackdrop.style.insetInlineEnd = `${Math.max(0, scrollbar)}px`;
    };
    syncBackdrop();
    inputTextEl.addEventListener("scroll", syncBackdrop, { passive: true });
  }

  // Keeps the input and output boxes at the same scroll position (normal and compare mode).
  const inputView = document.getElementById("input-view") ?? document.getElementById("input-text");
  const outputView = document.getElementById("output-text");
  if (inputView && outputView) {
    let pendingInput = -1;
    let pendingOutput = -1;
    inputView.addEventListener(
      "scroll",
      () => {
        if (inputView.scrollTop === pendingInput) {
          pendingInput = -1;
          return;
        }
        pendingOutput = inputView.scrollTop;
        outputView.scrollTop = inputView.scrollTop;
        outputView.scrollLeft = inputView.scrollLeft;
      },
      { passive: true },
    );
    outputView.addEventListener(
      "scroll",
      () => {
        if (outputView.scrollTop === pendingOutput) {
          pendingOutput = -1;
          return;
        }
        pendingInput = outputView.scrollTop;
        inputView.scrollTop = outputView.scrollTop;
        inputView.scrollLeft = outputView.scrollLeft;
      },
      { passive: true },
    );
  }

  positionDownloadMenu();

  if (Math.abs(window.scrollY - scrollY) > 1) window.scrollTo(0, scrollY);
}

/** Places the download menu next to its button and keeps it inside the viewport. */
function positionDownloadMenu(): void {
  if (!state.menuOpen) return;
  const button = root.querySelector<HTMLElement>('[data-action="toggle-download-menu"]');
  const menu = root.querySelector<HTMLElement>(".download-menu .menu");
  if (!button || !menu) return;
  const rect = button.getBoundingClientRect();
  const pad = 8;
  const width = Math.max(rect.width, 156);
  menu.style.width = `${Math.round(width)}px`;
  const menuHeight = menu.offsetHeight;
  let left = rect.left;
  left = Math.max(pad, Math.min(left, window.innerWidth - width - pad));
  let top = rect.bottom + 2;
  if (top + menuHeight > window.innerHeight - pad) {
    top = Math.max(pad, rect.top - menuHeight - 2);
  }
  menu.style.position = "fixed";
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
  menu.style.right = "auto";
  menu.style.insetInlineStart = "auto";
}

// ---------------------------------------------------------------------------
// Event handlers
// ---------------------------------------------------------------------------

async function switchTab(tab: TabId): Promise<void> {
  state.tab = tab;
  state.settingsTab = "general";
  state.exDraft = null;
  state.exError = null;
  state.settingsError = null;
  state.settingsNotice = null;
  if (tab === "help") await loadHelpContent(state, render);
  else render();
  window.scrollTo(0, 0);
}

function editException(id: string): void {
  const ex: ExceptionRule | undefined = state.settings.exceptions.find((x) => x.id === id);
  if (!ex) return;
  state.exDraft = {
    id: ex.id,
    type: ex.type,
    phrase: ex.phrase,
    replacement: ex.replacement ?? "",
  };
  state.exError = null;
  render();
  document.querySelector<HTMLFormElement>('[data-form="ex"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
  document.getElementById("ex-phrase")?.focus({ preventScroll: true });
}

function deleteException(id: string): void {
  state.settings.exceptions = state.settings.exceptions.filter((x) => x.id !== id);
  if (state.exDraft?.id === id) {
    state.exDraft = null;
    state.exError = null;
  }
  recompute();
  toast("استثنا حذف شد.", "info");
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function submitExceptionForm(form: HTMLFormElement): void {
  const fd = new FormData(form);
  const val = (k: string) => String(fd.get(k) ?? "").trim();
  const type = val("type") === "force" ? "force" : "ignore";
  const phrase = val("phrase");
  const replacement = val("replacement");
  if (!phrase) {
    state.exError = "عبارت استثنا را وارد کنید.";
    render();
    return;
  }
  if (type === "force" && !replacement) {
    state.exError = "برای حالت «تبدیل کن»، شکل جایگزین را وارد کنید.";
    render();
    return;
  }
  const existing = state.exDraft?.id ? state.settings.exceptions.find((x) => x.id === state.exDraft?.id) : undefined;
  const next: ExceptionRule = {
    id: existing?.id ?? makeId("ex"),
    type,
    phrase,
    replacement: type === "force" ? replacement : undefined,
    enabled: existing ? existing.enabled : true,
  };
  if (existing) {
    state.settings.exceptions = state.settings.exceptions.map((x) => (x.id === existing.id ? next : x));
  } else {
    state.settings.exceptions = [...state.settings.exceptions, next];
  }
  state.exDraft = null;
  state.exError = null;
  recompute();
  toast("استثنا ذخیره شد.", "success");
}

function newExDraft(): ExceptionDraft {
  return { id: null, type: "ignore", phrase: "", replacement: "" };
}

function closeFeedback(): void {
  state.feedbackOpen = false;
  render();
  root.querySelector<HTMLElement>('[data-action="open-feedback"]')?.focus({ preventScroll: true });
}

function handleAction(action: string, el: HTMLElement): void {
  const dataset = el.dataset;
  switch (action) {
    case "fix":
      runFix();
      break;
    case "clear-input":
      state.file = null;
      state.fileSaved = false;
      state.input = "";
      state.result = null;
      state.resultInput = null;
      state.accepted = [];
      state.compare = false;
      sourceHandle = null;
      sourceHadBom = false;
      docxBytes = null;
      if (state.settings.saveInputText) saveInput("", storage);
      render();
      document.getElementById("input-text")?.focus();
      break;
    case "pick-file":
      void pickSourceFile();
      break;
    case "paste":
      void pasteFromClipboard();
      break;
    case "remove-file":
      state.file = null;
      state.fileSaved = false;
      state.input = "";
      state.result = null;
      state.resultInput = null;
      state.accepted = [];
      state.compare = false;
      sourceHandle = null;
      sourceHadBom = false;
      docxBytes = null;
      if (state.settings.saveInputText) saveInput("", storage);
      render();
      toast("فایل و متن ورودی حذف شدند.", "info");
      break;
    case "copy-output":
      if (state.result) void copyText(state.result.text, "متن اصلاح‌شده کپی شد.");
      break;
    case "toggle-download-menu":
      state.menuOpen = !state.menuOpen;
      render();
      break;
    case "download-txt":
      state.menuOpen = false;
      downloadOutput("txt");
      render();
      break;
    case "download-md":
      state.menuOpen = false;
      downloadOutput("md");
      render();
      break;
    case "download-docx":
      state.menuOpen = false;
      render();
      void downloadOutputDocx();
      break;
    case "save-file":
      if (!state.result || !state.file) break;
      state.confirmSave = true;
      render();
      document.getElementById("save-confirm-btn")?.focus();
      break;
    case "save-cancel":
      state.confirmSave = false;
      render();
      break;
    case "open-feedback":
      state.feedbackOpen = true;
      render();
      break;
    case "feedback-close":
      closeFeedback();
      break;
    case "save-confirm":
      state.confirmSave = false;
      render();
      saveToSourceFile();
      break;
    case "toggle-compare":
      state.compare = !state.compare;
      render();
      break;
    case "copy-report":
      copyReport();
      break;
    case "jump-to-word": {
      const pos = Number(dataset.position);
      const len = Number(dataset.length) || 0;
      const changeId = dataset.id;
      if (!Number.isFinite(pos)) break;
      const inputText = document.getElementById("input-text") as HTMLTextAreaElement | null;
      if (inputText) {
        const end = Math.min(inputText.value.length, pos + Math.max(1, len));
        inputText.focus();
        inputText.setSelectionRange(pos, end);
        inputText.classList.add("is-flashing");
        const outputText = document.getElementById("output-text");
        let restoreOutput: (() => void) | null = null;
        if (outputText && state.result) {
          const corr = [...state.result.changes, ...state.result.suggestions].find((c) => c.id === changeId);
          if (corr) {
            let delta = 0;
            const sorted = [...state.result.changes, ...state.result.suggestions].sort((a, b) => a.position - b.position);
            for (const c of sorted) {
              if (c.position >= corr.position) break;
              if (c.applied) delta += c.corrected.length - c.original.length;
            }
            const outPos = corr.position + delta;
            const outLen = corr.applied ? corr.corrected.length : corr.original.length;
            const text = outputText.textContent || "";
            const originalHtml = outputText.innerHTML;
            const before = text.slice(0, outPos);
            const word = text.slice(outPos, outPos + outLen);
            const after = text.slice(outPos + outLen);
            outputText.innerHTML = escapeHtml(before) + '<span class="temp-highlight">' + escapeHtml(word) + "</span>" + escapeHtml(after);
            restoreOutput = () => {
              outputText.innerHTML = originalHtml;
            };
          }
        }
        window.setTimeout(() => {
          inputText.classList.remove("is-flashing");
          inputText.setSelectionRange(pos, pos);
          if (restoreOutput) restoreOutput();
        }, 2000);
        break;
      }
      const inputView = document.getElementById("input-view");
      if (inputView) {
        let target = null;
        if (changeId) target = inputView.querySelector('mark.diff-old[data-change-id="' + changeId + '"]');
        if (!target) {
          const marks = Array.from(inputView.querySelectorAll("mark.diff-old"));
          target = marks[0] || null;
        }
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "center" });
          target.classList.add("temp-highlight");
        }
        const outputView = document.getElementById("output-text");
        if (outputView && changeId) {
          const outTarget = outputView.querySelector('mark.diff-new[data-change-id="' + changeId + '"]');
          if (outTarget) outTarget.classList.add("temp-highlight");
        }
        window.setTimeout(() => {
          if (target) target.classList.remove("temp-highlight");
          const outputView2 = document.getElementById("output-text");
          if (outputView2 && changeId) {
            const outTarget2 = outputView2.querySelector('mark.diff-new[data-change-id="' + changeId + '"]');
            if (outTarget2) outTarget2.classList.remove("temp-highlight");
          }
        }, 2000);
      }
      break;
    }
    case "accept-suggestion":
      if (dataset.id) acceptSuggestion(dataset.id);
      break;
    case "accept-all":
      acceptAllSuggestions();
      break;
    case "view-details":
      state.reportSort = { column: "status", dir: "desc" };
      render();
      window.setTimeout(() => {
        const target = document.querySelector(".table-wrap") ?? document.querySelector(".changes-table");
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 50);
      break;
    case "set-cat":
      state.filter.category = (dataset.cat as Category | "all") ?? "all";
      render();
      break;
    case "sort-report": {
      const col =
        dataset.sort === "category" || dataset.sort === "confidence" || dataset.sort === "status"
          ? (dataset.sort as "category" | "confidence" | "status")
          : null;
      if (!col) break;
      if (state.reportSort.column !== col) {
        state.reportSort = { column: col, dir: "asc" };
      } else if (state.reportSort.dir === "asc") {
        state.reportSort = { column: col, dir: "desc" };
      } else {
        state.reportSort = { column: null, dir: "asc" };
      }
      render();
      break;
    }
    case "set-tab":
      if (dataset.tab === "workspace" || dataset.tab === "settings" || dataset.tab === "help") switchTab(dataset.tab);
      break;
    case "set-settings-tab": {
      const stab = dataset.stab as SettingsTab | undefined;
      if (stab === "general" || stab === "exceptions") {
        state.settingsTab = stab;
        state.exDraft = null;
        state.exError = null;
        state.settingsError = null;
        state.settingsNotice = null;
        render();
        window.scrollTo(0, 0);
      }
      break;
    }
    case "cycle-theme": {
      const next = resolvedTheme() === "dark" ? "light" : "dark";
      state.settings.theme = next;
      applyTheme();
      persistSettings();
      render();
      toast(`تم ${THEME_COLORS[next]} فعال شد.`, "info");
      break;
    }
    case "set-theme": {
      const t = dataset.theme;
      if (t === "light" || t === "dark" || t === "system") {
        state.settings.theme = t;
        applyTheme();
        persistSettings();
        render();
      }
      break;
    }
    case "ex-new":
      state.exDraft = newExDraft();
      state.exError = null;
      render();
      document.querySelector<HTMLFormElement>('[data-form="ex"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
      document.getElementById("ex-phrase")?.focus({ preventScroll: true });
      break;
    case "ex-edit":
      if (dataset.id) editException(dataset.id);
      break;
    case "ex-delete":
      if (dataset.id) deleteException(dataset.id);
      break;
    case "ex-cancel":
      state.exDraft = null;
      state.exError = null;
      render();
      break;
    case "export-settings":
      downloadBlob("fasele-yar-settings.json", exportSettingsJson(state.settings), "application/json;charset=utf-8");
      state.settingsNotice = "فایل تنظیمات دانلود شد.";
      state.settingsError = null;
      render();
      toast("فایل تنظیمات دانلود شد.", "success");
      break;
    case "pick-settings-file":
      document.getElementById("settings-file-input")?.click();
      break;
    case "reset-settings":
      if (!window.confirm("همه تنظیمات (استثناها، دسته‌ها و ظاهر) به حالت پیش‌فرض برگردد؟")) break;
      state.settings = defaultSettings();
      clearSavedInput(storage);
      state.exDraft = null;
      state.exError = null;
      state.settingsNotice = "تنظیمات به حالت پیش‌فرض برگشت.";
      state.settingsError = null;
      applyTheme();
      recompute();
      toast("تنظیمات به حالت پیش‌فرض برگشت.", "info");
      break;
    default:
      break;
  }
}

function handleChange(target: HTMLInputElement | HTMLSelectElement): void {
  const dataInput = target.dataset.input;
  if (dataInput === "file" && target instanceof HTMLInputElement) {
    const file = target.files?.[0];
    target.value = "";
    if (file) void handleDocumentFile(file);
    return;
  }
  if (dataInput === "settings-file" && target instanceof HTMLInputElement) {
    const file = target.files?.[0];
    target.value = "";
    if (file) void handleSettingsImport(file);
    return;
  }
  const change = target.dataset.change;
  if (change === "ex-toggle") {
    const id = target.dataset.id;
    state.settings.exceptions = state.settings.exceptions.map((x) =>
      x.id === id ? { ...x, enabled: (target as HTMLInputElement).checked } : x,
    );
    recompute();
    return;
  }
  if (change === "toggle-category") {
    const cat = target.dataset.cat as Category | undefined;
    if (cat && cat in state.settings.categories) {
      state.settings.categories[cat] = (target as HTMLInputElement).checked;
      recompute();
    }
    return;
  }
  if (change === "toggle-norm-sub") {
    const sub = target.dataset.sub as keyof typeof state.settings.normalizationSub | undefined;
    if (sub && sub in state.settings.normalizationSub) {
      state.settings.normalizationSub[sub] = (target as HTMLInputElement).checked;
      recompute();
    }
    return;
  }
  if (target.id === "ex-type") {
    const field = document.getElementById("ex-replacement-field");
    if (field) field.hidden = target.value !== "force";
  }
}

function bindEvents(): void {
  root.addEventListener("click", (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    if (target.matches('.modal-backdrop[data-modal="feedback"]')) {
      closeFeedback();
      return;
    }
    const actionEl = target.closest<HTMLElement>("[data-action]");
    const insideMenu = !!target.closest("[data-menu='download']");
    if (state.menuOpen && (!actionEl || actionEl.dataset.action !== "toggle-download-menu") && !insideMenu) {
      state.menuOpen = false;
      if (!actionEl || !root.contains(actionEl) || (actionEl as HTMLButtonElement).disabled) {
        render();
        return;
      }
    }
    const editLabel = target.closest<HTMLElement>(".edit-label");
    if (editLabel && editLabel.dataset.changeId && root.contains(editLabel)) {
      openEditMenu(editLabel);
      return;
    }
    if (!actionEl || !root.contains(actionEl)) return;
    const action = actionEl.dataset.action;
    if (action && !insideMenu && action !== "toggle-download-menu" && state.menuOpen) state.menuOpen = false;
    if (!action) return;
    if ((actionEl as HTMLButtonElement).disabled) return;
    handleAction(action, actionEl);
  });

  root.addEventListener("input", (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    const kind = target.dataset.input;
    if (kind === "main" && target.isContentEditable) {
      onMainInput(target.textContent ?? "");
      return;
    }
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    if (kind === "main") {
      onMainInput(target.value);
    } else if (kind === "search") {
      state.filter.query = target.value;
      render();
    }
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && state.feedbackOpen) {
      ev.preventDefault();
      closeFeedback();
    }
  });

  root.addEventListener("dragover", (ev) => {
    const dz = (ev.target as HTMLElement | null)?.closest?.(".dropzone");
    if (!dz || !ev.dataTransfer) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = "copy";
    dz.classList.add("is-dragging");
  });

  root.addEventListener("dragleave", (ev) => {
    const dz = (ev.target as HTMLElement | null)?.closest?.(".dropzone");
    if (!dz) return;
    const next = ev.relatedTarget as Node | null;
    if (next && dz.contains(next)) return;
    dz.classList.remove("is-dragging");
  });

  root.addEventListener("drop", (ev) => {
    const dz = (ev.target as HTMLElement | null)?.closest?.(".dropzone");
    if (!dz) return;
    ev.preventDefault();
    dz.classList.remove("is-dragging");
    const file = ev.dataTransfer?.files?.[0];
    const item = ev.dataTransfer?.items?.[0] as HandleDropItem | undefined;
    if (file) void handleDroppedFile(file, item);
    else toast("فایلی برای خواندن پیدا نشد.", "error");
  });

  root.addEventListener("change", (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) handleChange(target);
  });

  root.addEventListener("submit", (ev) => {
    const form = ev.target as HTMLFormElement | null;
    if (!form || !(form instanceof HTMLFormElement)) return;
    const kind = form.dataset.form;
    if (kind === "ex") {
      ev.preventDefault();
      submitExceptionForm(form);
    }
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

export function initApp(rootEl: HTMLElement): void {
  root = rootEl;
  state = createInitialState();

  toastLayer = document.createElement("div");
  toastLayer.className = "toast-layer";
  toastLayer.setAttribute("aria-live", "polite");
  document.body.appendChild(toastLayer);

  applyTheme();
  if (DARK_MQ) {
    const onChange = () => {
      if (state.settings.theme === "system") applyTheme();
    };
    if (typeof DARK_MQ.addEventListener === "function") DARK_MQ.addEventListener("change", onChange);
    else if (typeof (DARK_MQ as unknown as { addListener?: (cb: () => void) => void }).addListener === "function") {
      (DARK_MQ as unknown as { addListener: (cb: () => void) => void }).addListener(onChange);
    }
  }

  // Stop the browser from opening a dropped file when it lands outside the dropzone.
  window.addEventListener("dragover", (ev) => {
    if (ev.dataTransfer && Array.from(ev.dataTransfer.types).includes("Files")) ev.preventDefault();
  });
  window.addEventListener("drop", (ev) => {
    if (ev.dataTransfer && Array.from(ev.dataTransfer.types).includes("Files")) ev.preventDefault();
  });

  const repositionMenu = () => {
    if (state.menuOpen) positionDownloadMenu();
  };
  window.addEventListener("resize", repositionMenu);
  window.addEventListener("scroll", repositionMenu, true);

  bindEvents();
  render();
}
