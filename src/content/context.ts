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

const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
const KANA = /[\u3040-\u30ff]/g;
const HANGUL = /[\uac00-\ud7af\u1100-\u11ff]/g;
const LATIN = /[A-Za-z\u00c0-\u024f]/g;

/** Shorter samples cannot speak for the text; the declared tag does instead. */
const LANG_SAMPLE_MIN = 24;

/**
 * The language the text is actually written in. A localized site keeps the
 * interface language in `html[lang]` — Azure DevOps serves a zh-CN document
 * around English pull request text — so the text decides, and the declared tag
 * is only the fallback for a sample too short to tell.
 */
export function detectLanguage(sample: string, declared: string | undefined): string | undefined {
  const compact = sample.replace(/\s+/g, "");
  const kana = compact.match(KANA)?.length ?? 0;
  const hangul = compact.match(HANGUL)?.length ?? 0;
  const cjk = compact.match(CJK)?.length ?? 0;
  const latin = compact.match(LATIN)?.length ?? 0;
  const letters = kana + hangul + cjk + latin;
  if (letters === 0) return declared;

  const share = (count: number) => count / letters;
  if (share(hangul) > 0.3) return "ko";
  if (share(kana) > 0.15) return "ja";
  // Chinese characters are decisive even in a couple of words.
  if (share(kana + hangul + cjk) >= 0.5) return "zh";
  if (letters < LANG_SAMPLE_MIN) return declared;
  // Latin-script text: a declared non-CJK language (fr, de, …) still describes
  // it, while a CJK tag is the interface language and says nothing about it.
  if (share(cjk) < 0.1 && !/^(zh|ja|ko)(-|$)/i.test(declared ?? "")) return declared;
  return "en";
}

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
  const fallback = main?.querySelector(HEADINGS) ?? null;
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

export function extractContext(range: Range, maxChars = 1500, nearby = ""): PageContext {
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
  // The text at the caret leads the sample, then the field's own text and the
  // selection: the interface language says nothing about any of them.
  const locally = block ? textOf(block).slice(0, SEGMENT_CAP) : "";
  const lang = detectLanguage(
    [locally, nearby, title, heading ?? "", before, after].join("\n"),
    document.documentElement.lang || undefined,
  );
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
    lang,
    truncated,
  };
}
