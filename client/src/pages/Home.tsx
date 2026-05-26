import { useState } from 'react';
import { Header } from '@/components/Header';
import { CodeEditor } from '@/components/CodeEditor';
import { HistorySidebar } from '@/components/HistorySidebar';
import { useTranspile, useTranspileAll, useValidate } from '@/hooks/use-transpile';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  Sparkles, Sidebar as SidebarIcon, Languages, Globe,
  ShieldCheck, CheckCircle2, XCircle, AlertCircle, Loader2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "@/components/ui/resizable";
import { cn } from '@/lib/utils';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import type { TranspileAllResponse, ValidateResponse } from "@shared/routes";

const DEFAULT_PYTHON = `def fib(n: int) -> int:
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)

if __name__ == "__main__":
    print(fib(10))`;

type TargetLanguage = 'cpp' | 'rust' | 'go';
type Mode = 'single' | 'all';

const LANG_LABELS: Record<string, string> = { cpp: 'C++', rust: 'Rust', go: 'Go' };
const LANGUAGES = ['cpp', 'rust', 'go'] as const;

// ---------------------------------------------------------------------------
// Validation badge
// ---------------------------------------------------------------------------
function ValidationBadge({ status }: { status: ValidateResponse['status'] }) {
  if (status === 'MATCH') return (
    <Badge className="bg-green-500/15 text-green-400 border-green-500/30 gap-1 text-[11px]">
      <CheckCircle2 className="w-3 h-3" /> MATCH
    </Badge>
  );
  if (status === 'MISMATCH') return (
    <Badge className="bg-yellow-500/15 text-yellow-400 border-yellow-500/30 gap-1 text-[11px]">
      <XCircle className="w-3 h-3" /> MISMATCH
    </Badge>
  );
  return (
    <Badge className="bg-red-500/15 text-red-400 border-red-500/30 gap-1 text-[11px]">
      <AlertCircle className="w-3 h-3" /> ERROR
    </Badge>
  );
}

