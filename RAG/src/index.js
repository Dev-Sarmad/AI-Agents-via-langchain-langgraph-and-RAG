import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import multer from "multer";
import { TaskType } from "@google/generative-ai";
import {
  AIMessage,
  HumanMessage,
  SystemMessage,
} from "@langchain/core/messages";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { ChatGroq } from "@langchain/groq";
import { MongoDBAtlasVectorSearch } from "@langchain/mongodb";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { MongoClient } from "mongodb";
import { PDFParse } from "pdf-parse";
import { validatePrompt } from "./guardrails/inputGuard.js";
import {
  closeRedisCache,
  lookupSemanticCache,
  storeSemanticCache,
} from "./cache/semanticCache.js";

const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || "0.0.0.0";
const INDEX_NAME = "rag_index";
const LLM_MODEL = "openai/gpt-oss-120b";
const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 3072;
const ALLOWED_EXTENSIONS = new Set([".pdf", ".txt", ".md"]);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistDir = path.resolve(__dirname, "../client/dist");
const clientIndexHtml = path.join(clientDistDir, "index.html");
const hasClientBuild = fs.existsSync(clientIndexHtml);

const allowedOrigins = (
  process.env.CORS_ORIGIN || "https://docsmind.netlify.app"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const app = express();
app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;
    if (!origin) {
      return callback(null, { origin: false });
    }
    if (allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
      return callback(null, { origin: true });
    }
    try {
      const requestHost = req.get("host");
      if (requestHost && new URL(origin).host === requestHost) {
        return callback(null, { origin: true });
      }
    } catch {
      // Invalid Origin header
    }
    return callback(null, { origin: false });
  }),
);
app.use(express.json());
if (hasClientBuild) {
  app.use(express.static(clientDistDir));
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error("Only .pdf, .txt, and .md files are supported."));
    }
    cb(null, true);
  },
});

const llm = new ChatGroq({ model: LLM_MODEL, maxRetries: 2 });

const documentEmbeddings = new GoogleGenerativeAIEmbeddings({
  modelName: EMBEDDING_MODEL,
  outputDimensionality: EMBEDDING_DIMENSIONS,
  taskType: TaskType.RETRIEVAL_DOCUMENT,
});

const queryEmbeddings = new GoogleGenerativeAIEmbeddings({
  modelName: EMBEDDING_MODEL,
  outputDimensionality: EMBEDDING_DIMENSIONS,
  taskType: TaskType.RETRIEVAL_QUERY,
});

const client = new MongoClient(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 8000,
});

let collection = null;
let vectorStore = null;

async function getStore() {
  if (collection && vectorStore) return { collection, vectorStore };

  await client.connect();
  collection = client.db("rag").collection("rag");
  vectorStore = new MongoDBAtlasVectorSearch(queryEmbeddings, {
    collection,
    indexName: INDEX_NAME,
    textKey: "text",
    embeddingKey: "embedding",
  });

  const indexes = await collection.listSearchIndexes(INDEX_NAME).toArray();
  if (indexes.length === 0) {
    await collection.createSearchIndex({
      name: INDEX_NAME,
      type: "vectorSearch",
      definition: {
        fields: [
          {
            type: "vector",
            path: "embedding",
            numDimensions: EMBEDDING_DIMENSIONS,
            similarity: "cosine",
          },
        ],
      },
    });
  }

  return { collection, vectorStore };
}

function getDocMeta(doc) {
  return doc?.metadata?.metadata ?? doc?.metadata ?? {};
}

async function listDocuments(col) {
  const rows = await col
    .aggregate([
      {
        $group: {
          _id: { $ifNull: ["$metadata.documentId", "__legacy__"] },
          filename: {
            $first: { $ifNull: ["$metadata.source", "Legacy Document"] },
          },
          chunkCount: { $sum: 1 },
          totalPages: {
            $max: { $ifNull: ["$metadata.totalPages", "$metadata.page"] },
          },
          uploadedAt: { $max: "$metadata.uploadedAt" },
        },
      },
      { $sort: { uploadedAt: -1, filename: 1 } },
    ])
    .toArray();

  return rows.map((row) => ({
    documentId: row._id,
    filename: row.filename,
    chunkCount: row.chunkCount,
    totalPages: typeof row.totalPages === "number" ? row.totalPages : null,
    uploadedAt: row.uploadedAt || null,
  }));
}

