export const NOT_FOUND = "NOT FOUND IN DOCUMENT";

export type ChunkRow = {
  id: string;
  document_id: string;
  document_name: string;
  chunk_index: number;
  content: string;
};

export type Passage = {
  id: number;
  label: string;
  text: string;
};

export type Evidence = { source: string; quote: string };

const CONTEXT_CHARS = 10_000;
const WINDOW_CHARS = 1_600;
const OVERLAP_CHARS = 240;

export function textWindows(text: string): string[] {
  const windows: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + WINDOW_CHARS, text.length);
    if (end < text.length) {
      const lineBreak = text.lastIndexOf("\n", end);
      const wordBreak = text.lastIndexOf(" ", end);
      const boundary = lineBreak > end - 200 ? lineBreak : wordBreak;
      if (boundary > end - OVERLAP_CHARS) end = boundary;
    }
    const window = text.slice(start, end).trim();
    if (window) windows.push(window);
    if (end >= text.length) break;
    const overlapStart = end - OVERLAP_CHARS;
    const nextBoundary = text.slice(overlapStart, end).search(/\s/u);
    start = overlapStart + (nextBoundary < 0 ? 0 : nextBoundary + 1);
  }
  return windows;
}

const STOP_WORDS = new Set(
  "a an and are be by can did do does for from give how in is it list me of on or show tell that the their this to was were what when where which who with would name named".split(" ")
);

function words(text: string) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .map((word) => word.length > 4 ? word.replace(/s$/, "") : word);
}

export function isSummaryQuestion(question: string) {
  return /\b(summarize|summarise|summary|overview)\b|what is (this|the) (document|pdf) about|tell me about (this|the) (document|pdf)/i.test(question);
}

export function selectPassages(chunks: ChunkRow[], question: string, semanticIds: string[]): Passage[] {
  const windows = chunks.flatMap((chunk) => textWindows(chunk.content).map((text) => ({
    chunkId: chunk.id,
    label: `${chunk.document_name} · excerpt ${chunk.chunk_index + 1}`,
    text,
  })));
  const cost = (passage: { label: string; text: string }) => passage.text.length + passage.label.length + 32;

  if (windows.reduce((total, passage) => total + cost(passage), 0) <= CONTEXT_CHARS) {
    return windows.map(({ label, text }, index) => ({ id: index + 1, label, text }));
  }

  const terms = [...new Set(words(question).filter((term) => !STOP_WORDS.has(term)))];
  const semanticRanks = new Map(semanticIds.map((id, index) => [id, index]));
  const indexed = windows.map((passage) => new Set(words(passage.text)));
  const termWeights = terms.map((term) => ({
    term,
    weight: Math.log1p((windows.length + 1) / (1 + indexed.filter((tokens) => tokens.has(term)).length)),
  }));
  const ranked = windows.map((passage, index) => ({
    passage,
    index,
    lexical: termWeights.reduce((score, { term, weight }) => score + (indexed[index].has(term) ? weight : 0), 0),
    semantic: semanticRanks.get(passage.chunkId) ?? Infinity,
  }));
  const lexical = [...ranked].sort((a, b) => b.lexical - a.lexical || a.semantic - b.semantic);
  const semantic = [...ranked].sort((a, b) => a.semantic - b.semantic || b.lexical - a.lexical);
  const spread = [0, 0.5, 1, 0.25, 0.75].map((position) => ranked[Math.round(position * (ranked.length - 1))]);
  const candidates = isSummaryQuestion(question)
    ? [...spread, ...lexical]
    : [
        lexical[0],
        semantic[0],
        lexical[1],
        semantic[1],
        lexical[2],
        ...spread,
        ...lexical,
      ];

  let remaining = CONTEXT_CHARS;
  const chosen = new Map<number, (typeof windows)[number]>();
  for (const candidate of candidates) {
    if (!candidate || chosen.has(candidate.index)) continue;
    const size = cost(candidate.passage);
    if (size > remaining) continue;
    chosen.set(candidate.index, candidate.passage);
    remaining -= size;
  }

  return [...chosen]
    .sort(([a], [b]) => a - b)
    .map(([, { label, text }], index) => ({ id: index + 1, label, text }));
}

function normalizeQuote(text: string) {
  return text.normalize("NFKC").replace(/\s+/g, " ").trim();
}

export function verifiedEvidence(citations: unknown, passages: Passage[]): Evidence[] {
  if (!Array.isArray(citations) || !citations.length || citations.length > 12) return [];
  const evidence: Evidence[] = [];

  for (const citation of citations) {
    if (!citation || typeof citation.quote !== "string") return [];
    const passage = passages.find(({ id }) => id === citation.id);
    const quote = normalizeQuote(citation.quote);
    if (!passage || !quote || !normalizeQuote(passage.text).includes(quote)) return [];
    if (!evidence.some((item) => item.source === passage.label && item.quote === quote)) {
      evidence.push({ source: passage.label, quote });
    }
  }

  return evidence;
}

function escapeMarkdown(text: string) {
  return text.replace(/[\\`*_{}\[\]<>()#+.!|~>-]/g, "\\$&");
}

export function answerWithSources(answer: string, evidence: Evidence[]) {
  if (!evidence.length) return answer;
  const quotes = evidence.map(({ source, quote }) =>
    `> **${escapeMarkdown(source.replace(/\s+/g, " "))}**\n>\n> ${escapeMarkdown(quote)}`
  );
  return `${answer}\n\n### Source passages\n\n${quotes.join("\n\n")}`;
}
