import type { Category } from "../core/types";
import type { ThemeMode } from "../preferences/settings";
import { escapeHtml, markZwnj } from "./format";
import { icon } from "./icons";
import type { AppState, SettingsTab } from "./state";

function renderExceptionForm(state: AppState): string {
  const d = state.exDraft;
  if (!d) return "";
  const isForce = d.type === "force";
  return `
    <form class="card form-card" data-form="ex" novalidate>
      <h3>${icon("ban", 18)} ${d.id ? "ویرایش استثنا" : "استثنای جدید"}</h3>
      <div class="form-grid">
        <label class="field">
          <span>نوع</span>
          <select id="ex-type" name="type">
            <option value="ignore" ${d.type === "ignore" ? "selected" : ""}>تغییر نده (ignore)</option>
            <option value="force" ${isForce ? "selected" : ""}>همیشه به شکل مشخص تبدیل کن (force)</option>
          </select>
        </label>
        <label class="field">
          <span>عبارت</span>
          <input id="ex-phrase" name="phrase" type="text" value="${escapeHtml(d.phrase)}" placeholder="مثلاً: می نوشید" autocomplete="off" />
        </label>
        <label class="field" id="ex-replacement-field" ${isForce ? "" : "hidden"}>
          <span>شکل جایگزین</span>
          <input id="ex-replacement" name="replacement" type="text" value="${escapeHtml(d.replacement)}" placeholder="مثلاً: می‌نوشید" autocomplete="off" />
        </label>
      </div>
      <p class="field-help">${icon("info", 14)} استثناها پیش از همه قواعد اجرا می‌شوند. «تغییر نده» عبارت را دست‌نخورده نگه می‌دارد و «تبدیل کن» آن را دقیقاً با شکل جایگزین عوض می‌کند.</p>
      ${state.exError ? `<p class="form-error">${icon("warning", 15)} ${escapeHtml(state.exError)}</p>` : ""}
      <div class="form-actions">
        <button class="btn btn-primary" type="submit">${icon("save", 16)} ذخیره</button>
        <button class="btn" type="button" data-action="ex-cancel">انصراف</button>
      </div>
    </form>`;
}

function renderExceptionsTab(state: AppState): string {
  const list = state.settings.exceptions;
  const cards = list
    .map((ex) => {
      const isForce = ex.type === "force";
      return `
      <div class="card item-card ${ex.enabled ? "" : "is-disabled"}">
        <div class="item-main">
          <div class="item-title">
            <code class="diff-text before">${markZwnj(escapeHtml(ex.phrase))}</code>
            <span class="badge ${isForce ? "cat-compound" : "cat-norm"}">${isForce ? `${icon("arrowLeftRight", 12)} تبدیل به شکل ثابت` : `${icon("ban", 12)} تغییر نده`}</span>
            ${isForce ? `<span class="arrow">←</span><code class="diff-text after">${markZwnj(escapeHtml(ex.replacement ?? ""))}</code>` : ""}
          </div>
        </div>
        <div class="item-actions">
          <label class="switch" title="فعال / غیرفعال">
            <input type="checkbox" data-change="ex-toggle" data-id="${escapeHtml(ex.id)}" ${ex.enabled ? "checked" : ""} aria-label="فعال بودن استثنا" />
            <span class="switch-track"></span>
          </label>
          <button class="icon-btn" data-action="ex-edit" data-id="${escapeHtml(ex.id)}" title="ویرایش" aria-label="ویرایش استثنا">${icon("pencil", 16)}</button>
          <button class="icon-btn danger" data-action="ex-delete" data-id="${escapeHtml(ex.id)}" title="حذف" aria-label="حذف استثنا">${icon("trash", 16)}</button>
        </div>
      </div>`;
    })
    .join("");

  return `
    <div class="subtab-panel" role="tabpanel" aria-label="استثناها">
      <div class="section-head">
        <p class="muted subtab-desc">عبارت‌هایی را که نباید تغییر کنند یا باید همیشه به شکل مشخصی نوشته شوند، اینجا تعریف کنید.</p>
        <button class="btn btn-primary" data-action="ex-new">${icon("plus", 16)} افزودن استثنا</button>
      </div>
      ${renderExceptionForm(state)}
      <div class="card-list">
        ${
          list.length === 0
            ? `<div class="empty-state small">${icon("ban", 22)}<p>هنوز استثنایی تعریف نشده است.</p></div>`
            : cards
        }
      </div>
    </div>`;
}

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string; icon: Parameters<typeof icon>[0] }> = [
  { value: "light", label: "روشن", icon: "sun" },
  { value: "dark", label: "تاریک", icon: "moon" },
  { value: "system", label: "هماهنگ با سیستم", icon: "monitor" },
];

