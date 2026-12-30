import { countWords, escapeHtml, faNum, formatBytes } from "./format";
import { icon } from "./icons";
import { buildCompareHtml, renderReport } from "./report";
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

function renderDropzone(): string {
  return `
    <div class="dropzone" data-dropzone>
      <div class="dropzone-top">
        <span class="dropzone-icon">${icon("upload", 17)}</span>
        <span class="dropzone-title">فایل را اینجا رها کنید</span>
        <span class="dropzone-hint">فرمت‌های پشتیبانی‌شده: TXT، MD</span>
      </div>
      <div class="dropzone-actions">
        <button class="btn btn-soft btn-sm" data-action="pick-file">${icon("folderOpen", 15)} انتخاب از حافظه</button>
        <input type="file" id="file-input" data-input="file" accept=".txt,.md,.markdown,text/plain,text/markdown" hidden />
      </div>
    </div>`;
}

export function renderWorkspace(state: AppState): string {
  const res = state.result;
  const hasInput = state.input.trim().length > 0;
  const words = countWords(state.input);
  const stale = res && state.resultInput !== null && state.input !== state.resultInput;
  const outputBadge = state.busy
    ? `<span class="badge badge-busy"><span class="spinner sm"></span> در حال پردازش</span>`
    : stale
      ? `<span class="badge badge-warn" id="output-stale">مربوط به نسخه قبلی ورودی</span>`
      : res
        ? `<span class="badge" id="output-stale" hidden></span>`
        : "";

  const compareHtml = res && state.compare ? buildCompareHtml(state.input, res.changes) : null;

  // The input is always a plain textarea, so editing keeps newlines and spaces intact.
  // A backdrop layer behind it shows the colored changes while the textarea text stays transparent.
  const backdropHtml = (compareHtml ? compareHtml.oldHtml : escapeHtml(state.input)) + (state.input.endsWith("\n") ? "\n" : "");
  const inputBody = `<div class="editor-wrap">
            <pre class="editor-backdrop" id="input-backdrop" aria-hidden="true">${backdropHtml}</pre>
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
          </div>`;

  const outputBody = res
    ? `<pre class="output-area" id="output-text" tabindex="0" aria-label="متن اصلاح‌شده">${
        compareHtml ? compareHtml.newHtml || '<span class="muted">(متن خالی)</span>' : escapeHtml(res.text) || '<span class="muted">(متن خالی)</span>'
      }</pre>`
    : `<div class="empty-state">
        ${icon("wand", 28)}
        <p>${state.busy ? "در حال اصلاح متن…" : "متن اصلاح‌شده اینجا نمایش داده می‌شود."}</p>
      </div>`;

  const downloadMenu = `
    <div class="download-menu" data-menu="download">
      <button class="btn btn-sm btn-soft" data-action="toggle-download-menu" aria-haspopup="menu" aria-expanded="${state.menuOpen}" ${res ? "" : "disabled"}>${icon("download", 14)} دانلود ${icon("chevronDown", 13)}</button>
      ${
        state.menuOpen && res
          ? `<div class="menu" role="menu" aria-label="قالب دانلود">
              <button class="menu-item" role="menuitem" data-action="download-txt" data-menu="download">${icon("fileDown", 14)}<span>TXT</span></button>
              <button class="menu-item" role="menuitem" data-action="download-md" data-menu="download">${icon("fileText", 14)}<span>Markdown</span></button>
            </div>`
          : ""
      }
    </div>`;

  return `
    <section class="workspace" aria-label="فضای اصلاح متن">
      ${renderDropzone()}
      ${renderFileInfo(state)}

      <div class="editor-grid">
        <div class="panel">
          <div class="panel-head">
            <div class="panel-title">${icon("fileText", 18)}<span>متن ورودی</span></div>
            <div class="panel-meta">
              <span class="counter" id="char-count">${faNum(state.input.length)} کاراکتر</span>
              <span class="counter" id="word-count">${faNum(words)} کلمه</span>
              <button class="icon-btn" data-action="clear-input" title="پاک کردن متن" aria-label="پاک کردن متن" ${hasInput || state.file ? "" : "disabled"}>${icon("trash", 16)}</button>
            </div>
          </div>
          ${inputBody}
        </div>

        <div class="panel">
          <div class="panel-head">
            <div class="panel-title">${icon("sparkles", 18)}<span>متن اصلاح‌شده</span>${outputBadge}</div>
            <div class="panel-meta">
              <button class="btn btn-sm btn-soft" data-action="copy-output" title="کپی متن اصلاح‌شده" aria-label="کپی متن اصلاح‌شده" ${res ? "" : "disabled"}>${icon("copy", 14)} کپی</button>
              ${downloadMenu}
              <button class="btn btn-sm btn-soft" data-action="save-file" title="ذخیره تغییرات روی فایل اصلی" ${res && state.file ? "" : "disabled"}>${icon("save", 14)} ذخیره</button>
            </div>
          </div>
          <div class="output-wrap">${outputBody}</div>
        </div>

        <div class="action-bar">
          <button class="btn btn-primary btn-lg" data-action="fix" ${state.busy || !hasInput || (res && state.input === state.resultInput) ? "disabled" : ""}>
            ${state.busy ? '<span class="spinner sm"></span> در حال اصلاح…' : `${icon("wand", 18)} اصلاح متن`}
          </button>

        </div>
      </div>

      ${renderReport(state)}
    </section>`;
}
