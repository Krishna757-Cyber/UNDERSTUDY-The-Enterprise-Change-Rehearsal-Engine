/**
 * Extracts readable plain text from Jira/Confluence Atlassian Document Format (ADF) JSON.
 */
export function extractTextFromAdf(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const record = node as Record<string, unknown>;
  if (typeof record.text === 'string') return record.text;
  if (!Array.isArray(record.content)) return '';
  const parts = record.content.map((child) => extractTextFromAdf(child));
  const blockTypes = new Set([
    'paragraph',
    'heading',
    'bulletList',
    'orderedList',
    'listItem',
    'blockquote',
  ]);
  const joined = parts.filter(Boolean).join(record.type === 'paragraph' ? '' : '\n');
  return blockTypes.has(String(record.type ?? '')) ? `${joined}\n` : joined;
}

/**
 * Wraps plain text in minimal valid Atlassian Document Format (ADF) JSON.
 */
export function textToAdf(text: string): Record<string, unknown> {
  const lines = text.split(/\r?\n/);
  const content = (lines.length ? lines : ['']).map((line) => ({
    type: 'paragraph',
    content: line.length > 0 ? [{ type: 'text', text: line }] : [],
  }));
  return {
    type: 'doc',
    version: 1,
    content,
  };
}

/**
 * Strips Confluence storage XHTML tags into normalized plain text while preserving structure.
 */
export function storageHtmlToPlainText(storageHtml: string): string {
  return storageHtml
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote)>/gi, '\n')
    .replace(/<\/(td|th)>/gi, ' | ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Converts Markdown subset safely (all text XML-escaped) to Confluence storage XHTML.
 */
export function markdownToConfluenceStorage(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const out: string[] = [];
  let inList = false;
  let inTable = false;

  const closeOpenBlocks = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
    if (inTable) {
      out.push('</tbody></table>');
      inTable = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      closeOpenBlocks();
      continue;
    }
    if (line.startsWith('### ')) {
      closeOpenBlocks();
      out.push(`<h3>${escapeXml(line.slice(4))}</h3>`);
      continue;
    }
    if (line.startsWith('## ')) {
      closeOpenBlocks();
      out.push(`<h2>${escapeXml(line.slice(3))}</h2>`);
      continue;
    }
    if (line.startsWith('# ')) {
      closeOpenBlocks();
      out.push(`<h1>${escapeXml(line.slice(2))}</h1>`);
      continue;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      if (inTable) {
        out.push('</tbody></table>');
        inTable = false;
      }
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${escapeXml(line.slice(2))}</li>`);
      continue;
    }
    if (line.startsWith('|') && line.endsWith('|')) {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      const cells = line
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      if (cells.every((c) => /^:?-+:?$/.test(c))) {
        continue;
      }
      if (!inTable) {
        out.push('<table><tbody>');
        inTable = true;
        out.push(`<tr>${cells.map((c) => `<th>${escapeXml(c)}</th>`).join('')}</tr>`);
      } else {
        out.push(`<tr>${cells.map((c) => `<td>${escapeXml(c)}</td>`).join('')}</tr>`);
      }
      continue;
    }
    closeOpenBlocks();
    out.push(`<p>${escapeXml(line)}</p>`);
  }
  closeOpenBlocks();
  return out.join('\n');
}
