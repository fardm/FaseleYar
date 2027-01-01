import { escapeHtml } from "./format";
import { icon } from "./icons";
import type { AppState } from "./state";

const VOID_TAGS = new Set(["img", "br", "hr", "input", "source", "meta", "link"]);
const HTML_START = /^<([a-zA-Z][a-zA-Z0-9-]*)(?=[\s/>]|$)/;

function inline(text: string): string {
  let s = text;
  s = s.replace(/`([^`]+)`/g, (_m, c) => `<code>${c}</code>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, (_m, c) => `<strong>${c}</strong>`);
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, t, u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`);
  return s;
}

/** README assets live in public/, so drop that folder prefix for the built site. */
function rewriteAssetPaths(html: string): string {
  return html.replace(/(\s(?:src|href)=")(?:\.\/)?public\//gi, "$1./");
}

/** Renders one raw HTML line; Markdown headings and inline text inside are kept. */
function rawLine(line: string): string {
  const trimmed = line.trim();
  if (trimmed.startsWith("<")) return rewriteAssetPaths(trimmed);
  const h = trimmed.match(/^(#{1,3})\s+(.+)$/);
  if (h) {
    const level = h[1].length;
    return `<h${level}>${inline(escapeHtml(h[2].trim()))}</h${level}>`;
  }
  return inline(escapeHtml(trimmed));
}

/** Collects an HTML block (e.g. <div align="center"> ... </div>) with all its lines. */
function readHtmlBlock(lines: string[], start: number): { html: string; next: number } {
  const first = lines[start].trim();
  const tagMatch = first.match(HTML_START) as RegExpMatchArray;
  const tag = tagMatch[1].toLowerCase();
  const isVoid = VOID_TAGS.has(tag);
  const closesOnFirst = isVoid || new RegExp(`</${tag}\\s*>`, "i").test(first);
  let end = start;
  if (!closesOnFirst) {
    let depth = 1;
    let found = false;
    const openRe = new RegExp(`<${tag}(?=[\\s/>]|$)`, "gi");
    const closeRe = new RegExp(`</${tag}\\s*>`, "gi");
    for (let j = start + 1; j < lines.length; j++) {
      const opens = lines[j].match(openRe)?.length ?? 0;
      const closes = lines[j].match(closeRe)?.length ?? 0;
      depth += opens - closes;
      if (depth <= 0) {
        end = j;
        found = true;
        break;
      }
    }
    // An unclosed tag stays a single line so the rest of the page is not swallowed.
    if (!found) end = start;
  }
  const html = lines
    .slice(start, end + 1)
    .map((l) => l.trim())
    .filter((l) => l !== "")
    .map(rawLine)
    .join("\n");
  return { html, next: end + 1 };
}

export function renderMarkdown(md: string): string {
  const lines = md.split(/\r?\n/);
  let html = "";
  let i = 0;
  const n = lines.length;
  while (i < n) {
    const line = lines[i];
    if (/^\s*<br\s*\/?>\s*$/i.test(line) || line.trim() === "") {
      i++;
      continue;
    }
    if (HTML_START.test(line.trim())) {
      const block = readHtmlBlock(lines, i);
      html += block.html;
      i = block.next;
      continue;
    }
    const h = line.match(/^(#{1,3})\s+(.+)$/);
    if (h) {
      const level = h[1].length;
      html += `<h${level}>${inline(escapeHtml(h[2].trim()))}</h${level}>`;
      i++;
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < n && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ""));
        i++;
      }
      html += `<ul>${items.map((it) => `<li>${inline(escapeHtml(it.trim()))}</li>`).join("")}</ul>`;
      continue;
    }
    if (/^\s*[۰-۹0-9]+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < n && /^\s*[۰-۹0-9]+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[۰-۹0-9]+[.)]\s+/, ""));
        i++;
      }
      html += `<ol>${items.map((it) => `<li>${inline(escapeHtml(it.trim()))}</li>`).join("")}</ol>`;
      continue;
    }
    const para: string[] = [];
    while (
      i < n &&
      lines[i].trim() !== "" &&
      !/^\s*<br\s*\/?>\s*$/i.test(lines[i]) &&
      !/^(#{1,3})\s+/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*[۰-۹0-9]+[.)]\s+/.test(lines[i]) &&
      !HTML_START.test(lines[i].trim())
    ) {
      para.push(lines[i]);
      i++;
    }
    if (para.length) {
      html += `<p>${inline(escapeHtml(para.join(" ")))}</p>`;
    }
  }
  return html;
}

export function renderHelpTab(state: AppState): string {
  const body = state.helpLoading
    ? `<div class="help-loading"><span class="spinner"></span><span>در حال بارگذاری راهنما…</span></div>`
    : state.helpError
      ? `<p class="form-error">${icon("warning", 15)} ${escapeHtml(state.helpError ?? "")}</p>`
      : state.helpHtml
        ? `<div class="help-body">${state.helpHtml}</div>`
        : `<div class="help-loading"><span class="spinner"></span><span>در حال بارگذاری راهنما…</span></div>`;
  return `
    <section class="tab-panel help-panel" aria-label="راهنما">
      <div class="help-top">
        <button class="settings-back" data-action="set-tab" data-tab="workspace">${icon("arrowRight", 16)} بازگشت به صفحه اصلی</button>
      </div>
      ${body}
    </section>`;
}

export async function loadHelpContent(state: AppState, render: () => void): Promise<void> {
  if (state.helpLoading) return;
  if (state.helpHtml !== null) {
    render();
    return;
  }
  state.helpLoading = true;
  render();
  try {
    const mod = (await import("../../README.md?raw")) as { default: string };
    state.helpHtml = renderMarkdown(mod.default);
    state.helpError = null;
  } catch (err) {
    state.helpError = "بارگذاری راهنما ناموفق بود.";
  } finally {
    state.helpLoading = false;
    render();
  }
}
