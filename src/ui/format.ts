const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Persian digits for display (the underlying text is never changed). */
export function fa(value: number | string): string {
  return String(value).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]);
}

export function faNum(n: number): string {
  return fa(n.toLocaleString("en-US"));
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${fa(bytes)} بایت`;
  if (bytes < 1024 * 1024) return `${fa((bytes / 1024).toFixed(1))} کیلوبایت`;
  return `${fa((bytes / (1024 * 1024)).toFixed(2))} مگابایت`;
}

/** Makes the (normally invisible) ZWNJ visible inside report cells. */
export function markZwnj(escapedText: string): string {
  return escapedText.replace(/\u200C/g, '<span class="zwnj-mark" title="نیم‌فاصله (ZWNJ)">\u200C</span>');
}
