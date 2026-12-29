import { countWords, escapeHtml, faNum, formatBytes } from "./format";
import { icon } from "./icons";
import { renderCompare, renderReport } from "./report";
import type { AppState } from "./state";

function renderFileInfo(state: AppState): string {
  if (!state.file) return "";
  const f = state.file;
  const fmtLabel = f.format === "txt" ? "TXT" : "Markdown";
  return `
    <div class="file-chip">
      ${icon("fileText", 16)}
      <span class="file-name" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span>
      <span class="file-meta">${fmtLabel} · ${formatBytes(f.size)}</span>
      <button class="icon-btn danger sm" data-action="remove-file" title="حذف فایل" aria-label="حذف فایل">${icon("x", 14)}</button>
    </div>`;
}

export function renderWorkspace(state: AppState): string {
  const res = state.result;
  const hasInput = state.input.trim().length > 0;
  const words = countWords(state.input);
  const outputBadge = state.busy
    ? `<span class="badge badge-busy"><span class="spinner sm"></span> در حال پردازش</span>`
    : res
      ? `<span class="badge badge-ok">${icon("check", 12)} آماده</span>`
      : `<span class="badge">خروجی</span>`;

  const outputBody = res
    ? `<pre class="output-area" id="output-text" tabindex="0" aria-label="متن اصلاح‌شده">${escapeHtml(res.text) || '<span class="muted">(متن خالی)</span>'}</pre>`
    : `<div class="empty-state">
        ${icon("wand", 28)}
        <p>${state.busy ? "در حال اصلاح متن…" : "متن اصلاح‌شده اینجا نمایش داده می‌شود."}</p>
        <span class="muted">پس از زدن دکمه «اصلاح متن»، نتیجه و گزارش تغییرات را می‌بینید.</span>
      </div>`;

  const downloadMenu = `
    <div class="download-menu" data-menu="download">
      <button class="btn btn-soft" data-action="toggle-download-menu" aria-haspopup="menu" aria-expanded="${state.menuOpen}" ${res ? "" : "disabled"}>${icon("download", 16)} دانلود ${icon("chevronDown", 14)}</button>
      ${
        state.menuOpen && res
          ? `<div class="menu" role="menu" aria-label="قالب دانلود">
              <button class="menu-item" role="menuitem" data-action="download-txt" data-menu="download">${icon("fileDown", 16)}<span>دانلود TXT</span></button>
              <button class="menu-item" role="menuitem" data-action="download-md" data-menu="download">${icon("fileText", 16)}<span>دانلود Markdown (MD)</span></button>
            </div>`
          : ""
      }
    </div>`;

  return `
    <section class="workspace" aria-label="فضای اصلاح متن">
      <div class="toolbar">
        <div class="toolbar-right">
          <button class="btn" data-action="pick-file">${icon("upload", 16)} وارد کردن فایل</button>
          <input type="file" id="file-input" data-input="file" accept=".txt,.md,.markdown,text/plain,text/markdown" hidden />
          ${renderFileInfo(state)}
        </div>
        <div class="toolbar-left">
          <span class="hint">${icon("info", 14)} قالب‌های پشتیبانی‌شده: TXT، MD، MARKDOWN</span>
        </div>
      </div>

      <div class="editor-grid">
        <div class="panel">
          <div class="panel-head">
            <div class="panel-title">${icon("fileText", 18)}<span>متن ورودی</span></div>
            <div class="panel-meta">
              <span class="counter" id="char-count">${faNum(state.input.length)} کاراکتر</span>
              <span class="counter" id="word-count">${faNum(words)} کلمه</span>
              <button class="icon-btn" data-action="clear-input" title="پاک کردن متن" aria-label="پاک کردن متن" ${hasInput ? "" : "disabled"}>${icon("trash", 16)}</button>
            </div>
          </div>
          <textarea
            id="input-text"
            data-input="main"
            class="editor-area"
            dir="rtl"
            lang="fa"
            spellcheck="false"
            autocomplete="off"
            placeholder="متن فارسی خود را اینجا بنویسید یا بچسبانید…"
            aria-label="متن ورودی"
          >${escapeHtml(state.input)}</textarea>
        </div>

        <div class="panel">
          <div class="panel-head">
            <div class="panel-title">${icon("sparkles", 18)}<span>متن اصلاح‌شده</span>${outputBadge}</div>
            <div class="panel-meta">
              <button class="icon-btn" data-action="copy-output" title="کپی متن اصلاح‌شده" aria-label="کپی متن اصلاح‌شده" ${res ? "" : "disabled"}>${icon("copy", 16)}</button>
            </div>
          </div>
          <div class="output-wrap">${outputBody}</div>
        </div>
      </div>

      <div class="action-bar">
        <button class="btn btn-primary btn-lg" data-action="fix" ${state.busy || !hasInput ? "disabled" : ""}>
          ${state.busy ? '<span class="spinner sm"></span> در حال اصلاح…' : `${icon("wand", 18)} اصلاح متن`}
        </button>
        <div class="action-secondary">
          <button class="btn" data-action="swap" title="جابه‌جایی متن ورودی و خروجی" ${res ? "" : "disabled"}>${icon("arrowLeftRight", 16)} جابه‌جایی ورودی و خروجی</button>
          <button class="btn ${state.compare ? "is-active" : ""}" data-action="toggle-compare" aria-pressed="${state.compare}" ${res ? "" : "disabled"}>${icon("fileCode", 16)} مقایسه</button>
          ${downloadMenu}
        </div>
      </div>

      ${renderCompare(state)}
      ${renderReport(state)}
    </section>`;
}
