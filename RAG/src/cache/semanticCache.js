import crypto from "node:crypto";
import {
  createClient,
  SCHEMA_FIELD_TYPE,
  SCHEMA_VECTOR_FIELD_ALGORITHM,
} from "redis";

export const CACHE_INDEX = "idx:rag_semantic_cache";
export const CACHE_PREFIX = "rag_cache:";
const EMBEDDING_DIMENSIONS = 3072;
const CACHE_THRESHOLD = Number(process.env.SEMANTIC_CACHE_THRESHOLD) || 0.81;
const CACHE_TTL_SECONDS =
  Number(process.env.SEMANTIC_CACHE_TTL_SECONDS) || 3600;

let redisClient = null;
let indexReady = false;
let initPromise = null;

export async function getRedisCacheClient() {
  if (!process.env.REDIS_URL) return null;

  if (!redisClient) {
    redisClient = createClient({ url: process.env.REDIS_URL });
    redisClient.on("error", (err) => {
      console.error("Redis cache error:", err.message);
    });
  }

  if (redisClient.isReady && indexReady) {
    return redisClient;
  }

  if (!initPromise) {
    initPromise = (async () => {
      if (!redisClient.isOpen) {
        await redisClient.connect();
      }

      if (!indexReady) {
        try {
          await redisClient.ft.create(
            CACHE_INDEX,
            {
              documentId: { type: SCHEMA_FIELD_TYPE.TAG },
              topK: { type: SCHEMA_FIELD_TYPE.TAG },
              embedding: {
                type: SCHEMA_FIELD_TYPE.VECTOR,
                ALGORITHM: SCHEMA_VECTOR_FIELD_ALGORITHM.HNSW,
                TYPE: "FLOAT32",
                DIM: EMBEDDING_DIMENSIONS,
                DISTANCE_METRIC: "COSINE",
              },
            },
            {
              ON: "HASH",
              PREFIX: CACHE_PREFIX,
            },
          );
        } catch (err) {
          if (!err.message?.includes("Index already exists")) {
            throw err;
          }
        }
        indexReady = true;
      }

      return redisClient;
    })().finally(() => {
      initPromise = null;
    });
  }

  return initPromise;
}

function toFloat32Buffer(vector) {
  const float32 = new Float32Array(vector);
  return Buffer.from(float32.buffer, float32.byteOffset, float32.byteLength);
}

function escapeTag(value) {
  return String(value).replace(
    /([,.<>{}[\]"':;!@#$%^&*()\-+=~|\\/ ])/g,
    "\\$1",
  );
}

function normalizeScope(documentId, topK) {
  return {
    docScope: documentId || "__all__",
    topKTag: String(topK),
  };
}

export async function lookupSemanticCache(queryVector, { documentId, topK }) {
  try {
    const client = await getRedisCacheClient();
    if (!client) return null;

    const { docScope, topKTag } = normalizeScope(documentId, topK);
    const filter = `@documentId:{${escapeTag(docScope)}} @topK:{${escapeTag(topKTag)}}`;
    const results = await client.ft.search(
      CACHE_INDEX,
      `(${filter})=>[KNN 1 @embedding $vec AS distance]`,
      {
        PARAMS: { vec: toFloat32Buffer(queryVector) },
        SORTBY: { BY: "distance", DIRECTION: "ASC" },
        RETURN: ["distance"],
        DIALECT: 2,
      },
    );
    if (!results.total || !results.documents.length) return null;
    const match = results.documents[0];
    const distance = Number.parseFloat(match.value.distance);
    const similarity = 1 - distance;
     if (!Number.isFinite(similarity) || similarity < CACHE_THRESHOLD) {
      return null;
    }
    const [cachedPrompt, ai, sourcesJson] = await client.hmGet(match.id, [
      "prompt",
      "response",
      "sources",
    ]);
    if (!ai) return null;
    return {
      ai,
      sources: sourcesJson ? JSON.parse(sourcesJson) : [],
      matchedPrompt: cachedPrompt,
      similarity: Number(similarity.toFixed(4)),
    };
  } catch (err) {
     console.warn("Semantic cache lookup failed:", err.message);
    return null;
  }
}

export async function storeSemanticCache({
  prompt,
  queryVector,
  documentId,
  topK,
  ai,
  sources,
}) {
  try{
    const client = await getRedisCacheClient();
    if (!client) return;

    const { docScope, topKTag } = normalizeScope(documentId, topK);
    const keyHash = crypto
      .createHash("sha256")
      .update(`${docScope}:${topKTag}:${prompt}`)
      .digest("hex");
    const key = `${CACHE_PREFIX}${keyHash}`;
    await client.hSet(key, {
      prompt,
      response: ai,
      sources: JSON.stringify(sources),
      documentId: docScope,
      topK: topKTag,
      embedding: toFloat32Buffer(queryVector),
    });

    await client.expire(key, CACHE_TTL_SECONDS);
  }catch(err){
    console.warn("Semantic cache write failed:", err.message);
  }
}

export async function closeRedisCache() {
  if (redisClient?.isOpen) {
    await redisClient.quit().catch(() => {});
  }
}