import axios from "axios";
import type {
  HealthStatus,
  IndexedDocument,
  SourceChunk,
} from "@/types/rag";

const baseURL = import.meta.env.VITE_API_URL || "";

export const api = axios.create({
  baseURL,
  timeout: 120000,
});

export function extractApiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const serverMessage =
      (error.response?.data as { error?: string } | undefined)?.error;
    if (serverMessage) {
      return serverMessage;
    }
    if (error.code === "ERR_NETWORK") {
      return "Cannot reach the RAG backend server. Make sure Express is running on port 5000.";
    }
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "An unexpected error occurred.";
}

export async function fetchHealth(): Promise<HealthStatus> {
  const { data } = await api.get<HealthStatus>("/api/health");
  return data;
}

export async function fetchDocuments(): Promise<IndexedDocument[]> {
  const { data } = await api.get<{ documents: IndexedDocument[] }>(
    "/api/documents",
  );
  return data.documents;
}

export async function uploadDocument(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ message: string; document: IndexedDocument }> {
  const formData = new FormData();
  formData.append("file", file);

  const { data } = await api.post<{
    message: string;
    document: IndexedDocument;
  }>("/api/documents/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (event) => {
      if (onProgress && event.total) {
        onProgress(Math.round((event.loaded * 100) / event.total));
      }
    },
  });

  return data;
}

export async function deleteDocument(documentId: string): Promise<void> {
  await api.delete(`/api/documents/${encodeURIComponent(documentId)}`);
}

export async function queryRag(params: {
  prompt: string;
  topK: number;
  documentId?: string | null;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<{
  ai: string;
  sources: SourceChunk[];
  retrievedCount: number;
}> {
  const { data } = await api.post<{
    ai: string;
    sources: SourceChunk[];
    retrievedCount: number;
  }>("/ai", {
    prompt: params.prompt,
    topK: params.topK,
    documentId: params.documentId || undefined,
    history: params.history,
  });
  return data;
}
