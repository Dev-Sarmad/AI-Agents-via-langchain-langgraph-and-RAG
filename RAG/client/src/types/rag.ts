export interface HealthStatus {
  ok: boolean;
  server: string;
  dbConnected: boolean;
  dbError: string | null;
  model: string;
  embeddingModel: string;
  stats: {
    totalChunks: number;
    totalDocuments: number;
  };
}

export interface IndexedDocument {
  documentId: string;
  filename: string;
  chunkCount: number;
  totalPages: number | null;
  uploadedAt: string | null;
}

export interface SourceChunk {
  id: number;
  text: string;
  score: number | null;
  page: number | null;
  source: string;
  documentId: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceChunk[];
  retrievedCount?: number;
  latencyMs?: number;
  error?: boolean;
  createdAt: string;
}
