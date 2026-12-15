import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Database,
  Menu,
  Moon,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Sun,
} from "lucide-react";

import { ChatPanel } from "@/components/ChatPanel";
import { DocumentSidebar } from "@/components/DocumentSidebar";
import { SourcesPanel } from "@/components/SourcesPanel";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  deleteDocument,
  extractApiError,
  fetchDocuments,
  fetchHealth,
  queryRag,
  uploadDocument,
} from "@/lib/api";
import type {
  ChatMessage,
  HealthStatus,
  IndexedDocument,
  SourceChunk,
} from "@/types/rag";

export default function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);

  const [documents, setDocuments] = useState<IndexedDocument[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(
    null,
  );
  const [topK, setTopK] = useState(5);

  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isQuerying, setIsQuerying] = useState(false);
  const [activeSources, setActiveSources] = useState<SourceChunk[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<number | null>(null);

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState("docs");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  const refreshAll = useCallback(async () => {
    setHealthLoading(true);
    try {
      const status = await fetchHealth();
      setHealth(status);
      if (status.dbConnected) {
        const docs = await fetchDocuments();
        setDocuments(docs);
      } else {
        setDocuments([]);
      }
    } catch (error) {
      setHealth({
        ok: false,
        server: "unreachable",
        dbConnected: false,
        dbError: extractApiError(error),
        model: "openai/gpt-oss-120b",
        embeddingModel: "gemini-embedding-001",
        stats: { totalChunks: 0, totalDocuments: 0 },
      });
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  async function handleUploadFile(file: File) {
    setUploadError(null);
    setIsUploading(true);
    setUploadProgress(0);
    try {
      await uploadDocument(file, (pct) => setUploadProgress(pct));
      await refreshAll();
    } catch (error) {
      setUploadError(extractApiError(error));
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
    }
  }

  async function handleDeleteDocument(documentId: string) {
    setUploadError(null);
    try {
      await deleteDocument(documentId);
      if (selectedDocumentId === documentId) {
        setSelectedDocumentId(null);
      }
      await refreshAll();
    } catch (error) {
      setUploadError(extractApiError(error));
    }
  }

  async function handleSendMessage(prompt: string) {
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: prompt,
      createdAt: new Date().toISOString(),
    };

    const history = messages
      .filter((m) => !m.error)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMessage]);
    setIsQuerying(true);

    const start = performance.now();
    try {
      const result = await queryRag({
        prompt,
        topK,
        documentId: selectedDocumentId,
        history,
      });

      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: result.ai,
        sources: result.sources,
        retrievedCount: result.retrievedCount,
        latencyMs: Math.round(performance.now() - start),
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
      if (result.sources.length > 0) {
        setActiveSources(result.sources);
        setSelectedSourceId(result.sources[0].id);
      }
    } catch (error) {
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: extractApiError(error),
        error: true,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsQuerying(false);
    }
  }

  function handleInspectSources(sources: SourceChunk[], selectedId?: number) {
    setActiveSources(sources);
    setSelectedSourceId(selectedId ?? sources[0]?.id ?? null);
    if (window.innerWidth < 1280) {
      setMobileTab("sources");
      setMobileDrawerOpen(true);
    }
  }

  const dbConnected = Boolean(health?.dbConnected);
  const selectedDocument =
    documents.find((d) => d.documentId === selectedDocumentId) ?? null;

  return (
    <TooltipProvider>
      <div className="flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground">
        {/* Top Bar */}
        <header className="flex min-h-14 shrink-0 items-center justify-between gap-2 border-b bg-[var(--ios-bar)] backdrop-blur-xl px-3 sm:px-4 pt-[env(safe-area-inset-top)]">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden rounded-full shrink-0"
              onClick={() => {
                setMobileTab("docs");
                setMobileDrawerOpen(true);
              }}
              aria-label="Open workspace drawer"
            >
              <Menu className="size-4" />
            </Button>

            <div className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-b from-[#3498ff] to-primary text-primary-foreground shadow-xs">
              <Sparkles className="size-4" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm sm:text-[15px] font-semibold tracking-tight">
                  DocuMind RAG
                </span>
                <Badge
                  variant="outline"
                  className="hidden sm:inline-flex font-mono text-[10px]"
                >
                  {health?.model || "openai/gpt-oss-120b"}
                </Badge>
              </div>
              <p className="hidden md:block truncate text-[11px] text-muted-foreground">
                MongoDB Atlas Vector Search · {health?.embeddingModel || "gemini-embedding-001"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <Badge
              variant={dbConnected ? "success" : "destructive"}
              className="gap-1.5 text-[11px] sm:text-xs"
            >
              <span
                className={`size-1.5 rounded-full ${
                  dbConnected ? "bg-[var(--ios-green)]" : "bg-destructive"
                }`}
              />
              <span className="hidden sm:inline">
                {healthLoading
                  ? "Checking..."
                  : dbConnected
                    ? `Atlas Connected · ${health?.stats.totalChunks ?? 0} chunks`
                    : "Atlas Disconnected"}
              </span>
              <span className="sm:hidden">
                {healthLoading ? "..." : dbConnected ? "Online" : "Offline"}
              </span>
            </Badge>

            <Button
              variant="outline"
              size="sm"
              className="xl:hidden rounded-full text-xs px-2.5"
              onClick={() => {
                setMobileTab("sources");
                setMobileDrawerOpen(true);
              }}
              aria-label="Inspect retrieved sources"
              title="Inspect retrieved sources"
            >
              <BookOpen className="size-3.5" />
              <span className="hidden md:inline">Sources</span>
              {activeSources.length > 0 && (
                <span className="font-mono text-[10px] text-primary">
                  {activeSources.length}
                </span>
              )}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="rounded-full"
              onClick={() => void refreshAll()}
              disabled={healthLoading}
              title="Refresh connection & documents"
              aria-label="Refresh connection and documents"
            >
              <RefreshCw
                className={`size-4 ${healthLoading ? "animate-spin" : ""}`}
              />
            </Button>

            {messages.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setMessages([]);
                  setActiveSources([]);
                  setSelectedSourceId(null);
                }}
                className="rounded-full text-xs px-2.5 sm:px-3"
                title="Clear chat"
                aria-label="Clear chat"
              >
                <RotateCcw className="size-3.5" />
                <span className="hidden sm:inline">Clear Chat</span>
              </Button>
            )}

            <Button
              variant="ghost"
              size="icon"
              className="rounded-full"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>
          </div>
        </header>

        {/* Connection Error Banner */}
        {!healthLoading && health && !health.dbConnected && (
          <div className="border-b bg-destructive/5 px-4 py-2.5">
            <Alert variant="destructive" className="mx-auto max-w-5xl">
              <AlertTriangle className="size-4" />
              <div className="col-start-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <AlertTitle>Backend / MongoDB Atlas Attention Needed</AlertTitle>
                  <AlertDescription className="text-destructive/90">
                    {health.dbError ||
                      "Could not connect to MongoDB Atlas vector store."}
                  </AlertDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void refreshAll()}
                  className="shrink-0"
                >
                  Retry Connection
                </Button>
              </div>
            </Alert>
          </div>
        )}

        {/* 3-Column Workspace */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Left Sidebar: Documents */}
          <aside className="hidden lg:block w-80 shrink-0 border-r min-h-0">
            <DocumentSidebar
              documents={documents}
              selectedDocumentId={selectedDocumentId}
              onSelectDocument={setSelectedDocumentId}
              onUploadFile={handleUploadFile}
              onDeleteDocument={handleDeleteDocument}
              uploadProgress={uploadProgress}
              isUploading={isUploading}
              uploadError={uploadError}
              dbConnected={dbConnected}
              topK={topK}
              onTopKChange={setTopK}
            />
          </aside>

          {/* Center: Chat */}
          <main className="flex-1 min-w-0 min-h-0">
            <ChatPanel
              messages={messages}
              isLoading={isQuerying}
              dbConnected={dbConnected}
              selectedDocument={selectedDocument}
              onClearDocumentFilter={() => setSelectedDocumentId(null)}
              onSendMessage={handleSendMessage}
              onInspectSources={handleInspectSources}
            />
          </main>

          {/* Right Sidebar: Retrieved Sources */}
          <aside className="hidden xl:block w-96 shrink-0 border-l min-h-0">
            <SourcesPanel
              sources={activeSources}
              selectedSourceId={selectedSourceId}
              onSelectSource={setSelectedSourceId}
            />
          </aside>
        </div>

        {/* Mobile/Tablet Workspace Drawer Dialog */}
        <Dialog open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
          <DialogContent className="h-[85dvh] max-h-[85dvh] w-[calc(100%-1rem)] sm:max-w-lg flex flex-col p-0 gap-0 overflow-hidden">
            <DialogHeader className="border-b px-4 py-3">
              <DialogTitle className="text-sm">Workspace Inspector</DialogTitle>
            </DialogHeader>
            <Tabs
              value={mobileTab}
              onValueChange={setMobileTab}
              className="flex-1 flex flex-col min-h-0"
            >
              <div className="px-4 pt-3">
                <TabsList className="w-full">
                  <TabsTrigger value="docs">
                    <Database className="size-3.5" />
                    Documents ({documents.length})
                  </TabsTrigger>
                  <TabsTrigger value="sources">
                    <BookOpen className="size-3.5" />
                    Sources ({activeSources.length})
                  </TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="docs" className="flex-1 min-h-0 overflow-hidden">
                <DocumentSidebar
                  documents={documents}
                  selectedDocumentId={selectedDocumentId}
                  onSelectDocument={(id) => {
                    setSelectedDocumentId(id);
                    setMobileDrawerOpen(false);
                  }}
                  onUploadFile={handleUploadFile}
                  onDeleteDocument={handleDeleteDocument}
                  uploadProgress={uploadProgress}
                  isUploading={isUploading}
                  uploadError={uploadError}
                  dbConnected={dbConnected}
                  topK={topK}
                  onTopKChange={setTopK}
                />
              </TabsContent>
              <TabsContent value="sources" className="flex-1 min-h-0 overflow-hidden">
                <SourcesPanel
                  sources={activeSources}
                  selectedSourceId={selectedSourceId}
                  onSelectSource={setSelectedSourceId}
                />
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  );
}
