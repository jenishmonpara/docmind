"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Trash2, RefreshCw, FileText, CheckCircle, Clock, AlertCircle, Loader2 } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { fetchDocuments, deleteDocument } from "@/lib/api";
import { formatFileSize, formatDate, getFileIcon } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Document } from "@/types";

const STATUS_CONFIG = {
  queued: { label: "Queued", variant: "secondary" as const, icon: Clock },
  processing: { label: "Processing", variant: "warning" as const, icon: Loader2 },
  ready: { label: "Ready", variant: "success" as const, icon: CheckCircle },
  error: { label: "Error", variant: "destructive" as const, icon: AlertCircle },
};

interface DocumentListProps {
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  selectable?: boolean;
}

export default function DocumentList({ selectedIds, onSelectionChange, selectable = false }: DocumentListProps) {
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["documents"],
    queryFn: fetchDocuments,
    refetchInterval: (query) => {
      const docs = query.state.data?.documents ?? [];
      const hasPending = docs.some((d) => d.status === "queued" || d.status === "processing");
      return hasPending ? 3000 : false;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteDocument,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      toast.success("Document deleted");
    },
    onError: () => toast.error("Failed to delete document"),
  });

  const toggleSelection = (id: string) => {
    if (!onSelectionChange || !selectedIds) return;
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectionChange(next);
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20 w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-center dark:border-red-900/20 dark:bg-red-950/20">
        <AlertCircle className="mx-auto mb-2 h-8 w-8 text-red-500" />
        <p className="text-sm text-red-600 dark:text-red-400">Failed to load documents.</p>
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => refetch()}>
          <RefreshCw className="h-4 w-4 mr-1" /> Retry
        </Button>
      </div>
    );
  }

  const documents = data?.documents ?? [];

  if (documents.length === 0) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-gray-200 bg-white p-12 text-center dark:border-gray-800 dark:bg-gray-900">
        <FileText className="mx-auto mb-3 h-10 w-10 text-gray-300 dark:text-gray-600" />
        <p className="font-medium text-gray-500 dark:text-gray-400">No documents yet</p>
        <p className="mt-1 text-sm text-gray-400 dark:text-gray-500">
          Upload documents above to get started.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm text-gray-500 dark:text-gray-400">
          {documents.length} document{documents.length !== 1 ? "s" : ""}
          {selectable && selectedIds && selectedIds.size > 0 && (
            <span className="ml-2 font-medium text-primary-600 dark:text-primary-400">
              · {selectedIds.size} selected
            </span>
          )}
        </span>
        {selectable && selectedIds && documents.some((d) => d.status === "ready") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const readyIds = new Set(documents.filter((d) => d.status === "ready").map((d) => d.id));
              onSelectionChange?.(readyIds);
            }}
          >
            Select all ready
          </Button>
        )}
      </div>

      <AnimatePresence mode="popLayout">
        {documents.map((doc: Document) => {
          const statusCfg = STATUS_CONFIG[doc.status] ?? STATUS_CONFIG.queued;
          const isSelected = selectedIds?.has(doc.id) ?? false;

          return (
            <motion.div
              key={doc.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={`group flex items-center gap-4 rounded-2xl border bg-white px-4 py-3.5 shadow-elevation1 transition-all duration-200 hover:shadow-elevation2 dark:bg-gray-900 ${
                selectable ? "cursor-pointer" : ""
              } ${
                isSelected
                  ? "border-primary-300 ring-1 ring-primary-200 dark:border-primary-700 dark:ring-primary-900"
                  : "border-gray-100 dark:border-gray-800"
              }`}
              onClick={selectable ? () => toggleSelection(doc.id) : undefined}
            >
              {selectable && (
                <div
                  className={`flex-shrink-0 h-5 w-5 rounded border-2 transition-colors ${
                    isSelected
                      ? "border-primary-500 bg-primary-500"
                      : "border-gray-300 dark:border-gray-600"
                  } flex items-center justify-center`}
                >
                  {isSelected && <CheckCircle className="h-3.5 w-3.5 text-white" />}
                </div>
              )}

              <span className="text-2xl flex-shrink-0">{getFileIcon(doc.file_type)}</span>

              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-gray-800 dark:text-gray-200">
                  {doc.original_filename}
                </p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs text-gray-400">
                    {formatFileSize(doc.file_size)}
                    {doc.pages ? ` · ${doc.pages} page${doc.pages !== 1 ? "s" : ""}` : ""}
                  </span>
                  <span className="text-xs text-gray-300 dark:text-gray-600">·</span>
                  <span className="text-xs text-gray-400">{formatDate(doc.created_at)}</span>
                </div>
              </div>

              <Badge variant={statusCfg.variant} className="flex-shrink-0 gap-1">
                <statusCfg.icon
                  className={`h-3 w-3 ${doc.status === "processing" ? "animate-spin" : ""}`}
                />
                {statusCfg.label}
              </Badge>

              <Button
                variant="ghost"
                size="icon"
                className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteMutation.mutate(doc.id);
                }}
                disabled={deleteMutation.isPending}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
