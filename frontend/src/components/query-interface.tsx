"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Send, Bot, User, Loader2, AlertCircle } from "lucide-react";
import { useSession } from "next-auth/react";
import ReactMarkdown from "react-markdown";
import { toast } from "sonner";
import { streamQuery } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import ReferencesPanel from "@/components/references-panel";
import type { ChatMessage, Reference } from "@/types";
import { cn } from "@/lib/utils";

interface QueryInterfaceProps {
  selectedDocIds: Set<string>;
}

export default function QueryInterface({ selectedDocIds }: QueryInterfaceProps) {
  const { data: session } = useSession();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<boolean>(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendQuery = useCallback(async () => {
    const query = input.trim();
    if (!query || isStreaming) return;
    if (!session?.accessToken) {
      toast.error("Session expired. Please sign in again.");
      return;
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      type: "user",
      content: query,
    };

    const assistantMsg: ChatMessage = {
      id: `assistant-${Date.now()}`,
      type: "assistant",
      content: "",
      references: [],
      isStreaming: true,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");
    setIsStreaming(true);
    abortRef.current = false;

    const docIds = selectedDocIds.size > 0 ? Array.from(selectedDocIds) : null;

    await streamQuery(
      query,
      docIds,
      session.accessToken,
      (token) => {
        if (abortRef.current) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsg.id ? { ...m, content: m.content + token } : m
          )
        );
      },
      (refs: Reference[]) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsg.id ? { ...m, references: refs } : m
          )
        );
      },
      (errMsg) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsg.id
              ? { ...m, content: `Error: ${errMsg}`, isStreaming: false }
              : m
          )
        );
        toast.error("Query failed");
      },
      () => {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsg.id ? { ...m, isStreaming: false } : m))
        );
        setIsStreaming(false);
        setTimeout(() => inputRef.current?.focus(), 100);
      }
    );
  }, [input, isStreaming, session, selectedDocIds]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendQuery();
    }
  };

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Context indicator */}
      {selectedDocIds.size > 0 && (
        <div className="flex items-center gap-2 rounded-xl bg-primary-50 px-3 py-2 dark:bg-primary-950/20">
          <span className="text-xs text-primary-700 dark:text-primary-300">
            Querying {selectedDocIds.size} selected document{selectedDocIds.size !== 1 ? "s" : ""}
          </span>
        </div>
      )}
      {selectedDocIds.size === 0 && (
        <div className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2 dark:bg-gray-800/50">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Querying all your documents. Select documents on the left to narrow the search.
          </span>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-1">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 dark:bg-primary-900/30">
              <Bot className="h-7 w-7 text-primary-500" />
            </div>
            <p className="font-medium text-gray-700 dark:text-gray-300">Ask anything</p>
            <p className="mt-1 text-sm text-gray-400 dark:text-gray-500">
              DocMind will search your documents and cite every source.
            </p>
            <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {[
                "Summarize the main findings",
                "What are the key risks mentioned?",
                "List all important dates",
                "What are the termination clauses?",
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => { setInput(suggestion); inputRef.current?.focus(); }}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-left text-sm text-gray-600 shadow-elevation1 transition-all hover:border-primary-200 hover:shadow-elevation2 hover:text-primary-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400 dark:hover:border-primary-700 dark:hover:text-primary-300"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className={cn("flex gap-3", msg.type === "user" ? "flex-row-reverse" : "flex-row")}
            >
              {/* Avatar */}
              <div
                className={cn(
                  "flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center text-white text-sm",
                  msg.type === "user" ? "bg-gray-700 dark:bg-gray-600" : "bg-primary-500"
                )}
              >
                {msg.type === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </div>

              {/* Bubble */}
              <div className={cn("max-w-[80%] space-y-3", msg.type === "user" ? "items-end" : "items-start")}>
                <div
                  className={cn(
                    "rounded-2xl px-4 py-3 text-sm",
                    msg.type === "user"
                      ? "bg-primary-500 text-white"
                      : "bg-white text-gray-800 shadow-elevation1 dark:bg-gray-900 dark:text-gray-200"
                  )}
                >
                  {msg.type === "assistant" ? (
                    <div className={cn("prose prose-sm max-w-none dark:prose-invert", msg.isStreaming && msg.content && "streaming-cursor")}>
                      {msg.content ? (
                        <ReactMarkdown>{msg.content}</ReactMarkdown>
                      ) : (
                        <div className="flex items-center gap-2 text-gray-400">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Thinking…</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p>{msg.content}</p>
                  )}
                </div>

                {/* References */}
                {msg.type === "assistant" && !msg.isStreaming && msg.references && msg.references.length > 0 && (
                  <ReferencesPanel references={msg.references} />
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="flex gap-2 rounded-2xl border border-gray-200 bg-white p-2 shadow-elevation2 dark:border-gray-700 dark:bg-gray-900">
        <Input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask anything about your documents…"
          disabled={isStreaming}
          className="border-0 shadow-none focus-visible:ring-0 bg-transparent"
        />
        <Button
          onClick={sendQuery}
          disabled={!input.trim() || isStreaming}
          size="icon"
          className="flex-shrink-0"
        >
          {isStreaming ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </Button>
      </div>
    </div>
  );
}
