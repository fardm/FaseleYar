import type { Category, ExceptionType, FixResult } from "../core/types";
import type { AppSettings } from "../preferences/settings";

export type TabId = "workspace" | "settings";

export type FeedbackKind = "error" | "word";

export interface FeedbackRow {
  id: string;
  word: string;
  note: string;
}

export type SettingsTab = "general" | "exceptions";

export type SourceFormat = "txt" | "md" | "markdown";

export interface SourceFileInfo {
  name: string;
  size: number;
  format: SourceFormat;
}

export interface ReportFilterState {
  category: Category | "all";
  kind: "all" | "applied" | "suggested";
  query: string;
}

export type ReportSortColumn = "category" | "confidence" | "status" | null;

export interface ReportSortState {
  column: ReportSortColumn;
  dir: "asc" | "desc";
}

export interface ExceptionDraft {
  id: string | null;
  type: ExceptionType;
  phrase: string;
  replacement: string;
}

export interface AppState {
  settings: AppSettings;
  tab: TabId;
  settingsTab: SettingsTab;
  input: string;
  file: SourceFileInfo | null;
  result: FixResult | null;
  /** The input text that produced `result`; used to tell when the output is stale */
  resultInput: string | null;
  /** True when the corrected text was written back to the opened file */
  fileSaved: boolean;
  /** Ids of suggestions the user accepted */
  accepted: string[];
  filter: ReportFilterState;
  reportSort: ReportSortState;
  compare: boolean;
  /** Manual text overrides keyed by correction id; applied on top of engine output. */
  manualOverrides: Record<string, string>;
  /** Download format menu in the action bar */
  menuOpen: boolean;
  /** Confirmation modal before overwriting the source file */
  confirmSave: boolean;
  /** Report / word-suggestion modal */
  feedbackOpen: boolean;
  feedbackKind: FeedbackKind;
  feedbackRows: FeedbackRow[];
  feedbackError: string | null;
  /** True after the report text was copied successfully; cleared on any form change */
  feedbackCopied: boolean;
  /** Shows the temporary "کپی شد" label on the copy button */
  feedbackJustCopied: boolean;
  busy: boolean;
  exDraft: ExceptionDraft | null;
  exError: string | null;
  settingsError: string | null;
  settingsNotice: string | null;
}
