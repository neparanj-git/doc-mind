const GROQ_CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_TIMEOUT_MS = 30_000;
const GROQ_MAX_ATTEMPTS = 4;

type GroqChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
  };
};

function isRetryableNetworkError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";

  return (
    message.includes("Premature close") ||
    message.includes("premature close") ||
    message.includes("UND_ERR") ||
    message.includes("terminated") ||
    message.includes("ECONNRESET") ||
    message.includes("ETIMEDOUT") ||
    message.includes("AbortError") ||
    message.includes("fetch failed") ||
    message.includes("network") ||
    code.includes("ERR_STREAM_PREMATURE_CLOSE") ||
    code.includes("ECONNRESET") ||
    code.includes("ETIMEDOUT")
  );
}

function isRetryableStatus(status: number) {
  return status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
}

function parseRetryAfterMs(response: Response, message: string) {
  const header = response.headers.get("retry-after");

  if (header) {
    const seconds = Number(header);
    if (!Number.isNaN(seconds) && seconds >= 0) {
      return Math.ceil(seconds * 1000);
    }
  }

  // Groq's rate-limit message includes e.g. "Please try again in 9.95s."
  const match = message.match(/try again in ([\d.]+)s/i);

  if (match) {
    return Math.ceil(parseFloat(match[1]) * 1000);
  }

  return null;
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Safety net for when the model still echoes the PDF's original
 * space-aligned table layout instead of pipe-delimited Markdown. Only
 * triggers right after a heading/label that mentions "table", to avoid
 * misfiring on ordinary prose that happens to contain double spaces.
 */
function reformatPseudoTables(markdown: string): string {
  const lines = markdown.split("\n");
  const result: string[] = [];
  let inFence = false;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      result.push(line);
      i++;
      continue;
    }

    result.push(line);

    const looksLikeTableHeading =
      !inFence &&
      /table/i.test(line) &&
      /^(#{1,6}\s|\*\*.*\*\*\s*$)/.test(line.trim());

    if (looksLikeTableHeading) {
      let j = i + 1;

      while (j < lines.length && lines[j].trim() === "") {
        result.push(lines[j]);
        j++;
      }

      // Already a real pipe table — leave it alone.
      if (j < lines.length && lines[j].trim().startsWith("|")) {
        i = j;
        continue;
      }

      const rows: string[][] = [];
      let k = j;

      while (k < lines.length && lines[k].trim() !== "") {
        const cells = lines[k].trim().split(/ {2,}|\t+/).filter(Boolean);
        if (cells.length < 2) break;
        rows.push(cells);
        k++;
      }

      if (rows.length >= 2) {
        const columnCount = rows[0].length;
        const consistent = rows.every((row) => row.length === columnCount);

        if (consistent) {
          result.push("");
          result.push(`| ${rows[0].join(" | ")} |`);
          result.push(`|${" --- |".repeat(columnCount)}`);
          rows.slice(1).forEach((row) => result.push(`| ${row.join(" | ")} |`));
          i = k;
          continue;
        }
      }
    }

    i++;
  }

  return result.join("\n");
}

async function createGroqCompletion(question: string, context: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);

  try {
    const response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
      method: "POST",
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
        // Avoid reusing a stale socket, which can surface as ERR_STREAM_PREMATURE_CLOSE.
        Connection: "close",
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "llama-3.1-8b-instant",
        temperature: 0.1,
        max_tokens: 1000,
        stream: false,
        messages: [
          {
            role: "system",
            content:
              "You answer questions using only the provided PDF context. Format every answer in clean Markdown. Use short headings when helpful, numbered lists for sequences of questions or steps, bullet lists for grouped facts, and bold labels for categories. Keep paragraphs short. For any tabular, comparison, or structured key-value data (e.g. a nomenclature table, spec sheet, or comparison of options), always use a real GFM Markdown table like this exact shape:\n\n| Symbol | Description |\n| --- | --- |\n| G_bull | Optimistic growth agent |\n| G_bear | Pessimistic risk agent |\n\nUse the `|` character to separate every cell and include the `| --- | --- |` separator row. The PDF context may show tables aligned with plain spaces or tabs (copied from the original document layout) — never copy that raw spacing into your answer; always convert it into pipe-delimited rows as shown above. Do not produce flowcharts, diagrams, or Mermaid syntax under any circumstances, even if asked for a flow diagram, flowchart, process flow, architecture diagram, or pipeline — instead, describe the process as a clear numbered list of steps. If the user asks for possible interview questions, group them by topic and put each question on its own numbered line. If the user asks for a summary, produce a clear, faithful summary of the document from the provided context. If the answer is not present in the context, reply exactly: Not found in pdf.",
          },
          {
            role: "user",
            content: `PDF context:\n${context}\n\nQuestion: ${question}`,
          },
        ],
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as GroqChatCompletionResponse;

    if (!response.ok) {
      const message =
        payload.error?.message || `Groq request failed with status ${response.status}.`;

      if (isRetryableStatus(response.status)) {
        const error = new Error(message) as Error & {
          retryable?: boolean;
          retryAfterMs?: number | null;
        };
        error.retryable = true;
        error.retryAfterMs = parseRetryAfterMs(response, message);
        throw error;
      }

      console.error("Groq request failed:", message);
      return null;
    }

    const content = payload.choices?.[0]?.message?.content?.trim();
    return content ? reformatPseudoTables(content) : "Not found in pdf.";
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Asks Groq to answer the question from the given context.
 * Retries transient network/provider errors and returns null after repeated
 * failures so the caller can use the local keyword fallback.
 */
export async function answerFromContext(question: string, context: string) {
  if (!process.env.GROQ_API_KEY) {
    return null;
  }

  for (let attempt = 1; attempt <= GROQ_MAX_ATTEMPTS; attempt++) {
    try {
      return await createGroqCompletion(question, context);
    } catch (error) {
      const tagged = error as Error & { retryable?: boolean; retryAfterMs?: number | null };
      const retryable = tagged.retryable || isRetryableNetworkError(error);

      if (!retryable) {
        console.error("Groq request failed:", getErrorMessage(error));
        return null;
      }

      if (attempt === GROQ_MAX_ATTEMPTS) {
        console.warn("Groq request failed after retries:", getErrorMessage(error));
        return null;
      }

      // Honor Groq's own "try again in Ns" guidance when present (rate limits),
      // otherwise fall back to simple linear backoff for network hiccups.
      const wait = tagged.retryAfterMs ?? 500 * attempt;
      await new Promise((resolve) => setTimeout(resolve, Math.min(wait, 12_000)));
    }
  }

  return null;
}