// ---------------------------------------------------------------------------
// Inline validation result strip
// ---------------------------------------------------------------------------
function ValidationStrip({
  result,
  loading,
  onDismiss,
}: {
  result: ValidateResponse | null;
  loading: boolean;
  onDismiss: () => void;
}) {
  if (!loading && !result) return null;
  return (
    <div className="border-t border-border/40 bg-card/40 px-4 py-3 flex-shrink-0">
      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground text-xs">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Running Docker validation… this may take up to 60s on first run
        </div>
      ) : result ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-xs font-semibold text-foreground">Differential Result</span>
            <ValidationBadge status={result.status} />
            <div className="flex items-center gap-3 ml-2 text-[11px] text-muted-foreground">
              {result.execution_time_ms != null && (
                <span>Exec <strong className="text-foreground">{result.execution_time_ms}ms</strong></span>
              )}
              {result.compile_time_ms != null && (
                <span>Compile <strong className="text-foreground">{result.compile_time_ms}ms</strong></span>
              )}
            </div>
            <button onClick={onDismiss} className="ml-auto text-muted-foreground hover:text-foreground text-xs leading-none">✕</button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <span className="text-muted-foreground uppercase tracking-wider font-medium block mb-1">Python</span>
              <pre className="bg-background/60 rounded-md px-2 py-1.5 text-foreground font-mono overflow-auto max-h-16 whitespace-pre-wrap">
                {result.python_output || '(no output)'}
              </pre>
            </div>
            <div>
              <span className="text-muted-foreground uppercase tracking-wider font-medium block mb-1">Target</span>
              <pre className="bg-background/60 rounded-md px-2 py-1.5 text-foreground font-mono overflow-auto max-h-16 whitespace-pre-wrap">
                {result.target_output || '(no output)'}
              </pre>
            </div>
          </div>
          {result.errors.length > 0 && (
            <p className="text-[11px] text-red-400">{result.errors.join(' · ')}</p>
          )}
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------
export default function Home() {
  const [pythonCode, setPythonCode] = useState(DEFAULT_PYTHON);
  const [generatedCode, setGeneratedCode] = useState('');
  const [targetLanguage, setTargetLanguage] = useState<TargetLanguage>('cpp');
  const [showHistory, setShowHistory] = useState(true);
  const [mode, setMode] = useState<Mode>('single');
  const [allResults, setAllResults] = useState<TranspileAllResponse | null>(null);
  const [activeTab, setActiveTab] = useState<string>('cpp');

  // Per-language validation state: { cpp: result|null, rust: result|null, go: result|null }
  const [validations, setValidations] = useState<Record<string, ValidateResponse | null>>({
    cpp: null, rust: null, go: null,
  });
  const [validatingLang, setValidatingLang] = useState<string | null>(null);
  const [shownValidation, setShownValidation] = useState<Record<string, boolean>>({
    cpp: false, rust: false, go: false,
  });

  const { toast } = useToast();
  const transpileMutation = useTranspile();
  const transpileAllMutation = useTranspileAll();
  const validateMutation = useValidate();

  const isPending = transpileMutation.isPending || transpileAllMutation.isPending;

  // -------------------------------------------------------------------------
  // Transpile
  // -------------------------------------------------------------------------
  const handleTranspile = () => {
    if (!pythonCode.trim()) {
      toast({ title: "Empty Input", description: "Please enter some Python code.", variant: "destructive" });
      return;
    }

    if (mode === 'single') {
      setGeneratedCode('');
      setValidations(v => ({ ...v, [targetLanguage]: null }));
      setShownValidation(v => ({ ...v, [targetLanguage]: false }));
      transpileMutation.mutate(
        { code: pythonCode, language: targetLanguage },
        {
          onSuccess: (data) => {
            setGeneratedCode(data.generatedCode);
            toast({ title: "Success!", description: `Transpiled to ${LANG_LABELS[targetLanguage]}.`, className: "bg-green-500/10 border-green-500/20 text-green-500" });
          },
          onError: (e) => toast({ title: "Transpilation Failed", description: e.message, variant: "destructive" }),
        }
      );
    } else {
      setAllResults(null);
      setValidations({ cpp: null, rust: null, go: null });
      setShownValidation({ cpp: false, rust: false, go: false });
      transpileAllMutation.mutate(
        { code: pythonCode },
        {
          onSuccess: (data) => {
            setAllResults(data);
            const ok = LANGUAGES.filter(l => data[l].generatedCode).length;
            toast({
              title: `Transpiled to ${ok}/3 languages`,
              description: ok === 3 ? "All succeeded!" : "Some languages had errors — check the tabs.",
              className: ok === 3 ? "bg-green-500/10 border-green-500/20 text-green-500" : undefined,
            });
          },
          onError: (e) => toast({ title: "Transpilation Failed", description: e.message, variant: "destructive" }),
        }
      );
    }
  };

  // -------------------------------------------------------------------------
  // Validate a specific language
  // -------------------------------------------------------------------------
  const handleValidate = (lang: TargetLanguage) => {
    if (!pythonCode.trim()) {
      toast({ title: "Empty Input", description: "Please enter some Python code.", variant: "destructive" });
      return;
    }
    setValidatingLang(lang);
    setValidations(v => ({ ...v, [lang]: null }));
    setShownValidation(v => ({ ...v, [lang]: true }));

    validateMutation.mutate(
      { code: pythonCode, target: lang },
      {
        onSuccess: (data) => {
          setValidatingLang(null);
          setValidations(v => ({ ...v, [lang]: data }));
        },
        onError: (e) => {
          setValidatingLang(null);
          setShownValidation(v => ({ ...v, [lang]: false }));
          toast({ title: "Validation Failed", description: e.message, variant: "destructive" });
        },
      }
    );
  };

  const dismissValidation = (lang: string) => {
    setShownValidation(v => ({ ...v, [lang]: false }));
  };

  // -------------------------------------------------------------------------
  // History select
  // -------------------------------------------------------------------------
  const handleHistorySelect = (item: { pythonCode: string; generatedCode: string | null; targetLanguage: string }) => {
    setPythonCode(item.pythonCode);
    setGeneratedCode(item.generatedCode || '');
    setTargetLanguage(item.targetLanguage as TargetLanguage);
    setMode('single');
    setAllResults(null);
    setValidations({ cpp: null, rust: null, go: null });
    setShownValidation({ cpp: false, rust: false, go: false });
  };

  // -------------------------------------------------------------------------
  // Derived helpers
  // -------------------------------------------------------------------------
  const isValidatingLang = (lang: string) => validatingLang === lang;

  const validateButtonLabel = (lang: TargetLanguage) =>
    isValidatingLang(lang) ? "Validating…" : `Validate ${LANG_LABELS[lang]}`;

  return (
    <div className="min-h-screen bg-background flex flex-col font-sans selection:bg-primary/20">
      <Header />

      <main className="flex-1 flex overflow-hidden relative">
        <div className="flex-1 flex flex-col min-w-0">

          {/* ── Action Bar ── */}
          <div className="px-6 py-4 flex items-center justify-between gap-4 flex-wrap">
            {/* Left */}
            <div className="flex items-center gap-3">
              <Button
                variant="ghost" size="icon"
                onClick={() => setShowHistory(!showHistory)}
                data-testid="button-toggle-history"
                className={cn("text-muted-foreground hover:text-foreground transition-colors", showHistory && "bg-accent text-accent-foreground")}
                title="Toggle History"
              >
                <SidebarIcon className="w-5 h-5" />
              </Button>

              {/* Mode toggle */}
              <div className="flex rounded-lg border border-border/50 overflow-hidden text-sm">
                <button
                  data-testid="button-mode-single"
                  onClick={() => setMode('single')}
                  className={cn(
                    "px-3 py-1.5 flex items-center gap-1.5 transition-colors",
                    mode === 'single' ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-accent/30"
                  )}
                >
                  <Languages className="w-3.5 h-3.5" /> Single
                </button>
                <button
                  data-testid="button-mode-all"
                  onClick={() => setMode('all')}
                  className={cn(
                    "px-3 py-1.5 flex items-center gap-1.5 border-l border-border/50 transition-colors",
                    mode === 'all' ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-accent/30"
                  )}
                >
                  <Globe className="w-3.5 h-3.5" /> All Languages
                </button>
              </div>

              {/* Language selector — single mode only */}
              <AnimatePresence>
                {mode === 'single' && (
                  <motion.div
                    initial={{ opacity: 0, width: 0 }}
                    animate={{ opacity: 1, width: 'auto' }}
                    exit={{ opacity: 0, width: 0 }}
                    className="overflow-hidden"
                  >
                    <Select value={targetLanguage} onValueChange={(v) => setTargetLanguage(v as TargetLanguage)}>
                      <SelectTrigger data-testid="select-target-language" className="w-[120px] bg-background/50 border-border/50">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cpp">C++</SelectItem>
                        <SelectItem value="rust">Rust</SelectItem>
                        <SelectItem value="go">Go</SelectItem>
                      </SelectContent>
                    </Select>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Right: validate (single mode) + transpile */}
            <div className="flex items-center gap-3">
              {mode === 'single' && (
                <Button
                  variant="outline"
                  onClick={() => handleValidate(targetLanguage)}
                  disabled={isValidatingLang(targetLanguage)}
                  data-testid={`button-validate-${targetLanguage}`}
                  className="gap-2 border-border/50 text-muted-foreground hover:text-foreground hover:border-primary/50 transition-all"
                  title={`Docker differential validation for ${LANG_LABELS[targetLanguage]}`}
                >
                  {isValidatingLang(targetLanguage)
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : <ShieldCheck className="w-4 h-4" />}
                  {validateButtonLabel(targetLanguage)}
                </Button>
              )}

              <Button
                onClick={handleTranspile}
                disabled={isPending}
                size="lg"
                data-testid="button-transpile"
                className="
                  group relative px-8 rounded-full font-bold tracking-wide
                  bg-gradient-to-r from-primary to-cyan-400
                  hover:from-primary/90 hover:to-cyan-400/90
                  text-primary-foreground shadow-[0_0_20px_-5px_var(--primary)]
                  hover:shadow-[0_0_30px_-5px_var(--primary)]
                  hover:-translate-y-0.5 active:translate-y-0
                  disabled:opacity-50 disabled:pointer-events-none disabled:shadow-none
                  transition-all duration-300 ease-out
                "
              >
                {isPending ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Transpiling…</>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 mr-2 fill-current" />
                    {mode === 'all' ? 'Transpile to All' : `Transpile to ${LANG_LABELS[targetLanguage]}`}
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* ── Editors ── */}
          <div className="flex-1 px-4 md:px-6 pb-6 min-h-0">
            <ResizablePanelGroup direction="horizontal" className="rounded-2xl border border-border/50 overflow-hidden shadow-2xl bg-card/20">

              {/* Python Input */}
              <ResizablePanel defaultSize={50} minSize={30}>
                <CodeEditor
                  label="Python Input"
                  language="python"
                  value={pythonCode}
                  onChange={setPythonCode}
                  className="border-0 rounded-none h-full shadow-none bg-transparent"
                />
              </ResizablePanel>

              <ResizableHandle withHandle className="bg-border w-1.5 hover:w-2 transition-all hover:bg-primary/50" />

              {/* Output panel */}
              <ResizablePanel defaultSize={50} minSize={30}>
                {mode === 'single' ? (
                  /* ── Single language output + validation strip ── */
                  <div className="h-full flex flex-col">
                    <div className="flex-1 min-h-0">
                      <CodeEditor
                        label={`${LANG_LABELS[targetLanguage]} Output`}
                        language={targetLanguage}
                        value={generatedCode}
                        readOnly
                        loading={transpileMutation.isPending}
                        className="border-0 rounded-none h-full shadow-none bg-black/20"
                      />
                    </div>
                    <AnimatePresence>
                      {shownValidation[targetLanguage] && (
                        <motion.div
                          key={targetLanguage}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden flex-shrink-0"
                        >
                          <ValidationStrip
                            result={validations[targetLanguage]}
                            loading={isValidatingLang(targetLanguage)}
                            onDismiss={() => dismissValidation(targetLanguage)}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ) : (
                  /* ── All Languages: tabbed output with per-tab validate ── */
                  <div className="h-full flex flex-col">
                    <Tabs value={activeTab} onValueChange={setActiveTab} className="h-full flex flex-col">
                      {/* Tab bar with inline validate button */}
                      <div className="border-b border-border/50 px-3 pt-2 bg-black/10 flex-shrink-0 flex items-center gap-2">
                        <TabsList className="bg-transparent gap-1 h-8 flex-1">
                          {LANGUAGES.map(lang => {
                            const r = allResults?.[lang];
                            const ok = r?.generatedCode;
                            const err = r && !r.generatedCode && r.error;
                            const vr = validations[lang];
                            return (
                              <TabsTrigger
                                key={lang}
                                value={lang}
                                data-testid={`tab-output-${lang}`}
                                className="text-xs px-3 h-7 rounded-md data-[state=active]:bg-primary/20 data-[state=active]:text-primary gap-1.5"
                              >
                                {LANG_LABELS[lang]}
                                {transpileAllMutation.isPending && (
                                  <Loader2 className="w-2.5 h-2.5 animate-spin opacity-50" />
                                )}
                                {!transpileAllMutation.isPending && ok && !vr && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-green-400" />
                                )}
                                {!transpileAllMutation.isPending && err && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                                )}
                                {vr?.status === 'MATCH' && (
                                  <CheckCircle2 className="w-3 h-3 text-green-400" />
                                )}
                                {vr?.status === 'MISMATCH' && (
                                  <XCircle className="w-3 h-3 text-yellow-400" />
                                )}
                                {vr?.status === 'ERROR' && (
                                  <AlertCircle className="w-3 h-3 text-red-400" />
                                )}
                              </TabsTrigger>
                            );
                          })}
                        </TabsList>

                        {/* Per-tab validate button */}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleValidate(activeTab as TargetLanguage)}
                          disabled={isValidatingLang(activeTab)}
                          data-testid={`button-validate-${activeTab}`}
                          className="h-7 text-xs gap-1.5 text-muted-foreground hover:text-foreground px-2 flex-shrink-0"
                          title={`Validate ${LANG_LABELS[activeTab]} output with Docker`}
                        >
                          {isValidatingLang(activeTab)
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : <ShieldCheck className="w-3 h-3" />}
                          {isValidatingLang(activeTab) ? 'Validating…' : `Validate ${LANG_LABELS[activeTab]}`}
                        </Button>
                      </div>

                      {/* Tab content */}
                      {LANGUAGES.map(lang => (
                        <TabsContent key={lang} value={lang} className="flex-1 mt-0 min-h-0 data-[state=inactive]:hidden flex flex-col">
                          <div className="flex-1 min-h-0">
                            {allResults?.[lang]?.error && !allResults[lang].generatedCode ? (
                              <div className="h-full flex flex-col items-start justify-start p-6 gap-3">
                                <div className="flex items-center gap-2 text-red-400 text-sm font-semibold">
                                  <XCircle className="w-4 h-4" />
                                  Transpilation error for {LANG_LABELS[lang]}
                                </div>
                                <pre className="text-xs text-red-300/80 bg-red-500/5 border border-red-500/20 rounded-lg p-4 w-full overflow-auto whitespace-pre-wrap">
                                  {allResults[lang].error}
                                </pre>
                              </div>
                            ) : (
                              <CodeEditor
                                label={`${LANG_LABELS[lang]} Output`}
                                language={lang as TargetLanguage}
                                value={allResults?.[lang]?.generatedCode ?? ''}
                                readOnly
                                loading={transpileAllMutation.isPending}
                                className="border-0 rounded-none h-full shadow-none bg-black/20"
                              />
                            )}
                          </div>

                          {/* Per-tab validation strip */}
                          <AnimatePresence>
                            {shownValidation[lang] && (
                              <motion.div
                                key={`val-${lang}`}
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                className="overflow-hidden flex-shrink-0"
                              >
                                <ValidationStrip
                                  result={validations[lang]}
                                  loading={isValidatingLang(lang)}
                                  onDismiss={() => dismissValidation(lang)}
                                />
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </TabsContent>
                      ))}
                    </Tabs>
                  </div>
                )}
              </ResizablePanel>
            </ResizablePanelGroup>
          </div>
        </div>

        {/* History Sidebar */}
        <AnimatePresence mode='wait'>
          {showHistory && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 320, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: "easeInOut" }}
              className="h-full border-l border-border overflow-hidden bg-background"
            >
              <div className="w-[320px] h-full">
                <HistorySidebar onSelect={handleHistorySelect} className="w-full border-l-0" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
