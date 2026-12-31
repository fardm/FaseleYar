import { escapeHtml, fa } from "./format";
import { icon } from "./icons";
import type { AppState, FeedbackRow } from "./state";

/** Public Telegram chat that receives reports. The report text is pasted from the clipboard. */
export const TELEGRAM_DIRECT_URL = "https://t.me/ifard_ir?direct";

/** GitHub repository of the project, taken from the official project links. */
export const GITHUB_REPO = "fardm/FaseleYar";

export const FEEDBACK_TITLE = "گزارش | فاصله‌یار";

export const FEEDBACK_DESCRIPTION = "اگر عبارتی به‌اشتباه اصلاح شده یا واژه‌ای اصلاح نشده آن را گزارش کنید.";

/** Builds the plain-text report body without the title. Empty rows/notes are omitted. */
export function buildFeedbackBody(rows: Array<Pick<FeedbackRow, "word" | "note">>): string {
  const items = rows
    .map((r) => ({ word: r.word.trim(), note: r.note.trim() }))
    .filter((r) => r.word !== "");
  if (items.length === 0) return "";
  const blocks = items.map((r, i) => {
    const lines = [`${fa(i + 1)}. ${r.word}`];
    if (r.note) lines.push(r.note);
    return lines.join("\n");
  });
  return blocks.join("\n\n");
}

/** Builds the plain-text report message used in Telegram, with the report title. */
export function buildFeedbackMessage(rows: Array<Pick<FeedbackRow, "word" | "note">>): string {
  const body = buildFeedbackBody(rows);
  if (!body) return "";
  return `${FEEDBACK_TITLE}\n\n${body}`;
}

/** GitHub "new issue" URL with a prefilled title and body. */
export function buildGithubIssueUrl(message: string): string {
  const title = encodeURIComponent(FEEDBACK_TITLE);
  const body = encodeURIComponent(message);
  return `https://github.com/${GITHUB_REPO}/issues/new?title=${title}&body=${body}`;
}

export function renderFeedbackModal(state: AppState): string {
  if (!state.feedbackOpen) return "";
  const rows = state.feedbackRows;
  const rowHtml = rows
    .map(
      (row, i) => `
      <div class="feedback-row">
        <div class="feedback-row-head">
          <span class="feedback-row-title">مورد ${fa(i + 1)}</span>
          <button class="icon-btn sm danger feedback-remove" type="button" data-action="feedback-remove" data-id="${escapeHtml(row.id)}" title="حذف" aria-label="حذف ردیف" ${rows.length === 1 ? "disabled" : ""}>${icon("trash", 15)}</button>
        </div>
        <div class="feedback-row-fields">
          <input id="fb-word-${i}" class="feedback-input feedback-word" data-input="feedback-word" data-id="${escapeHtml(row.id)}" type="text" value="${escapeHtml(row.word)}" placeholder="واژه یا عبارت" aria-label="واژه یا عبارت" autocomplete="off" />
          <input id="fb-note-${i}" class="feedback-input" data-input="feedback-note" data-id="${escapeHtml(row.id)}" type="text" value="${escapeHtml(row.note)}" placeholder="توضیحات (اختیاری)" aria-label="توضیحات" autocomplete="off" />
        </div>
      </div>`,
    )
    .join("");

  return `
    <div class="modal-backdrop" data-modal="feedback">
      <div class="modal modal-feedback" role="dialog" aria-modal="true" aria-labelledby="feedback-modal-title">
        <div class="modal-head">
          <span class="modal-icon">${icon("flag", 18)}</span>
          <h2 id="feedback-modal-title">ارسال گزارش</h2>
          <button class="icon-btn modal-close" type="button" data-action="feedback-close" title="بستن" aria-label="بستن">${icon("x", 16)}</button>
        </div>
        <p class="modal-text feedback-desc">${FEEDBACK_DESCRIPTION}</p>
        <div class="feedback-rows">${rowHtml}</div>
        <button class="btn btn-soft feedback-add" type="button" data-action="feedback-add">${icon("plus", 15)} افزودن مورد جدید</button>
        ${state.feedbackError ? `<p class="form-error">${icon("warning", 15)} ${escapeHtml(state.feedbackError)}</p>` : ""}
        <div class="feedback-send-box">
          <div class="feedback-method">
            <div class="feedback-method-head">
              <span class="feedback-method-icon" aria-hidden="true">${icon("send", 15)}</span>
              <span class="feedback-method-title">تلگرام</span>
            </div>
            <p class="feedback-method-desc">گزارش را در دایرکت تلگرام ارسال کنید.</p>
            <button class="btn btn-soft feedback-method-btn" type="button" data-action="feedback-telegram" id="feedback-telegram-btn">ارسال در تلگرام</button>
          </div>
          <div class="feedback-method-divider" role="separator"></div>
          <div class="feedback-method">
            <div class="feedback-method-head">
              <span class="feedback-method-icon" aria-hidden="true">${icon("github", 15)}</span>
              <span class="feedback-method-title">گیت‌هاب</span>
            </div>
            <p class="feedback-method-desc">گزارش را در گیت‌هاب ثبت کنید.</p>
            <button class="btn btn-soft feedback-method-btn" type="button" data-action="feedback-github" id="feedback-github-btn">ارسال در گیت‌هاب</button>
          </div>
        </div>
      </div>
    </div>
    ${state.telegramConfirmOpen ? renderTelegramConfirmModal() : ""}`;
}

function renderTelegramConfirmModal(): string {
  return `
    <div class="modal-backdrop modal-backdrop-top" data-modal="telegram-confirm">
      <div class="modal modal-telegram-confirm" role="dialog" aria-modal="true" aria-labelledby="telegram-confirm-title">
        <div class="modal-head">
          <span class="modal-icon modal-icon-success" aria-hidden="true">${icon("check", 18)}</span>
          <h2 id="telegram-confirm-title">گزارش کپی شد!</h2>
        </div>
        <div class="telegram-confirm-status">
          <span class="spinner" role="status" aria-label="در حال انتقال"></span>
          <span>در حال انتقال به دایرکت تلگرام هستید.</span>
        </div>
        <div class="telegram-guide">
          <p class="telegram-guide-title">در تلگرام چه کار کنید؟</p>
          <p class="telegram-guide-text">متن کپی‌شده را در کادر پیام جای‌گذاری (Paste) کنید و ارسال کنید.</p>
        </div>
        <button class="btn btn-primary telegram-confirm-btn" type="button" data-action="telegram-confirm" id="telegram-confirm-btn">متوجه شدم</button>
      </div>
    </div>`;
}
