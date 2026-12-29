/**
 * Marks spans that must never be changed: code, URLs, e-mails, HTML/identifiers,
 * link destinations and — in Markdown — front matter / fenced / indented code.
 */
export function computeProtected(text: string, markdown: boolean): Uint8Array {
  const arr = new Uint8Array(text.length);
  const protect = (start: number, end: number) => {
    const s = Math.max(0, start);
    const e = Math.min(text.length, end);
    for (let i = s; i < e; i++) arr[i] = 1;
  };

  // Front matter (YAML) at the very start of the document
  if (text.startsWith("---\n") || text.startsWith("---\r\n")) {
    const re = /^(---|\+\+\+)[ \t]*\r?\n[\s\S]*?\r?\n\1[ \t]*(\r?\n|$)/;
    const m = re.exec(text);
    if (m) protect(0, m[0].length);
  }

  const lines: Array<{ start: number; end: number; content: string }> = [];
  {
    let pos = 0;
    while (pos <= text.length) {
      let nl = text.indexOf("\n", pos);
      const end = nl === -1 ? text.length : nl;
      const contentEnd = end > pos && text[end - 1] === "\r" ? end - 1 : end;
      lines.push({ start: pos, end: contentEnd, content: text.slice(pos, contentEnd) });
      if (nl === -1) break;
      pos = nl + 1;
    }
  }

  // Fenced code blocks
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (arr[line.start]) continue;
    const open = /^ {0,3}(`{3,}|~{3,})/.exec(line.content);
    if (!open) continue;
    const fenceChar = open[1][0];
    const fenceLen = open[1].length;
    let j = i + 1;
    let end = line.end;
    for (; j < lines.length; j++) {
      const close = new RegExp(`^ {0,3}${fenceChar === "`" ? "`" : "~"}{${fenceLen},}[ \\t]*$`);
      end = lines[j].end;
      if (close.test(lines[j].content)) break;
    }
    protect(line.start, Math.min(text.length, end + 1));
    i = j;
  }

  // Indented code blocks (Markdown)
  if (markdown) {
    let prevBlank = true;
    let inCode = false;
    for (const line of lines) {
      if (arr[line.start] && !inCode) {
        // inside a fenced block
        prevBlank = false;
        continue;
      }
      const blank = /^[ \t]*$/.test(line.content);
      const indented = /^( {4}|\t)/.test(line.content);
      if (blank) {
        prevBlank = true;
        continue;
      }
      if (indented && (prevBlank || inCode)) {
        protect(line.start, line.end);
        inCode = true;
      } else {
        inCode = false;
      }
      prevBlank = false;
    }
  }

  // Inline code spans (backtick runs with a matching closing run)
  for (let i = 0; i < text.length; i++) {
    if (arr[i] || text[i] !== "`") continue;
    let n = 0;
    while (text[i + n] === "`") n++;
    // find a closing run of exactly n backticks
    let j = i + n;
    let found = -1;
    while (j < text.length) {
      if (text[j] === "`") {
        let k = 0;
        while (text[j + k] === "`") k++;
        if (k === n) {
          found = j + k;
          break;
        }
        j += k;
      } else {
        j++;
      }
    }
    if (found !== -1) {
      protect(i, found);
      i = found - 1;
    }
  }

  // HTML comments and tags
  const commentRe = /<!--[\s\S]*?(-->|$)/g;
  let m: RegExpExecArray | null;
  while ((m = commentRe.exec(text))) protect(m.index, m.index + m[0].length);

  const tagRe = /<\/?[A-Za-z][^>\n]{0,300}>/g;
  while ((m = tagRe.exec(text))) protect(m.index, m.index + m[0].length);

  // Markdown link / image destinations: ]( ... )
  const linkDestRe = /\]\([^)\n]*\)/g;
  while ((m = linkDestRe.exec(text))) protect(m.index + 1, m.index + m[0].length);

  // Markdown reference definitions and link references inside brackets
  if (markdown) {
    const refDefRe = /^[ \t]{0,3}\[[^\]\n]+\]:[^\n]*/gm;
    while ((m = refDefRe.exec(text))) protect(m.index, m.index + m[0].length);
  }
  // [text][ref] and [ref] shorthand targets
  const refRe = /\]\[[^\]\n]*\]/g;
  while ((m = refRe.exec(text))) protect(m.index + 1, m.index + m[0].length);

  // URLs, e-mails, domains, file paths, identifiers containing ASCII
  const patterns: RegExp[] = [
    /(?:https?|ftp|file):\/\/[^\s<>"'`)\]}]+/g,
    /\bwww\.[^\s<>"'`)\]}]+/g,
    /\bmailto:[^\s<>"'`]+/g,
    /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g,
    /\b[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+(?:\/[^\s<>"'`)\]}]*)?/g,
    /\b[A-Za-z0-9_-]+(?:\/[A-Za-z0-9._-]+)+\b/g,
  ];
  for (const re of patterns) {
    while ((m = re.exec(text))) protect(m.index, m.index + m[0].length);
  }

  return arr;
}
