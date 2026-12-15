import { BookOpen, FileText, Layers } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import type { SourceChunk } from "@/types/rag";

interface SourcesPanelProps {
  sources: SourceChunk[];
  selectedSourceId: number | null;
  onSelectSource: (id: number | null) => void;
}

export function SourcesPanel({
  sources,
  selectedSourceId,
  onSelectSource,
}: SourcesPanelProps) {
  return (
    <div className="flex h-full flex-col bg-[var(--ios-sidebar)]">
      <div className="flex items-center justify-between border-b bg-[var(--ios-bar)] backdrop-blur-xl px-4 py-3">
        <div className="flex items-center gap-2">
          <BookOpen className="size-4 text-primary" />
          <h2 className="text-sm font-semibold tracking-tight">
            Retrieved Context
          </h2>
        </div>
        <Badge variant="secondary" className="font-mono text-[11px]">
          {sources.length} {sources.length === 1 ? "chunk" : "chunks"}
        </Badge>
      </div>

      <ScrollArea className="flex-1 min-h-0">
        {sources.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Layers className="size-5" />
            </div>
            <p className="text-sm font-medium">No sources inspected yet</p>
            <p className="mt-1 text-xs text-muted-foreground max-w-[240px]">
              Ask a question or click any source badge inside an assistant reply
              to inspect exact vector matches and similarity scores.
            </p>
          </div>
        ) : (
          <div className="space-y-3 p-4">
            {sources.map((src) => {
              const isHighlighted = selectedSourceId === src.id;
              const scorePercent =
                src.score !== null ? Math.round(src.score * 100) : null;

              return (
                <Card
                  key={`${src.id}-${src.documentId}-${src.page ?? "x"}`}
                  onClick={() =>
                    onSelectSource(isHighlighted ? null : src.id)
                  }
                  className={cn(
                    "cursor-pointer gap-2.5 py-3.5 transition-all",
                    isHighlighted
                      ? "border-primary ring-2 ring-primary/25 bg-primary/5"
                      : "hover:border-primary/40",
                  )}
                >
                  <CardHeader className="px-4 gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Badge
                          variant={isHighlighted ? "default" : "secondary"}
                          className="font-mono text-[11px]"
                        >
                          Doc {src.id}
                        </Badge>
                        {src.page !== null && (
                          <Badge variant="outline" className="text-[11px]">
                            Page {src.page}
                          </Badge>
                        )}
                      </div>
                      {scorePercent !== null && (
                        <span className="font-mono text-[11px] font-semibold text-[var(--ios-green)]">
                          {scorePercent}% match
                        </span>
                      )}
                    </div>
                    <CardTitle className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <FileText className="size-3 shrink-0" />
                      <span className="truncate">{src.source}</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4">
                    <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground/90">
                      {src.text}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
