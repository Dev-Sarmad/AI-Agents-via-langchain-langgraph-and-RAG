import { useRef, useState } from "react";
import {
  Database,
  FileText,
  Loader2,
  Search,
  Trash2,
  UploadCloud,
} from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { IndexedDocument } from "@/types/rag";

interface DocumentSidebarProps {
  documents: IndexedDocument[];
  selectedDocumentId: string | null;
  onSelectDocument: (documentId: string | null) => void;
  onUploadFile: (file: File) => Promise<void>;
  onDeleteDocument: (documentId: string) => Promise<void>;
  uploadProgress: number | null;
  isUploading: boolean;
  uploadError: string | null;
  dbConnected: boolean;
  topK: number;
  onTopKChange: (value: number) => void;
}

export function DocumentSidebar({
  documents,
  selectedDocumentId,
  onSelectDocument,
  onUploadFile,
  onDeleteDocument,
  uploadProgress,
  isUploading,
  uploadError,
  dbConnected,
  topK,
  onTopKChange,
}: DocumentSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<IndexedDocument | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);

  const filteredDocs = documents.filter((doc) =>
    doc.filename.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  async function handleFileSelect(files: FileList | null) {
    if (!files || files.length === 0) return;
    await onUploadFile(files[0]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    setIsDeleting(true);
    try {
      await onDeleteDocument(confirmDelete.documentId);
      setConfirmDelete(null);
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="flex h-full flex-col bg-[var(--ios-sidebar)]">
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="size-4 text-primary" />
            <h2 className="text-sm font-semibold tracking-tight">
              Knowledge Base
            </h2>
          </div>
          <Badge variant="secondary" className="font-mono text-[11px]">
            {documents.length} {documents.length === 1 ? "doc" : "docs"}
          </Badge>
        </div>

        {/* Drag & Drop Upload Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (!isUploading && dbConnected) {
              void handleFileSelect(e.dataTransfer.files);
            }
          }}
          onClick={() => {
            if (!isUploading && dbConnected) {
              fileInputRef.current?.click();
            }
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !isUploading && dbConnected) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={cn(
            "group relative flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed bg-card/80 p-4 text-center transition-all",
            dbConnected
              ? "cursor-pointer hover:border-primary/50 hover:bg-card"
              : "cursor-not-allowed opacity-50",
            isDragging && "border-primary bg-accent scale-[0.99]",
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.md"
            className="hidden"
            onChange={(e) => void handleFileSelect(e.target.files)}
            disabled={isUploading || !dbConnected}
          />
          {isUploading ? (
            <>
              <Loader2 className="size-5 animate-spin text-primary" />
              <p className="text-xs font-medium">
                {uploadProgress !== null && uploadProgress < 100
                  ? `Uploading... ${uploadProgress}%`
                  : "Chunking & embedding vectors..."}
              </p>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all duration-300"
                  style={{ width: `${uploadProgress ?? 100}%` }}
                />
              </div>
            </>
          ) : (
            <>
              <div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary transition-transform group-hover:scale-105">
                <UploadCloud className="size-4" />
              </div>
              <p className="text-xs font-medium">
                Drop PDF, TXT, or MD here
              </p>
              <p className="text-[11px] text-muted-foreground">
                or click to browse (max 25 MB)
              </p>
            </>
          )}
        </div>

        {uploadError && (
          <Alert variant="destructive" className="py-2.5">
            <AlertDescription className="text-xs">
              {uploadError}
            </AlertDescription>
          </Alert>
        )}
      </div>

      <Separator />

      {/* Document Filter & List */}
      <div className="flex flex-1 flex-col min-h-0 p-4 gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter documents..."
            className="h-9 sm:h-8 pl-8 text-base sm:text-xs"
          />
        </div>

        <ScrollArea className="flex-1 min-h-0 -mx-1 px-1">
          <div className="space-y-1.5 pb-2">
            <button
              type="button"
              onClick={() => onSelectDocument(null)}
              className={cn(
                "w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition-colors cursor-pointer",
                selectedDocumentId === null
                  ? "bg-accent text-primary font-semibold border border-primary/20"
                  : "bg-card/70 hover:bg-card text-muted-foreground",
              )}
            >
              <span>All Indexed Documents</span>
              <Badge variant="outline" className="font-mono text-[10px]">
                {documents.reduce((acc, d) => acc + d.chunkCount, 0)} chunks
              </Badge>
            </button>

            {filteredDocs.length === 0 ? (
              <div className="rounded-2xl border border-dashed bg-card/60 p-4 text-center text-xs text-muted-foreground">
                {documents.length === 0
                  ? "No documents indexed yet. Upload a PDF or index the sample report."
                  : "No matching documents found."}
              </div>
            ) : (
              filteredDocs.map((doc) => {
                const isSelected = selectedDocumentId === doc.documentId;
                return (
                  <div
                    key={doc.documentId}
                    className={cn(
                      "group flex items-start gap-2 rounded-xl border px-3 py-2.5 transition-colors",
                      isSelected
                        ? "border-primary/30 bg-accent"
                        : "border-transparent bg-card/70 hover:border-border hover:bg-card",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onSelectDocument(isSelected ? null : doc.documentId)
                      }
                      className="flex flex-1 items-start gap-2 min-w-0 text-left cursor-pointer"
                    >
                      <FileText
                        className={cn(
                          "mt-0.5 size-3.5 shrink-0",
                          isSelected ? "text-primary" : "text-muted-foreground",
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium">
                          {doc.filename}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                          <span className="font-mono">
                            {doc.chunkCount} chunks
                          </span>
                          {doc.totalPages && (
                            <>
                              <span>·</span>
                              <span>{doc.totalPages} pages</span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 lg:size-6 shrink-0 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 hover:text-destructive"
                          onClick={() => setConfirmDelete(doc)}
                          aria-label={`Remove ${doc.filename}`}
                        >
                          <Trash2 className="size-3.5 lg:size-3" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Remove document vectors</TooltipContent>
                    </Tooltip>
                  </div>
                );
              })
            )}
          </div>
        </ScrollArea>
      </div>

      <Separator />

      {/* Retrieval Parameter Controls */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="text-xs font-medium text-muted-foreground underline decoration-dotted cursor-help">
                Top-K Retrieval Depth
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              Number of highest-scoring semantic chunks sent to the LLM context
              window per query.
            </TooltipContent>
          </Tooltip>
          <Badge variant="secondary" className="font-mono text-xs">
            k = {topK}
          </Badge>
        </div>
        <Slider
          value={[topK]}
          min={1}
          max={10}
          step={1}
          onValueChange={([val]) => onTopKChange(val)}
        />
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(confirmDelete)}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setConfirmDelete(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Document Vectors</DialogTitle>
            <DialogDescription>
              This will permanently remove{" "}
              <span className="font-medium text-foreground">
                {confirmDelete?.filename}
              </span>{" "}
              ({confirmDelete?.chunkCount} chunks) from your MongoDB Atlas
              vector collection.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => setConfirmDelete(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleConfirmDelete()}
              disabled={isDeleting}
            >
              {isDeleting && <Loader2 className="size-4 animate-spin" />}
              Delete Vectors
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
