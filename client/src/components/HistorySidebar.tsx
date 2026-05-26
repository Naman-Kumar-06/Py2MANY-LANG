import { useHistory } from "@/hooks/use-transpile";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { Clock, Code2, AlertCircle, CheckCircle2, ChevronRight } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";

interface HistorySidebarProps {
  onSelect: (item: { pythonCode: string; generatedCode: string | null; targetLanguage: string }) => void;
  className?: string;
}

export function HistorySidebar({ onSelect, className }: HistorySidebarProps) {
  const { data: history, isLoading, error } = useHistory();

  if (isLoading) {
    return (
      <div className={cn("w-80 h-full border-l border-border bg-muted/10 p-4", className)}>
        <div className="flex items-center gap-2 mb-6 text-muted-foreground">
          <Clock className="w-4 h-4" />
          <span className="font-medium text-sm">Recent Activity</span>
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-muted/20 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) return null;

  return (
    <div className={cn("flex flex-col w-80 h-full border-l border-border bg-card/30 backdrop-blur-xl", className)}>
      <div className="p-4 border-b border-border/50">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Clock className="w-4 h-4" />
          <span className="font-medium text-sm uppercase tracking-wider">History</span>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-3">
          {history?.length === 0 && (
            <div className="text-center py-10 text-muted-foreground/50">
              <Code2 className="w-10 h-10 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No history yet</p>
            </div>
          )}

          {history?.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelect({ 
                pythonCode: item.pythonCode, 
                generatedCode: item.generatedCode, 
                targetLanguage: item.targetLanguage 
              })}
              className="w-full text-left group relative flex flex-col gap-2 p-3 rounded-xl border border-border/50 bg-background/50 hover:bg-accent/50 hover:border-primary/30 transition-all duration-200"
            >
              <div className="flex items-start justify-between w-full">
                <div className="flex items-center gap-2">
                  {item.status === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-500" />
                  )}
                  <span className="text-xs font-mono text-muted-foreground truncate max-w-[80px]">
                    #{item.id}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-bold uppercase">
                    {item.targetLanguage}
                  </span>
                </div>
                <span className="text-[10px] text-muted-foreground/60 whitespace-nowrap">
                  {item.createdAt && formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                </span>
              </div>
              
              <div className="relative mt-1">
                <p className="text-xs font-mono text-foreground/80 line-clamp-2 leading-relaxed bg-muted/30 p-2 rounded-md border border-border/30">
                  {item.pythonCode}
                </p>
              </div>

              <div className="absolute right-3 bottom-3 opacity-0 group-hover:opacity-100 transition-opacity">
                <ChevronRight className="w-4 h-4 text-primary" />
              </div>
            </button>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
