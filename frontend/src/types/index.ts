export interface User {
  id: string;
  email: string;
  name: string;
  picture?: string;
}

export type DocumentStatus = "queued" | "processing" | "ready" | "error";

export interface Document {
  id: string;
  filename: string;
  original_filename: string;
  file_type: string;
  file_size: number;
  status: DocumentStatus;
  pages?: number;
  summary?: string;
  created_at: string;
}

export interface Reference {
  doc_id: string;
  doc_name: string;
  page_num: number;
  excerpt: string;
  chunk_index: number;
}

export interface ChatMessage {
  id: string;
  type: "user" | "assistant";
  content: string;
  references?: Reference[];
  isStreaming?: boolean;
}

// Augment next-auth session types
declare module "next-auth" {
  interface Session {
    accessToken?: string;
    user: {
      id?: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    accessToken?: string;
    sub?: string;
  }
}