async function extractPages(buffer, filename) {
  if (path.extname(filename).toLowerCase() !== ".pdf") {
    const text = buffer.toString("utf8").trim();
    return { pages: text ? [{ num: 1, text }] : [], totalPages: 1 };
  }

  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    const rawPages = result.pages?.length
      ? result.pages
      : [{ num: 1, text: result.text || "" }];
    const pages = rawPages
      .map((p, i) => ({
        num: p.num ?? i + 1,
        text: String(p.text || "").trim(),
      }))
      .filter((p) => p.text.length > 0);
    return { pages, totalPages: result.total || pages.length };
  } finally {
    await parser.destroy?.().catch(() => {});
  }
}

app.get("/healthz", (_req, res) => {
  res.json({ ok: true, status: "up" });
});

app.get("/api/health", async (_req, res) => {
  try {
    const { collection: col } = await getStore();
    const [totalChunks, docs] = await Promise.all([
      col.countDocuments(),
      listDocuments(col),
    ]);
    res.json({
      ok: true,
      server: "up",
      dbConnected: true,
      dbError: null,
      model: LLM_MODEL,
      embeddingModel: EMBEDDING_MODEL,
      stats: { totalChunks, totalDocuments: docs.length },
    });
  } catch (error) {
    collection = null;
    vectorStore = null;
    res.json({
      ok: false,
      server: "up",
      dbConnected: false,
      dbError: error.message,
      model: LLM_MODEL,
      embeddingModel: EMBEDDING_MODEL,
      stats: { totalChunks: 0, totalDocuments: 0 },
    });
  }
});

app.get("/api/documents", async (_req, res) => {
  try {
    const { collection: col } = await getStore();
    res.json({ documents: await listDocuments(col) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/documents/upload", upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file provided." });
  }

  try {
    const { collection: col } = await getStore();
    const { pages, totalPages } = await extractPages(
      req.file.buffer,
      req.file.originalname,
    );
    if (!pages.length) {
      return res
        .status(400)
        .json({ error: "No extractable text found in file." });
    }

    const documentId = crypto.randomUUID();
    const uploadedAt = new Date().toISOString();
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 500,
      chunkOverlap: 50,
    });

    const docs = [];
    for (const page of pages) {
      const pageDocs = await splitter.createDocuments(
        [page.text],
        [
          {
            documentId,
            source: req.file.originalname,
            page: page.num,
            totalPages,
            uploadedAt,
          },
        ],
      );
      docs.push(...pageDocs);
    }

    const vectors = [];
    for (let i = 0; i < docs.length; i += 50) {
      const batch = docs.slice(i, i + 50).map((d) => d.pageContent);
      vectors.push(...(await documentEmbeddings.embedDocuments(batch)));
    }

    await col.insertMany(
      docs.map((doc, i) => ({
        text: doc.pageContent,
        embedding: vectors[i],
        metadata: doc.metadata,
      })),
    );

    res.status(201).json({
      message: "Document indexed successfully.",
      document: {
        documentId,
        filename: req.file.originalname,
        chunkCount: docs.length,
        totalPages,
        uploadedAt,
      },
    });
  } catch (error) {
    res
      .status(500)
      .json({ error: error.message || "Failed to index document." });
  }
});