const CATEGORY_OPTIONS: Array<{ value: Category; label: string; desc: string }> = [
  { value: "prefix", label: "پیشوندهای فعلی", desc: "چسباندن «می» و «نمی» به صورت‌های کتابی و محاوره‌ای افعال (میکند ← می‌کند، میرم ← می‌رم)" },
  { value: "suffix", label: "پسوندها", desc: "نیم‌فاصله پیش از ها، های، هایی، تر، ترین، ی اضافه و ای نکره (کتاب ها ← کتاب‌ها، کلمه ی ← کلمه‌ی، خانه ای ← خانه‌ای)" },
  { value: "compound", label: "کلمات و ترکیبات مرکب", desc: "اصلاح ترکیبات فرهنگ لغت (دانش آموز ← دانش‌آموز)" },
  { value: "normalization", label: "مرتب‌سازی فاصله‌ها", desc: "فاصله‌های اضافه، فاصله پیش از علائم و نیم‌فاصله‌های نادرست" },
];

const NORMALIZATION_SUB_OPTIONS: Array<{ key: "punctuation" | "pairs" | "extraSpaces"; label: string; desc: string }> = [
  { key: "punctuation", label: "علائم نگارشی", desc: "اصلاح فاصلهٔ نقطه، ویرگول، دونقطه، نقطه‌ویرگول، علامت سؤال و علامت تعجب (چسباندن به کلمهٔ قبل و فاصله پس از آن‌ها)" },
  { key: "pairs", label: "علائم جفتی", desc: "حذف فاصلهٔ اضافی داخل گیومهٔ فارسی، پرانتز، کروشه و آکولاد (فقط فاصلهٔ داخلی)" },
  { key: "extraSpaces", label: "فاصله‌های اضافی", desc: "تبدیل چند فاصلهٔ متوالی به یک فاصله (و فاصله‌های اضافه پیرامون نیم‌فاصله)" },
];

const SETTINGS_TABS: Array<{ id: SettingsTab; label: string; icon: Parameters<typeof icon>[0] }> = [
  { id: "general", label: "عمومی", icon: "settings" },
  { id: "exceptions", label: "استثناها", icon: "ban" },
];

