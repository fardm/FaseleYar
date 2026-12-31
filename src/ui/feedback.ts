import { escapeHtml, fa } from "./format";
import { icon } from "./icons";
import type { AppState, FeedbackKind, FeedbackRow } from "./state";

/** Public Telegram chat that receives reports. The report text is pasted from the clipboard. */
export const TELEGRAM_DIRECT_URL = "https://t.me/ifard_ir?direct";

/** GitHub repository of the project, taken from the official project links. */
export const GITHUB_REPO = "fardm/FaseleYar";

export const FEEDBACK_GUIDE =
  "پس از تکمیل گزارش، روی دکمه کپی گزارش کلیک کنید. سپس می‌توانید گزارش را از طریق تلگرام یا گیت‌هاب ارسال کنید.";

export const FEEDBACK_TITLES: Record<FeedbackKind, string> = {
  error: "گزارش اشتباه | فاصله‌یار",
  word: "پیشنهاد واژه جدید | فاصله‌یار",
};

export const FEEDBACK_DESCRIPTIONS: Record<FeedbackKind, string> = {
  error: "اگر واژه یا عبارتی به‌اشتباه اصلاح شده آن را گزارش کنید.",
  word: "اگر واژه‌ای اصلاح نشده آن را پیشنهاد دهید تا به فهرست واژه‌ها اضافه شود.",
};

/** Builds the plain-text report message. Empty rows/notes are omitted. */
export function buildFeedbackMessage(kind: FeedbackKind, rows: Array<Pick<FeedbackRow, "word" | "note">>): string {
  const items = rows
    .map((r) => ({ word: r.word.trim(), note: r.note.trim() }))
    .filter((r) => r.word !== "");
  if (items.length === 0) return "";
  const blocks = items.map((r, i) => {
    const lines = [`${fa(i + 1)}. ${r.word}`];
    if (r.note) lines.push(r.note);
    return lines.join("\n");
  });
  return `${FEEDBACK_TITLES[kind]}\n\n${blocks.join("\n\n")}`;
}

/** GitHub "new issue" URL with a prefilled title and body. */
export function buildGithubIssueUrl(kind: FeedbackKind, message: string): string {
  const title = encodeURIComponent(FEEDBACK_TITLES[kind]);
  const body = encodeURIComponent(message);
  return `https://github.com/${GITHUB_REPO}/issues/new?title=${title}&body=${body}`;
}

export function renderFeedbackModal(state: AppState): string {
  if (!state.feedbackOpen) return "";
  const kind = state.feedbackKind;
  const rows = state.feedbackRows;
  const hasWord = rows.some((r) => r.word.trim() !== "");
  const canSend = hasWord && state.feedbackCopied;
  const rowHtml = rows
    .map(
      (row, i) => `
      <div class="feedback-row">
        <input id="fb-word-${i}" class="feedback-input feedback-word" data-input="feedback-word" data-id="${escapeHtml(row.id)}" type="text" value="${escapeHtml(row.word)}" placeholder="واژه یا عبارت" aria-label="واژه یا عبارت" autocomplete="off" />
        <input id="fb-note-${i}" class="feedback-input" data-input="feedback-note" data-id="${escapeHtml(row.id)}" type="text" value="${escapeHtml(row.note)}" placeholder="توضیحات (اختیاری)" aria-label="توضیحات" autocomplete="off" />
        <button class="icon-btn danger" type="button" data-action="feedback-remove" data-id="${escapeHtml(row.id)}" title="حذف" aria-label="حذف ردیف" ${rows.length === 1 ? "disabled" : ""}>${icon("trash", 16)}</button>
      </div>`,
    )
    .join("");

  const copyLabel = state.feedbackJustCopied ? "کپی شد" : "کپی گزارش";
  const copyIcon = state.feedbackJustCopied ? "check" : "copy";

  return `
    <div class="modal-backdrop" data-modal="feedback">
      <div class="modal modal-feedback" role="dialog" aria-modal="true" aria-labelledby="feedback-modal-title">
        <div class="modal-head">
          <span class="modal-icon">${icon("flag", 18)}</span>
          <h2 id="feedback-modal-title">ارسال گزارش</h2>
          <button class="icon-btn modal-close" type="button" data-action="feedback-close" title="بستن" aria-label="بستن">${icon("x", 16)}</button>
        </div>
        <div class="subtabs" role="tablist" aria-label="نوع گزارش">
          <button class="subtab ${kind === "error" ? "active" : ""}" type="button" role="tab" aria-selected="${kind === "error"}" data-action="feedback-kind" data-kind="error">گزارش اشتباه</button>
          <button class="subtab ${kind === "word" ? "active" : ""}" type="button" role="tab" aria-selected="${kind === "word"}" data-action="feedback-kind" data-kind="word">پیشنهاد واژه جدید</button>
        </div>
        <p class="modal-text feedback-desc">${FEEDBACK_DESCRIPTIONS[kind]}</p>
        <div class="feedback-rows">${rowHtml}</div>
        <button class="btn btn-soft feedback-add" type="button" data-action="feedback-add">${icon("plus", 15)} افزودن مورد</button>
        <p class="modal-text feedback-guide">${FEEDBACK_GUIDE}</p>
        ${state.feedbackError ? `<p class="form-error">${icon("warning", 15)} ${escapeHtml(state.feedbackError)}</p>` : ""}
        <div class="modal-actions feedback-actions">
          <button class="btn btn-primary" type="button" data-action="feedback-copy" id="feedback-copy-btn" ${hasWord ? "" : "disabled"}>${icon(copyIcon, 15)} ${copyLabel}</button>
        </div>
        <div class="feedback-send-row">
          <button class="btn btn-soft" type="button" data-action="feedback-telegram" id="feedback-telegram-btn" ${canSend ? "" : "disabled"}>${icon("send", 15)} ارسال به تلگرام</button>
          <button class="btn btn-soft" type="button" data-action="feedback-github" id="feedback-github-btn" ${canSend ? "" : "disabled"}>${icon("github", 15)} ارسال در گیت‌هاب</button>
        </div>
      </div>
    </div>`;
}
