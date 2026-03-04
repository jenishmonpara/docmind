import axios from "axios";
import { getSession } from "next-auth/react";
import type { Document, Reference } from "@/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const apiClient = axios.create({ baseURL: API_URL });

apiClient.interceptors.request.use(async (config) => {
  const session = await getSession();
  if (session?.accessToken) {
    config.headers.Authorization = `Bearer ${session.accessToken}`;
  }
  return config;
});

// Documents
export async function uploadDocument(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ id: string; original_filename: string; status: string }> {
  const formData = new FormData();
  formData.append("file", file);
  const { data } = await apiClient.post("/documents/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (e) => {
      if (onProgress && e.total) {
        onProgress(Math.round((e.loaded * 100) / e.total));
      }
    },
  });
  return data;
}

export async function fetchDocuments(): Promise<{ documents: Document[]; total: number }> {
  const { data } = await apiClient.get("/documents");
  return data;
}

export async function fetchDocument(id: string): Promise<Document> {
  const { data } = await apiClient.get(`/documents/${id}`);
  return data;
}

export async function deleteDocument(id: string): Promise<void> {
  await apiClient.delete(`/documents/${id}`);
}

// Streaming query
export async function streamQuery(
  query: string,
  docIds: string[] | null,
  accessToken: string,
  onToken: (token: string) => void,
  onReferences: (refs: Reference[]) => void,
  onError: (msg: string) => void,
  onDone: () => void
): Promise<void> {
  const response = await fetch(`${API_URL}/query`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ text: query, doc_ids: docIds }),
  });

  if (!response.ok) {
    onError(`Request failed: ${response.statusText}`);
    onDone();
    return;
  }

  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const raw = line.slice(6).trim();
      if (raw === "[DONE]") {
        onDone();
        return;
      }
      try {
        const event = JSON.parse(raw) as {
          type: string;
          content?: string;
          data?: Reference[];
        };
        if (event.type === "token" && event.content) onToken(event.content);
        else if (event.type === "references" && event.data) onReferences(event.data);
        else if (event.type === "error" && event.content) onError(event.content);
      } catch {
        // Ignore malformed lines
      }
    }
  }
  onDone();
}
