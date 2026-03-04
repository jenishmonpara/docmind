"use client";

import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import { Upload, X, CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { uploadDocument } from "@/lib/api";
import { cn, formatFileSize, getFileIcon } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const ACCEPTED_TYPES = {
  "application/pdf": [".pdf"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "text/plain": [".txt"],
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
};

interface UploadFile {
  file: File;
  id: string;
  progress: number;
  status: "pending" | "uploading" | "success" | "error";
  error?: string;
}

interface DocumentUploadProps {
  onUploadComplete: () => void;
}

export default function DocumentUpload({ onUploadComplete }: DocumentUploadProps) {
  const [uploadFiles, setUploadFiles] = useState<UploadFile[]>([]);

  const updateFile = (id: string, updates: Partial<UploadFile>) => {
    setUploadFiles((prev) => prev.map((f) => (f.id === id ? { ...f, ...updates } : f)));
  };

  const processFile = async (uploadFile: UploadFile) => {
    updateFile(uploadFile.id, { status: "uploading" });
    try {
      await uploadDocument(uploadFile.file, (pct) =>
        updateFile(uploadFile.id, { progress: pct })
      );
      updateFile(uploadFile.id, { status: "success", progress: 100 });
      toast.success(`${uploadFile.file.name} uploaded and queued for processing`);
      onUploadComplete();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Upload failed";
      updateFile(uploadFile.id, { status: "error", error: msg });
      toast.error(`Failed to upload ${uploadFile.file.name}`);
    }
  };

  const onDrop = useCallback(
    (accepted: File[], rejected: File[]) => {
      if (rejected.length > 0) {
        toast.error(`${rejected.length} file(s) rejected. Check file type and size.`);
      }

      const newFiles: UploadFile[] = accepted.map((file) => ({
        file,
        id: `${file.name}-${Date.now()}-${Math.random()}`,
        progress: 0,
        status: "pending",
      }));

      setUploadFiles((prev) => [...prev, ...newFiles]);
      newFiles.forEach(processFile);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED_TYPES,
    maxSize: 50 * 1024 * 1024, // 50 MB
    multiple: true,
  });

  const removeFile = (id: string) => {
    setUploadFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const clearCompleted = () => {
    setUploadFiles((prev) => prev.filter((f) => f.status === "uploading" || f.status === "pending"));
  };

  return (
    <div className="space-y-4">
      {/* Drop zone */}
      <div
        {...getRootProps()}
        className={cn(
          "relative cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition-all duration-200",
          isDragActive
            ? "border-primary-500 bg-primary-50 dark:bg-primary-950/20"
            : "border-gray-200 bg-white hover:border-primary-300 hover:bg-primary-50/40 dark:border-gray-700 dark:bg-gray-900 dark:hover:border-primary-700 dark:hover:bg-primary-950/10"
        )}
      >
        <input {...getInputProps()} />
        <motion.div
          animate={isDragActive ? { scale: 1.05 } : { scale: 1 }}
          transition={{ type: "spring", stiffness: 400 }}
        >
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 dark:bg-primary-900/30">
            <Upload className="h-7 w-7 text-primary-600 dark:text-primary-400" />
          </div>
          <p className="text-base font-medium text-gray-700 dark:text-gray-200">
            {isDragActive ? "Drop files here" : "Drag & drop files here"}
          </p>
          <p className="mt-1 text-sm text-gray-400 dark:text-gray-500">
            or click to browse — PDF, DOCX, TXT, PNG, JPG · Max 50 MB
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {["PDF", "DOCX", "TXT", "PNG", "JPG"].map((ext) => (
              <span
                key={ext}
                className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-400"
              >
                {ext}
              </span>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Upload queue */}
      <AnimatePresence>
        {uploadFiles.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="rounded-2xl border border-gray-100 bg-white shadow-card dark:border-gray-800 dark:bg-gray-900"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-800">
              <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
                Uploading ({uploadFiles.length})
              </span>
              <Button variant="ghost" size="sm" onClick={clearCompleted}>
                Clear done
              </Button>
            </div>
            <ul className="divide-y divide-gray-50 dark:divide-gray-800">
              {uploadFiles.map((uf) => (
                <motion.li
                  key={uf.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 8 }}
                  className="flex items-center gap-3 px-4 py-3"
                >
                  <span className="text-2xl">{getFileIcon(uf.file.name.split(".").pop() ?? "")}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-800 dark:text-gray-200">
                      {uf.file.name}
                    </p>
                    <div className="flex items-center gap-2">
                      <p className="text-xs text-gray-400">{formatFileSize(uf.file.size)}</p>
                      {uf.status === "uploading" && (
                        <>
                          <div className="flex-1 h-1 rounded-full bg-gray-100 dark:bg-gray-800 max-w-[120px]">
                            <div
                              className="h-full rounded-full bg-primary-500 transition-all duration-300"
                              style={{ width: `${uf.progress}%` }}
                            />
                          </div>
                          <span className="text-xs text-gray-400">{uf.progress}%</span>
                        </>
                      )}
                      {uf.status === "error" && (
                        <span className="text-xs text-red-500">{uf.error}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex-shrink-0">
                    {uf.status === "pending" && (
                      <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                    )}
                    {uf.status === "uploading" && (
                      <Loader2 className="h-4 w-4 animate-spin text-primary-500" />
                    )}
                    {uf.status === "success" && (
                      <CheckCircle className="h-4 w-4 text-green-500" />
                    )}
                    {uf.status === "error" && (
                      <AlertCircle className="h-4 w-4 text-red-500" />
                    )}
                  </div>
                  <button
                    onClick={() => removeFile(uf.id)}
                    className="ml-1 rounded-full p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
