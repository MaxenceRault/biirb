import "server-only";
import { GoogleGenAI, ThinkingLevel, type Schema } from "@google/genai";
import { getConfig, isE2eMode } from "@/server/config";
import { fakeGenerateJson } from "@/server/infra/aiFake";

// Gemini sur Vertex AI, authentifié par IAM : aucune clé API.
// Plannings et discussion : Gemini 3 Flash, qui réfléchit avant de répondre (niveau choisi par l'appel). Servi
// seulement par le point d'accès « global » (Google choisit la région de traitement, pas forcément en Europe).
// Photos (modération) : Flash-Lite, le moins cher, dans la région du projet (VERTEX_LOCATION, Paris).
const REASONING_MODEL = "gemini-3-flash-preview";
const REASONING_LOCATION = "global";
const VISION_MODEL = "gemini-2.5-flash-lite";
// Un planning d'un mois peut prendre une minute.
const TIMEOUT_MS = 100_000;

export type AiThinking = "high" | "medium" | "low";

const THINKING_LEVELS: Record<AiThinking, ThinkingLevel> = {
  high: ThinkingLevel.HIGH,
  medium: ThinkingLevel.MEDIUM,
  low: ThinkingLevel.LOW,
};

const globalForAi = globalThis as unknown as { genai?: Map<string, GoogleGenAI> };

function getClient(location: string | null) {
  const vertex = getConfig().vertex;
  if (!vertex) throw new Error("GCP_PROJECT_ID et VERTEX_LOCATION doivent être définies");

  const where = location ?? vertex.location;
  globalForAi.genai ??= new Map();
  let client = globalForAi.genai.get(where);
  if (!client) {
    client = new GoogleGenAI({ vertexai: true, project: vertex.project, location: where });
    globalForAi.genai.set(where, client);
  }
  return client;
}

type GenerateJsonOptions = {
  system: string;
  prompt: string;
  // Réponse imposée en JSON, mais toujours à revalider (donnée non fiable).
  schema: Schema;
  // Réflexion avant la réponse (Gemini 3 Flash). Absent : Flash-Lite, sans réflexion (modération des photos).
  thinking?: AiThinking;
  maxOutputTokens?: number;
  // Flash-Lite seulement : Google recommande de laisser Gemini 3 à sa température par défaut (1).
  temperature?: number;
  // Pièces jointes lues par le modèle : photos (modération), PDF d'un voyage importé.
  attachments?: { mimeType: string; data: Buffer }[];
  timeoutMs?: number;
};

export async function generateJson({
  system,
  prompt,
  schema,
  thinking,
  maxOutputTokens = 32_768,
  temperature = 0.7,
  attachments = [],
  timeoutMs = TIMEOUT_MS,
}: GenerateJsonOptions): Promise<unknown> {
  // Tests de bout en bout : réponses simulées, aucun appel à Vertex AI.
  if (isE2eMode()) return fakeGenerateJson({ prompt, attachments });
  const request = getClient(thinking ? REASONING_LOCATION : null).models.generateContent({
    model: thinking ? REASONING_MODEL : VISION_MODEL,
    contents:
      attachments.length > 0
        ? [
            {
              role: "user",
              parts: [
                { text: prompt },
                ...attachments.map(({ mimeType, data }) => ({ inlineData: { mimeType, data: data.toString("base64") } })),
              ],
            },
          ]
        : prompt,
    config: {
      systemInstruction: system,
      responseMimeType: "application/json",
      responseSchema: schema,
      // La réflexion compte dans maxOutputTokens : la limite doit laisser la place au JSON après elle.
      ...(thinking ? { thinkingConfig: { thinkingLevel: THINKING_LEVELS[thinking] } } : { temperature }),
      maxOutputTokens,
      abortSignal: AbortSignal.timeout(timeoutMs),
    },
  });
  // Délai garanti : le SDK ne respecte pas toujours abortSignal (appel resté bloqué plusieurs minutes).
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Délai de réponse du modèle dépassé")), timeoutMs);
  });
  const response = await Promise.race([request, timeout]).finally(() => clearTimeout(timer));

  if (!response.text) throw new Error("Réponse vide du modèle");
  return JSON.parse(response.text);
}
