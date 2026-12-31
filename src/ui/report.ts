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
  const s = res ? res.stats : { total: 0, prefixes: 0, suffixes: 0, compounds: 0, normalization: 0 };
  const cards: Array<{ label: string; value: number; icon: Parameters<typeof icon>[0]; cls: string; sub?: string }> = [
    { label: "کل اصلاحات", value: s.total, icon: "clipboardList", cls: "stat-total" },
    { label: "پیشوند", value: s.prefixes, icon: "arrowRightFromLine", cls: "stat-prefix" },
    { label: "پسوند", value: s.suffixes, icon: "arrowLeftFromLine", cls: "stat-suffix" },
    { label: "ترکیب", value: s.compounds, icon: "squareAxisVertical", cls: "stat-compound" },
    { label: "مرتب‌سازی", value: s.normalization, icon: "textInitial", cls: "stat-norm" },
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
      <td data-label="قبل" class="report-cell-before" data-action="jump-to-word" data-id="${escapeHtml(c.id)}" data-position="${c.position}" data-length="${c.original.length}">${markZwnj(escapeHtml(c.original))}</td>
      <td data-label="بعد">${markZwnj(escapeHtml(c.corrected))}</td>
      <td data-label="نوع"><span class="badge cat-${c.category}">${CATEGORY_LABELS[c.category]}</span></td>
      <td data-label="اطمینان"><span class="confidence">${percent(c.confidence)}</span></td>
      <td data-label="وضعیت">${status}</td>
    </tr>`;
}

export function renderReport(state: AppState): string {
  const res = state.result;
  if (!res) {
    return `
    <section class="report" aria-label="گزارش تغییرات">
      <div class="section-head">
        <div class="section-title">
          <h2>${icon("clipboardList", 20)} گزارش تغییرات</h2>
        </div>
      </div>
      ${renderStats(state)}
      <div class="empty-state small"><p>در انتظار اصلاح برای نمایش گزارش.</p></div>
    </section>`;
  }
  const all: Correction[] = [...res.changes, ...res.suggestions].sort((a, b) => a.position - b.position);
  const filteredBase = filterCorrections(all, state.filter);
  const sort = state.reportSort;
  const filtered = [...filteredBase].sort((a, b) => {
    if (!sort.column) return a.position - b.position;
    let cmp = 0;
    if (sort.column === "category") {
      cmp = CATEGORY_LABELS[a.category].localeCompare(CATEGORY_LABELS[b.category], "fa");
    } else if (sort.column === "confidence") {
      cmp = a.confidence - b.confidence;
    } else {
      const la = a.applied ? "اعمال شد" : "پیشنهاد";
      const lb = b.applied ? "اعمال شد" : "پیشنهاد";
      cmp = la.localeCompare(lb, "fa");
    }
    return sort.dir === "asc" ? cmp : -cmp;
  });

  const catChips: Array<{ key: Category | "all"; label: string }> = [
    { key: "all", label: "همه" },
    ...CATEGORY_ORDER.map((c) => ({ key: c, label: CATEGORY_LABELS[c] })),
  ];
  const suggestionBanner =
    res.suggestions.length > 0
      ? `<div class="notice notice-warn">
          ${icon("info", 18)}
          <span>${faNum(res.suggestions.length)} مورد مبهم پیدا شد که به‌صورت خودکار تغییر نکرد. می‌توانید پیشنهادها را بررسی و اعمال کنید.</span>
          <button class="btn btn-sm" data-action="accept-all">${icon("check", 14)} پذیرش همه</button>
          <button class="btn btn-sm btn-soft" data-action="view-details">${icon("eye", 14)} مشاهده جزئیات</button>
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
            <tr>
              <th>قبل</th>
              <th>بعد</th>
              <th class="sortable-th" data-action="sort-report" data-sort="category" aria-sort="${sort.column === "category" ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}">نوع ${sort.column === "category" ? (sort.dir === "asc" ? "▲" : "▼") : ""}</th>
              <th class="sortable-th" data-action="sort-report" data-sort="confidence" aria-sort="${sort.column === "confidence" ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}">اطمینان ${sort.column === "confidence" ? (sort.dir === "asc" ? "▲" : "▼") : ""}</th>
              <th class="sortable-th" data-action="sort-report" data-sort="status" aria-sort="${sort.column === "status" ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}">وضعیت ${sort.column === "status" ? (sort.dir === "asc" ? "▲" : "▼") : ""}</th>
            </tr>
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
        </div>
      </div>
      ${renderStats(state)}
      ${suggestionBanner}
      <div class="report-toolbar">
        <div class="chip-row" role="group" aria-label="فیلتر دسته‌بندی">
          ${catChips
            .map(
              (c) => `<button class="chip ${state.filter.category === c.key ? "active" : ""}" data-action="set-cat" data-cat="${c.key}">${c.label}</button>`,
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

/** Builds highlighted "before" and "after" text for the input and output boxes. */
export function buildCompareHtml(input: string, changes: Correction[]): { oldHtml: string; newHtml: string } {
  let oldHtml = "";
  let newHtml = "";
  let cursor = 0;
  for (const c of changes) {
    oldHtml += escapeHtml(input.slice(cursor, c.position));
    oldHtml += `<mark class="diff-old" data-change-id="${escapeHtml(c.id)}">${markZwnj(escapeHtml(c.original))}</mark>`;
    newHtml += escapeHtml(input.slice(cursor, c.position));
    newHtml += `<mark class="diff-new edit-label" data-change-id="${escapeHtml(c.id)}">${markZwnj(escapeHtml(c.corrected))}</mark>`;
    cursor = c.position + c.original.length;
  }
  oldHtml += escapeHtml(input.slice(cursor));
  newHtml += escapeHtml(input.slice(cursor));
  return { oldHtml, newHtml };
}
