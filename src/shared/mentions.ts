const MENTION = String.raw`@[\p{L}\p{N}_](?:[\p{L}\p{N}_.-]*[\p{L}\p{N}_])?`;
const MENTION_SOURCE = String.raw`(?<![\p{L}\p{N}_.-])${MENTION}`;
const MENTION_AT_START = new RegExp(String.raw`^(${MENTION})(?:[\s,，:：;；-]+|$)`, "u");
const INVISIBLE = /[\u200B\u2060]/g;

/**
 * Drop @ mentions from the field draft that is sent to the model as context.
 * An email address is not a mention: its @ is preceded by a word character.
 */
export function stripMentions(text: string): string {
  const cleaned = text
    .replace(INVISIBLE, "")
    .replace(new RegExp(MENTION_SOURCE, "gu"), "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+([,.;:!?，。；：！？])/g, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
  return /[\p{L}\p{N}]/u.test(cleaned) ? cleaned : "";
}

/**
 * The model sometimes mirrors a mention from the existing field even when it
 * was not in the draft context. Remove only a leading mention that already
 * exists in the field; a new mention or a mention inside the body is kept.
 */
export function stripRepeatedMentions(text: string, existing: string): string {
  const inField = new Set(
    Array.from(existing.matchAll(new RegExp(MENTION_SOURCE, "gu")), (match) =>
      match[0].toLocaleLowerCase(),
    ),
  );
  let next = text.trim();
  while (next) {
    const match = MENTION_AT_START.exec(next);
    if (!match?.[1] || !inField.has(match[1].toLocaleLowerCase())) break;
    next = next.slice(match[0].length).trimStart();
  }
  return next;
}
