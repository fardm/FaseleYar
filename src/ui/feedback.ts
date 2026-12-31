import { icon } from "./icons";
import type { AppState } from "./state";

/** Direct Telegram chat of the project. */
export const TELEGRAM_DIRECT_URL = "https://t.me/ifard_ir?direct";

/** GitHub Issues page of the project. */
export const GITHUB_ISSUES_URL = "https://github.com/fardm/FaseleYar/issues/new";

export function renderFeedbackModal(state: AppState): string {
  if (!state.feedbackOpen) return "";
  return `
    <div class="modal-backdrop" data-modal="feedback">
      <div class="modal modal-feedback modal-feedback-simple" role="dialog" aria-modal="true" aria-labelledby="feedback-modal-title">
        <div class="modal-head">
          <span class="modal-icon">${icon("flag", 18)}</span>
          <h2 id="feedback-modal-title">ارسال گزارش</h2>
          <button class="icon-btn modal-close" type="button" data-action="feedback-close" title="بستن" aria-label="بستن">${icon("x", 16)}</button>
        </div>
        <p class="modal-text">اگر عبارتی به‌اشتباه اصلاح شده یا واژه‌ای اصلاح نشده آن را گزارش کنید.</p>
        <div class="feedback-simple-actions">
          <a class="btn btn-soft feedback-simple-btn" href="${TELEGRAM_DIRECT_URL}" target="_blank" rel="noopener noreferrer">${icon("send", 16)} ارسال پیام در تلگرام</a>
          <a class="btn btn-soft feedback-simple-btn" href="${GITHUB_ISSUES_URL}" target="_blank" rel="noopener noreferrer">${icon("github", 16)} ثبت گزارش در گیت هاب</a>
        </div>
      </div>
    </div>`;
}