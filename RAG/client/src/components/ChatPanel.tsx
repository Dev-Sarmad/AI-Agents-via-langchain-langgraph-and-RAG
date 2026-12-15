import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Bot,
  Check,
  Copy,
  FileSearch,
  Filter,
  Loader2,
  Sparkles,
  User,
  X,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { ChatMessage, IndexedDocument, SourceChunk } from "@/types/rag";

const STARTER_PROMPTS = [
  "Summarize the main findings and benchmarks in the indexed documents.",
  "What retrieval techniques or architectures are compared in the report?",
  "What metrics are used to evaluate RAG accuracy and latency?",
  "List the key recommendations for enterprise RAG deployments.",
];

interface ChatPanelProps {
  messages: ChatMessage[];
  isLoading: boolean;
  dbConnected: boolean;
  selectedDocument: IndexedDocument | null;
  onClearDocumentFilter: () => void;
  onSendMessage: (prompt: string) => Promise<void>;
  onInspectSources: (sources: SourceChunk[], selectedId?: number) => void;
}

export function ChatPanel({
  messages,
  isLoading,
  dbConnected,
  selectedDocument,
  onClearDocumentFilter,
  onSendMessage,
  onInspectSources,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  async function handleSubmit() {
    const trimmed = input.trim();
    if (!trimmed || isLoading || !dbConnected) return;
    setInput("");
    await onSendMessage(trimmed);
  }

  async function handleCopy(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  }

  return (
    <div className="flex h-full flex-col min-w-0">
      <ScrollArea className="flex-1 min-h-0">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 sm:gap-6 px-3 py-4 sm:px-6 sm:py-6">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-6 sm:py-12 text-center">
              <div className="mb-4 flex size-14 sm:size-15 items-center justify-center rounded-[18px] bg-gradient-to-b from-[#3498ff] to-primary text-primary-foreground shadow-md">
                <Sparkles className="size-7" />
              </div>
              <h1 className="text-xl font-semibold tracking-tight sm:text-[26px]">
                Ask anything about your documents
              </h1>
              <p className="mt-2 max-w-md text-sm text-muted-foreground">
                Queries are embedded with Gemini, matched against MongoDB Atlas
                Vector Search, and answered strictly from retrieved context.
              </p>

              <div className="mt-8 grid w-full gap-2.5 sm:grid-cols-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <Card
                    key={prompt}
                    onClick={() => {
                      if (dbConnected && !isLoading) {
                        void onSendMessage(prompt);
                      }
                    }}
                    className={cn(
                      "gap-0 p-3.5 text-left text-xs transition-all",
                      dbConnected
                        ? "cursor-pointer hover:border-primary/40 hover:bg-card/90 active:scale-[0.99]"
                        : "opacity-50 cursor-not-allowed",
                    )}
                  >
                    <p className="font-medium leading-relaxed text-foreground/90">
                      {prompt}
                    </p>
                  </Card>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={cn(
                    "flex gap-3",
                    isUser ? "justify-end" : "justify-start",
                  )}
                >
                  {!isUser && (
                    <div
                      className={cn(
                        "mt-0.5 hidden sm:flex size-8 shrink-0 items-center justify-center rounded-full border",
                        msg.error
                          ? "border-destructive/30 bg-destructive/10 text-destructive"
                          : "border-primary/20 bg-primary/10 text-primary",
                      )}
                    >
                      <Bot className="size-4" />
                    </div>
                  )}

                  <div
                    className={cn(
                      "flex max-w-[90%] sm:max-w-[82%] min-w-0 flex-col gap-2",
                      isUser && "items-end",
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-full rounded-[20px] px-3.5 sm:px-4 py-2.5 text-[15px] sm:text-[14.5px]",
                        isUser
                          ? "bg-primary text-primary-foreground rounded-br-[6px] shadow-xs"
                          : msg.error
                            ? "border border-destructive/30 bg-destructive/10 text-destructive rounded-bl-[6px]"
                            : "bg-[var(--ios-bubble-incoming)] text-foreground rounded-bl-[6px]",
                      )}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap break-words leading-relaxed">
                          {msg.content}
                        </p>
                      ) : (
                        <div className="rag-prose">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {msg.content}
                          </ReactMarkdown>
                        </div>
                      )}
                    </div>

                    {/* Assistant Metadata & Source Citations */}
                    {!isUser && !msg.error && (
                      <div className="flex flex-wrap items-center gap-1.5 px-1">
                        {msg.sources && msg.sources.length > 0 && (
                          <>
                            {msg.sources.map((src) => (
                              <button
                                key={src.id}
                                type="button"
                                onClick={() =>
                                  onInspectSources(msg.sources!, src.id)
                                }
                                className="inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent cursor-pointer"
                              >
                                <FileSearch className="size-3 text-primary" />
                                <span>
                                  Doc {src.id}
                                  {src.page !== null ? ` · p.${src.page}` : ""}
                                </span>
                                {src.score !== null && (
                                  <span className="font-mono text-[10px] text-muted-foreground">
                                    {Math.round(src.score * 100)}%
                                  </span>
                                )}
                              </button>
                            ))}
                          </>
                        )}

                        {typeof msg.latencyMs === "number" && (
                          <Badge
                            variant="outline"
                            className="font-mono text-[10px] text-muted-foreground"
                          >
                            {(msg.latencyMs / 1000).toFixed(2)}s
                          </Badge>
                        )}

                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-6 rounded-full text-muted-foreground"
                          onClick={() => void handleCopy(msg.id, msg.content)}
                          title="Copy response"
                        >
                          {copiedId === msg.id ? (
                            <Check className="size-3 text-[var(--ios-green)]" />
                          ) : (
                            <Copy className="size-3" />
                          )}
                        </Button>
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="mt-0.5 hidden sm:flex size-8 shrink-0 items-center justify-center rounded-full border bg-card text-secondary-foreground">
                      <User className="size-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}

          {isLoading && (
            <div className="flex items-start gap-3">
              <div className="hidden sm:flex size-8 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-primary">
                <Bot className="size-4" />
              </div>
              <div className="flex items-center gap-2 rounded-[20px] rounded-bl-[6px] bg-[var(--ios-bubble-incoming)] px-4 py-2.5 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin text-primary shrink-0" />
                <span>Searching vector embeddings & generating grounded answer...</span>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      {/* Composer */}
      <div className="border-t bg-[var(--ios-bar)] backdrop-blur-xl px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4">
        <div className="mx-auto max-w-3xl space-y-2">
          {selectedDocument && (
            <div className="flex items-center gap-2 min-w-0">
              <Badge variant="secondary" className="gap-1.5 text-xs max-w-full">
                <Filter className="size-3 shrink-0 text-primary" />
                <span className="truncate">Scoped to: {selectedDocument.filename}</span>
                <button
                  type="button"
                  onClick={onClearDocumentFilter}
                  className="ml-0.5 rounded-full hover:text-foreground cursor-pointer shrink-0"
                  aria-label="Clear document filter"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            </div>
          )}

          <div className="relative flex items-end gap-2 rounded-[24px] border bg-card p-1.5 pl-3 shadow-[0_1px_3px_rgba(0,0,0,0.05)] focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              placeholder={
                dbConnected
                  ? "Ask a question grounded in your knowledge base..."
                  : "Connect MongoDB Atlas to start querying documents..."
              }
              disabled={!dbConnected || isLoading}
              rows={1}
              className="min-h-9 max-h-36 resize-none border-0 bg-transparent px-1 py-2 text-base sm:text-[14.5px] shadow-none focus-visible:ring-0"
            />
            <Button
              size="icon"
              onClick={() => void handleSubmit()}
              disabled={!input.trim() || isLoading || !dbConnected}
              className="size-8 shrink-0 rounded-full"
              aria-label="Send message"
            >
              {isLoading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ArrowUp className="size-4" />
              )}
            </Button>
          </div>
          <p className="text-center text-[11px] text-muted-foreground">
            Answers are strictly grounded in retrieved MongoDB vector chunks.
            <span className="hidden sm:inline">
              {" "}
              Press <kbd className="rounded border px-1 font-mono text-[10px]">Enter</kbd> to send.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