function renderGeneralTab(state: AppState): string {
  const s = state.settings;
  return `
    <div class="subtab-panel" role="tabpanel" aria-label="تنظیمات عمومی">
      <div class="card settings-list">
        <section class="settings-row">
          <div class="settings-row-info">
            <h3>${icon("palette", 18)} ظاهر</h3>
            <p class="muted">تم روشن، تاریک یا هماهنگ با سیستم.</p>
          </div>
          <div class="settings-row-control option-row">
            ${THEME_OPTIONS.map(
              (t) => `
              <button class="option-card ${s.theme === t.value ? "selected" : ""}" data-action="set-theme" data-theme="${t.value}" aria-pressed="${s.theme === t.value}">
                ${icon(t.icon, 18)}<span>${t.label}</span>
              </button>`,
            ).join("")}
          </div>
        </section>

        <section class="settings-row">
          <div class="settings-row-info">
            <h3>${icon("sliders", 18)} دسته‌های اصلاح</h3>
            <p class="muted">هر دسته را می‌توانید جداگانه فعال یا غیرفعال کنید.</p>
          </div>
          <div class="settings-row-control toggle-list">
            ${CATEGORY_OPTIONS.filter((c) => c.value !== "normalization")
              .map(
                (c) => `
              <label class="toggle-row">
                <span class="toggle-text"><b>${c.label}</b><span class="muted">${c.desc}</span></span>
                <span class="switch">
                  <input type="checkbox" data-change="toggle-category" data-cat="${c.value}" ${s.categories[c.value] ? "checked" : ""} aria-label="${c.label}" />
                  <span class="switch-track"></span>
                </span>
              </label>`,
              )
              .join("")}
            <label class="toggle-row">
              <span class="toggle-text"><b>${CATEGORY_OPTIONS.find((c) => c.value === "normalization")?.label}</b><span class="muted">${CATEGORY_OPTIONS.find((c) => c.value === "normalization")?.desc}</span></span>
              <span class="switch">
                <input type="checkbox" data-change="toggle-category" data-cat="normalization" ${s.categories.normalization ? "checked" : ""} aria-label="مرتب‌سازی فاصله‌ها" />
                <span class="switch-track"></span>
              </span>
            </label>
            <div class="toggle-sublist ${s.categories.normalization ? "" : "is-disabled"}">
              ${NORMALIZATION_SUB_OPTIONS.map(
                (o) => `
              <label class="toggle-row toggle-row-sub">
                <span class="toggle-text"><b>${o.label}</b><span class="muted">${o.desc}</span></span>
                <span class="switch">
                  <input type="checkbox" data-change="toggle-norm-sub" data-sub="${o.key}" ${s.normalizationSub[o.key] ? "checked" : ""} ${s.categories.normalization ? "" : "disabled"} aria-label="${o.label}" />
                  <span class="switch-track"></span>
                </span>
              </label>`,
              ).join("")}
            </div>
          </div>
        </section>

        <section class="settings-row">
          <div class="settings-row-info">
            <h3>${icon("fileUp", 18)} پشتیبان‌گیری از تنظیمات</h3>
            <p class="muted">استثناها، دسته‌های اصلاح و ظاهر را در یک فایل JSON نسخه‌بندی‌شده ذخیره یا وارد کنید.</p>
          </div>
          <div class="settings-row-control">
            <div class="btn-row">
              <button class="btn" data-action="export-settings">${icon("fileDown", 16)} خروجی JSON</button>
              <button class="btn" data-action="pick-settings-file">${icon("upload", 16)} ورود از فایل</button>
              <input type="file" id="settings-file-input" data-input="settings-file" accept=".json,application/json" hidden />
              <button class="btn btn-soft danger-text" data-action="reset-settings">${icon("rotateCcw", 16)} بازگشت به پیش‌فرض</button>
            </div>
            ${state.settingsNotice ? `<p class="form-ok">${icon("circleCheck", 15)} ${escapeHtml(state.settingsNotice)}</p>` : ""}
            ${state.settingsError ? `<p class="form-error">${icon("warning", 15)} ${escapeHtml(state.settingsError)}</p>` : ""}
          </div>
        </section>
      </div>
    </div>`;
}

export function renderSettingsTab(state: AppState): string {
  const current = state.settingsTab;
  const content =
    current === "exceptions"
      ? renderExceptionsTab(state)
      : renderGeneralTab(state);
  return `
    <section class="tab-panel" aria-label="تنظیمات">
      <div class="settings-top">
        <button class="settings-back" data-action="set-tab" data-tab="workspace">${icon("arrowRight", 16)} بازگشت به صفحه اصلی</button>
      </div>
      <div class="subtabs" role="tablist" aria-label="بخش‌های تنظیمات">
        ${SETTINGS_TABS.map(
          (t) => `
          <button class="subtab ${current === t.id ? "active" : ""}" role="tab" aria-selected="${current === t.id}" data-action="set-settings-tab" data-stab="${t.id}">
            ${icon(t.icon, 15)}<span>${t.label}</span>
          </button>`,
        ).join("")}
      </div>
      ${content}
    </section>`;
}