app.delete("/api/documents/:documentId", async (req, res) => {
  try {
    const { collection: col } = await getStore();
    const { documentId } = req.params;
    const filter =
      documentId === "__legacy__"
        ? { "metadata.documentId": { $exists: false } }
        : { "metadata.documentId": documentId };

    const result = await col.deleteMany(filter);
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: "Document not found." });
    }
    res.json({ deletedChunks: result.deletedCount, documentId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/ai", async (req, res) => {
  const { prompt, topK = 5, history = [], documentId } = req.body || {};
  if (typeof prompt !== "string" || !prompt.trim()) {
    return res
      .status(400)
      .json({ error: "A non-empty 'prompt' string is required." });
  }

  const cleanPrompt = prompt.trim();
  if (cleanPrompt.length > 2000) {
    return res
      .status(400)
      .json({ error: "Prompt must be 2000 characters or fewer." });
  }

  const k = Math.min(Math.max(Number.parseInt(topK, 10) || 5, 1), 10);
  const result = await validatePrompt(cleanPrompt);
  if (!result.allowed) {
    return res.status(400).json({
      error: result.reason,
    });
  }

  const chatHistory = Array.isArray(history)
    ? history
        .slice(-6)
        .filter((m) => m && typeof m.content === "string" && m.content.trim())
        .map((m) =>
          m.role === "user"
            ? new HumanMessage(m.content.trim())
            : new AIMessage(m.content.trim()),
        )
    : [];

  const isCacheable = chatHistory.length === 0;

  try {
    const queryVector = await queryEmbeddings.embedQuery(cleanPrompt);

    if (isCacheable) {
      const cached = await lookupSemanticCache(queryVector, {
        documentId,
        topK: k,
      });
      if (cached) {
        return res.json({
          ai: cached.ai,
          sources: cached.sources,
          retrievedCount: cached.sources.length,
          cached: true,
          similarity: cached.similarity,
        });
      }
    }

    const { vectorStore: store } = await getStore();
    const rawResults = await store.similaritySearchVectorWithScore(
      queryVector,
      documentId ? Math.min(k * 4, 25) : k,
    );

    const results = documentId
      ? rawResults
          .filter(
            ([doc]) =>
              (getDocMeta(doc).documentId || "__legacy__") === documentId,
          )
          .slice(0, k)
      : rawResults.slice(0, k);

    if (!results.length) {
      return res.json({
        ai: "I don't have enough information in the provided documents.",
        sources: [],
        retrievedCount: 0,
        cached: false,
      });
    }

    const sources = results.map(([doc, score], i) => {
      const meta = getDocMeta(doc);
      return {
        id: i + 1,
        text: doc.pageContent,
        score: typeof score === "number" ? Number(score.toFixed(4)) : null,
        page: meta.page ?? null,
        source: meta.source ?? "Unknown Document",
        documentId: meta.documentId ?? "__legacy__",
      };
    });

    const context = sources
      .map(
        (s) =>
          `Document ${s.id}\nSource: ${s.source}\nPage: ${s.page ?? "Unknown"}\n\n${s.text}`,
      )
      .join("\n\n--------------------\n\n");

    const response = await llm.invoke([
      new SystemMessage(
        `You are a Retrieval-Augmented Generation (RAG) assistant.

Instructions:
- Use ONLY the information in the provided context.
- Do NOT use outside knowledge.
- Do NOT make assumptions.
- When helpful, cite the document/page numbers from the context (e.g., [Doc 1, p. 4]).
- If the answer is not present in the context, reply exactly:

"I don't have enough information in the provided documents."

Context:
${context}`,
      ),
      ...chatHistory,
      new HumanMessage(cleanPrompt),
    ]);

    if (isCacheable) {
      await storeSemanticCache({
        prompt: cleanPrompt,
        queryVector,
        documentId,
        topK: k,
        ai: response.content,
        sources,
      });
    }

    res.json({
      ai: response.content,
      sources,
      retrievedCount: sources.length,
      cached: false,
    });
  } catch (error) {
    console.error("Chat error:", error);
    res
      .status(500)
      .json({ error: error.message || "Failed to process request." });
  }
});

if (hasClientBuild) {
  app.use((req, res, next) => {
    if (
      req.method !== "GET" ||
      req.path.startsWith("/api") ||
      req.path === "/ai" ||
      req.path.startsWith("/ai/") ||
      req.path === "/healthz"
    ) {
      return next();
    }
    res.sendFile(clientIndexHtml);
  });
}

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err?.message || "Bad request." });
});

const displayHost = HOST === "0.0.0.0" || HOST === "::" ? "localhost" : HOST;
const server = app.listen(PORT, HOST, () => {
  console.log(
    `Server is running on http://${displayHost}:${PORT} (listening on ${HOST}:${PORT})`,
  );
});

async function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await Promise.allSettled([client.close(), closeRedisCache()]);
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
