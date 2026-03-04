"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, PanelLeftOpen, PanelLeftClose } from "lucide-react";
import Navbar from "@/components/navbar";
import DocumentList from "@/components/document-list";
import QueryInterface from "@/components/query-interface";
import { Button } from "@/components/ui/button";

export default function QueryPage() {
  const [selectedDocIds, setSelectedDocIds] = useState<Set<string>>(new Set());
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="flex h-screen flex-col bg-gray-50 dark:bg-gray-950">
      <Navbar />

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar — document selector */}
        <motion.aside
          initial={false}
          animate={{ width: sidebarOpen ? 320 : 0, opacity: sidebarOpen ? 1 : 0 }}
          transition={{ duration: 0.25, ease: "easeInOut" }}
          className="flex-shrink-0 overflow-hidden border-r border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900"
        >
          <div className="flex h-full w-[320px] flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-gray-800">
              <div>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">Filter by Document</p>
                <p className="text-xs text-gray-400">Select to narrow your query</p>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <DocumentList
                selectable
                selectedIds={selectedDocIds}
                onSelectionChange={setSelectedDocIds}
              />
            </div>
          </div>
        </motion.aside>

        {/* Main query area */}
        <main className="flex flex-1 flex-col overflow-hidden">
          {/* Toolbar */}
          <div className="flex items-center gap-2 border-b border-gray-100 bg-white px-4 py-2.5 dark:border-gray-800 dark:bg-gray-900">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle document sidebar"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
            </Button>
            <div className="h-4 w-px bg-gray-200 dark:bg-gray-700" />
            <Link href="/dashboard">
              <Button variant="ghost" size="sm" className="gap-1 text-gray-500">
                <ArrowLeft className="h-3.5 w-3.5" />
                Documents
              </Button>
            </Link>
          </div>

          {/* Chat area */}
          <div className="flex flex-1 flex-col overflow-hidden p-4">
            <QueryInterface selectedDocIds={selectedDocIds} />
          </div>
        </main>
      </div>
    </div>
  );
}
