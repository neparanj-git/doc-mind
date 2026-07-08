const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-001";

export const EMBEDDING_DIMENSIONS = 1536;

type GeminiTaskType =
  | "RETRIEVAL_DOCUMENT"
  | "RETRIEVAL_QUERY"
  | "SEMANTIC_SIMILARITY"
  | "CLASSIFICATION"
  | "CLUSTERING"
  | "QUESTION_ANSWERING";

type GeminiEmbeddingResponse = {
  embedding?: {
    values?: number[];
  };
  error?: {
    message?: string;
  };
};

function embeddingConfig() {
  return {
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL,
  };
}

export function embeddingsConfigured() {
  return Boolean(embeddingConfig().apiKey);
}

async function embedWithGemini(input: string, taskType: GeminiTaskType) {
  const { apiKey, model } = embeddingConfig();

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is required for semantic PDF retrieval.");
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${apiKey}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        taskType,
        outputDimensionality: EMBEDDING_DIMENSIONS,
        content: {
          parts: [
            {
              text: input.replace(/\s+/g, " ").trim(),
            },
          ],
        },
      }),
    }
  );

  const payload = (await response.json()) as GeminiEmbeddingResponse;

  if (!response.ok) {
    throw new Error(payload.error?.message || "Could not create Gemini embedding.");
  }

  const vector = payload.embedding?.values;

  if (!vector || vector.length !== EMBEDDING_DIMENSIONS) {
    throw new Error("Gemini returned an invalid embedding vector.");
  }

  return vector;
}

export async function embedTexts(inputs: string[]) {
  const vectors: number[][] = [];

  for (const input of inputs) {
    vectors.push(await embedWithGemini(input, "RETRIEVAL_DOCUMENT"));
  }

  return vectors;
}

export async function embedText(input: string) {
  return embedWithGemini(input, "RETRIEVAL_QUERY");
}