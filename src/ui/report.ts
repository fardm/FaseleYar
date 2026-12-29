import { CATEGORY_LABELS, CATEGORY_ORDER, filterCorrections } from "../core/reporter";
import type { Category, Correction } from "../core/types";
import { escapeHtml, fa, faNum, markZwnj } from "./format";
import { icon } from "./icons";
import type { AppState } from "./state";

function percent(confidence: number): string {
  return `${fa(Math.round(confidence * 100))}٪`;
}

export function renderStats(state: AppState): string {
  const res = state.result;
  if (!res) return "";
  const s = res.stats;
  const cards: Array<{ label: string; value: number; icon: Parameters<typeof icon>[0]; cls: string; sub?: string }> = [
    { label: "کل اصلاحات", value: s.total, icon: "clipboardList", cls: "stat-total", sub: `${faNum(s.uniqueChanges)} تغییر یکتا` },
    { label: "پیشوند فعلی", value: s.prefixes, icon: "type", cls: "stat-prefix" },
    { label: "پسوند", value: s.suffixes, icon: "sliders", cls: "stat-suffix" },
    { label: "ترکیب", value: s.compounds, icon: "sparkles", cls: "stat-compound" },
    { label: "یکسان‌سازی", value: s.normalization, icon: "shieldCheck", cls: "stat-norm" },
    { label: "پیشنهادها", value: s.suggestions, icon: "info", cls: "stat-suggest" },
  ];
  return `
    <section class="stats" aria-label="گزارش آماری">
      ${cards
        .map(
          (c) => `
        <div class="stat-card ${c.cls}">
          <span class="stat-icon">${icon(c.icon, 18)}</span>
          <div class="stat-body">
            <span class="stat-value">${faNum(c.value)}</span>
            <span class="stat-label">${c.label}</span>
            ${c.sub ? `<span class="stat-sub">${c.sub}</span>` : ""}
          </div>
        </div>`,
        )
        .join("")}
    </section>`;
}

function changeRow(c: Correction): string {
  const status = c.applied
    ? `<span class="badge badge-ok">${icon("check", 12)} اعمال شد</span>`
    : `<button class="btn btn-sm btn-soft" data-action="accept-suggestion" data-id="${escapeHtml(c.id)}" title="اعمال این پیشنهاد">${icon("check", 14)} اعمال پیشنهاد</button>`;
  return `
    <tr class="change-row ${c.applied ? "" : "is-suggestion"}">
      <td data-label="قبل"><code class="diff-text before">${markZwnj(escapeHtml(c.original))}</code></td>
      <td data-label="بعد"><code class="diff-text after">${markZwnj(escapeHtml(c.corrected))}</code></td>
      <td data-label="نوع"><span class="badge cat-${c.category}">${CATEGORY_LABELS[c.category]}</span></td>
      <td data-label="اطمینان"><span class="confidence">${percent(c.confidence)}</span></td>
      <td data-label="وضعیت">${status}</td>
    </tr>`;
}

