"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, FileText, BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Reference } from "@/types";

interface ReferencesPanelProps {
  references: Reference[];
}

export default function ReferencesPanel({ references }: ReferencesPanelProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  if (references.length === 0) return null;

  // Group by document
  const grouped = references.reduce<Record<string, Reference[]>>((acc, ref) => {
    const key = `${ref.doc_id}||${ref.doc_name}`;
    if (!acc[key]) acc[key] = [];
    acc[key].push(ref);
    return acc;
  }, {});

  const toggleExpanded = (idx: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  return (
    <div className="rounded-2xl border border-gray-100 bg-white shadow-card dark:border-gray-800 dark:bg-gray-900">
      {/* Header */}
      <button
        onClick={() => setIsOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-primary-500" />
          <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
            Sources
          </span>
          <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-primary-900/30 dark:text-primary-300">
            {references.length}
          </span>
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-gray-400 transition-transform duration-200",
            isOpen ? "rotate-180" : ""
          )}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="border-t border-gray-50 dark:border-gray-800 divide-y divide-gray-50 dark:divide-gray-800">
              {Object.entries(grouped).map(([key, refs], groupIdx) => {
                const docName = key.split("||")[1];
                return (
                  <div key={key} className="px-4 py-3">
                    <div className="flex items-center gap-2 mb-2">
                      <FileText className="h-3.5 w-3.5 text-gray-400" />
                      <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 truncate">
                        {docName}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {refs.map((ref, refIdx) => {
                        const itemIdx = groupIdx * 100 + refIdx;
                        const isExpanded = expanded.has(itemIdx);
                        return (
                          <div
                            key={refIdx}
                            className="rounded-xl bg-gray-50 dark:bg-gray-800/50"
                          >
                            <button
                              onClick={() => toggleExpanded(itemIdx)}
                              className="flex w-full items-start gap-2 px-3 py-2 text-left"
                            >
                              <span className="mt-0.5 flex-shrink-0 rounded-md bg-primary-100 px-1.5 py-0.5 text-xs font-bold text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                                p.{ref.page_num}
                              </span>
                              <p className={cn("flex-1 text-xs text-gray-600 dark:text-gray-400", !isExpanded && "line-clamp-2")}>
                                {ref.excerpt}
                              </p>
                              <ChevronDown
                                className={cn(
                                  "mt-0.5 h-3 w-3 flex-shrink-0 text-gray-400 transition-transform",
                                  isExpanded && "rotate-180"
                                )}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
