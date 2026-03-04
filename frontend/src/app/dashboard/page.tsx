"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, UploadCloud, Files } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import Navbar from "@/components/navbar";
import DocumentUpload from "@/components/document-upload";
import DocumentList from "@/components/document-list";
import { Button } from "@/components/ui/button";

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const [showUpload, setShowUpload] = useState(true);

  const handleUploadComplete = () => {
    queryClient.invalidateQueries({ queryKey: ["documents"] });
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        {/* Page header */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 flex items-center justify-between"
        >
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Documents</h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Upload and manage your documents for AI-powered analysis.
            </p>
          </div>
          <Link href="/query">
            <Button className="gap-2">
              Query Documents
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </motion.div>

        {/* Upload section */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mb-6"
        >
          <button
            onClick={() => setShowUpload((v) => !v)}
            className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:text-primary-600 transition-colors"
          >
            <UploadCloud className="h-4 w-4" />
            Upload Documents
            <span className="ml-1 text-xs text-gray-400 font-normal">
              ({showUpload ? "hide" : "show"})
            </span>
          </button>
          {showUpload && <DocumentUpload onUploadComplete={handleUploadComplete} />}
        </motion.section>

        {/* Document list */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-200">
            <Files className="h-4 w-4" />
            Your Documents
          </div>
          <DocumentList />
        </motion.section>
      </main>
    </div>
  );
}
