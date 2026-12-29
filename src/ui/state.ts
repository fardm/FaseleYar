import type { Category, ExceptionType, FixResult, PreferenceMode } from "../core/types";
import type { AppSettings } from "../preferences/settings";

export type TabId = "workspace" | "settings";

export type SettingsTab = "general" | "preferences" | "exceptions";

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

export interface PrefDraft {
  id: string | null;
  title: string;
  joined: string;
  zwnj: string;
  space: string;
  custom: string;
  selected: PreferenceMode;
}

export interface ExceptionDraft {
  id: string | null;
  type: ExceptionType;
  phrase: string;
  replacement: string;
  note: string;
}

export interface AppState {
  settings: AppSettings;
  tab: TabId;
  settingsTab: SettingsTab;
  input: string;
  file: SourceFileInfo | null;
  result: FixResult | null;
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
  busy: boolean;
  prefDraft: PrefDraft | null;
  prefError: string | null;
  exDraft: ExceptionDraft | null;
  exError: string | null;
  settingsError: string | null;
  settingsNotice: string | null;
}
