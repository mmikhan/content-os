/** Safe for the browser. X counts some characters double and every link as 23. */
export const X_POST_LIMIT = 280;

const LINK_LENGTH = 23;
const LINK = /https?:\/\/\S+/gu;
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const SINGLE_WEIGHT = [
  [0, 4351],
  [8192, 8205],
  [8208, 8223],
  [8242, 8247],
] as const;

const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });

const weigh = (grapheme: string) => {
  if (EMOJI.test(grapheme)) {
    return 2;
  }
  let weight = 0;
  for (const character of grapheme) {
    const code = character.codePointAt(0) ?? 0;
    const single = SINGLE_WEIGHT.some(
      ([from, to]) => code >= from && code <= to
    );
    weight += single ? 1 : 2;
  }
  return weight;
};

export const xLength = (text: string) => {
  const links = text.match(LINK)?.length ?? 0;
  let length = links * LINK_LENGTH;
  for (const { segment } of segmenter.segment(text.replaceAll(LINK, ""))) {
    length += weigh(segment);
  }
  return length;
};

export const isOverLimit = (segments: readonly string[]) =>
  segments.some((segment) => xLength(segment) > X_POST_LIMIT);

/** X turns bare domains into links too, and charges far more for those posts. */
export const mentionsLink = (text: string) =>
  /https?:\/\/|\b[a-z\d-]+\.[a-z]{2,}\b/iu.test(text);

/**
 * Bots leave [brackets] where only the author knows the fact. A draft with any
 * left must not be approved.
 */
export const hasBlanks = (segments: readonly string[]) =>
  segments.some((segment) => /\[[^\]\n]+\]/u.test(segment));
