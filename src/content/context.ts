import type { PageContext } from "../shared/protocol";

const BLOCKS = new Set([
  "P",
  "LI",
  "BLOCKQUOTE",
  "TD",
  "TH",
  "DD",
  "DT",
  "PRE",
  "FIGCAPTION",
  "ARTICLE",
  "SECTION",
  "DIV",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
]);

const HEADINGS = "h1,h2,h3,h4,h5,h6";
const SEGMENT_CAP = 400;

function textOf(node: Element | null): string {
  return (node?.textContent ?? "").replace(/\s+/g, " ").trim();
}

export function nearestBlock(node: Node): HTMLElement | null {
  let current: Element | null = node instanceof Element ? node : node.parentElement;
  while (current) {
    if (BLOCKS.has(current.tagName)) return current as HTMLElement;
    current = current.parentElement;
  }
  return null;
}

function findHeading(block: Element | null): string | undefined {
  let node: Element | null = block;
  while (node) {
    let sibling = node.previousElementSibling;
    while (sibling) {
      if (/^H[1-6]$/.test(sibling.tagName)) return textOf(sibling) || undefined;
      const inner = sibling.querySelector(HEADINGS);
      if (inner) return textOf(inner) || undefined;
      sibling = sibling.previousElementSibling;
    }
    node = node.parentElement;
  }
  // Jira-style pages often keep the issue summary in a heading that is not a
  // sibling of the comment box. The first heading in the main region is a
  // better fallback than none at all.
  const main = document.querySelector("main, article, [role='main']");
  const fallback = main?.querySelector(HEADINGS);
  return textOf(fallback) || undefined;
}

export function isCrossBlock(range: Range): boolean {
  const start = nearestBlock(range.startContainer);
  const end = nearestBlock(range.endContainer);
  // With no block ancestor (bare text directly under body) a rewrite has no
  // safe place to land, so treat it as cross-block and refuse replacement.
  if (!start || !end) return true;
  return start !== end;
}

export function extractContext(range: Range, maxChars = 1500): PageContext {
  const block = nearestBlock(range.startContainer);
  let before = "";
  let after = "";

  if (block) {
    const prev = block.previousElementSibling;
    const next = block.nextElementSibling;
    before = textOf(prev).slice(0, SEGMENT_CAP);
    after = textOf(next).slice(0, SEGMENT_CAP);
  }

  const title = document.title ?? "";
  const heading = findHeading(block);
  const fixed = title.length + (heading?.length ?? 0);
  const budget = Math.max(0, maxChars - fixed);

  let truncated = false;
  if (before.length + after.length > budget) {
    truncated = true;
    const combined = before + after;
    const head = Math.ceil(budget / 2);
    const tail = budget - head;
    before = combined.slice(0, head);
    after = tail > 0 ? combined.slice(combined.length - tail) : "";
  }

  return {
    title,
    heading,
    before,
    after,
    lang: document.documentElement.lang || navigator.language || undefined,
    truncated,
  };
}