export function renderReport(state: AppState): string {
  const res = state.result;
  if (!res) return "";
  const all: Correction[] = [...res.changes, ...res.suggestions].sort((a, b) => a.position - b.position);
  const filtered = filterCorrections(all, state.filter);

  const catChips: Array<{ key: Category | "all"; label: string }> = [
    { key: "all", label: "همه" },
    ...CATEGORY_ORDER.map((c) => ({ key: c, label: CATEGORY_LABELS[c] })),
  ];
  const kindChips: Array<{ key: "all" | "applied" | "suggested"; label: string }> = [
    { key: "all", label: "همه وضعیت‌ها" },
    { key: "applied", label: "اعمال‌شده" },
    { key: "suggested", label: "پیشنهادها" },
  ];

  const suggestionBanner =
    res.suggestions.length > 0
      ? `<div class="notice notice-warn">
          ${icon("info", 18)}
          <span>${faNum(res.suggestions.length)} مورد مبهم پیدا شد که به‌صورت خودکار تغییر نکرد. می‌توانید پیشنهادها را بررسی و اعمال کنید.</span>
          <button class="btn btn-sm" data-action="accept-all">${icon("check", 14)} پذیرش همه</button>
        </div>`
      : "";

  let tableBody = "";
  if (all.length === 0) {
    tableBody = `<div class="empty-state small">${icon("circleCheck", 20)}<p>هیچ تغییری لازم نبود؛ متن شما از قبل درست است.</p></div>`;
  } else if (filtered.length === 0) {
    tableBody = `<div class="empty-state small">${icon("search", 20)}<p>تغییری با این فیلتر یا جست‌وجو پیدا نشد.</p></div>`;
  } else {
    tableBody = `
      <div class="table-wrap">
        <table class="changes-table">
          <thead>
            <tr><th>قبل</th><th>بعد</th><th>نوع</th><th>اطمینان</th><th>وضعیت</th></tr>
          </thead>
          <tbody>${filtered.map(changeRow).join("")}</tbody>
        </table>
      </div>`;
  }

  return `
    <section class="report" aria-label="گزارش تغییرات">
      <div class="section-head">
        <div class="section-title">
          <h2>${icon("clipboardList", 20)} گزارش تغییرات</h2>
          <p class="muted">فهرست تمام اصلاحات با دسته‌بندی، میزان اطمینان و وضعیت اعمال.</p>
        </div>
        <button class="btn" data-action="copy-report" ${all.length === 0 ? "disabled" : ""}>${icon("copy", 16)} کپی گزارش</button>
      </div>
      ${suggestionBanner}
      <div class="report-toolbar">
        <div class="chip-row" role="group" aria-label="فیلتر دسته‌بندی">
          ${catChips
            .map(
              (c) => `<button class="chip ${state.filter.category === c.key ? "active" : ""}" data-action="set-cat" data-cat="${c.key}">${c.label}</button>`,
            )
            .join("")}
        </div>
        <div class="chip-row kind-row" role="group" aria-label="فیلتر وضعیت">
          ${kindChips
            .map(
              (c) => `<button class="chip ${state.filter.kind === c.key ? "active" : ""}" data-action="set-kind" data-kind="${c.key}">${c.label}</button>`,
            )
            .join("")}
        </div>
        <div class="search-box">
          ${icon("search", 16)}
          <input id="report-search" data-input="search" type="search" placeholder="جست‌وجو در تغییرات…" value="${escapeHtml(state.filter.query)}" aria-label="جست‌وجو در گزارش تغییرات" />
        </div>
      </div>
      ${tableBody}
    </section>`;
}

export function renderCompare(state: AppState): string {
  const res = state.result;
  if (!res || !state.compare) return "";
  const changes = res.changes;
  let oldHtml = "";
  let newHtml = "";
  let cursor = 0;
  for (const c of changes) {
    oldHtml += escapeHtml(state.input.slice(cursor, c.position));
    oldHtml += `<mark class="diff-old">${markZwnj(escapeHtml(c.original))}</mark>`;
    newHtml += escapeHtml(state.input.slice(cursor, c.position));
    newHtml += `<mark class="diff-new">${markZwnj(escapeHtml(c.corrected))}</mark>`;
    cursor = c.position + c.original.length;
  }
  oldHtml += escapeHtml(state.input.slice(cursor));
  newHtml += escapeHtml(state.input.slice(cursor));

  return `
    <section class="compare" aria-label="مقایسه متن اصلی و اصلاح‌شده">
      <div class="compare-head">
        <h2>${icon("fileCode", 20)} مقایسه متن اصلی و اصلاح‌شده</h2>
        <div class="compare-legend">
          <span><mark class="diff-old">قبل</mark></span>
          <span><mark class="diff-new">بعد</mark></span>
        </div>
      </div>
      <div class="compare-grid">
        <div class="compare-panel">
          <div class="compare-label">متن اصلی</div>
          <pre class="compare-text">${oldHtml || " "}</pre>
        </div>
        <div class="compare-panel">
          <div class="compare-label">متن اصلاح‌شده</div>
          <pre class="compare-text">${newHtml || " "}</pre>
        </div>
      </div>
    </section>`;
}
