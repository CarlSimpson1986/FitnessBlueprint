/** Escapes text for HTML (email bodies). Anything a member typed goes through this. */
export function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * Removes tags, repeating until none are left: one pass can leave a new
 * tag behind ("<scr<b>ipt>"). For plain-text output only. It is not a
 * sanitiser for HTML that will be rendered.
 */
export function stripTags(html: string) {
  let text = html;
  let previous;
  do {
    previous = text;
    text = text.replace(/<[^>]+>/g, "");
  } while (text !== previous);
  return text;
}

const NAMED_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Decodes entities in a single pass, so "&amp;lt;" becomes "&lt;" and not "<". */
export function decodeEntities(text: string) {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos|nbsp));/gi, (whole, hex, dec, name) => {
    if (name) return NAMED_ENTITIES[name.toLowerCase()]!;
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

/** Rough plain-text version of our simple email HTML: links kept as "text (url)". */
export function htmlToText(html: string) {
  const withBreaks = html
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<(br|\/p|\/li|\/h1|\/div|\/tr)[^>]*>/gi, "\n")
    .replace(/<\/td>/gi, "  ");
  return decodeEntities(stripTags(withBreaks))
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*/g, "\n\n")
    .trim();
}
