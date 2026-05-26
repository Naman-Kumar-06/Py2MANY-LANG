import React from 'react';
import Editor from 'react-simple-code-editor';
import * as Prism from 'prismjs';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-rust';
import 'prismjs/components/prism-go';
import { cn } from '@/lib/utils';
import { Copy, Check } from 'lucide-react';
import { useState } from 'react';

interface CodeEditorProps {
  value: string;
  onChange?: (value: string) => void;
  language: 'python' | 'cpp' | 'rust' | 'go';
  readOnly?: boolean;
  label: string;
  className?: string;
  loading?: boolean;
}

const getLanguageName = (lang: string) => {
  switch (lang) {
    case 'cpp': return 'cpp';
    case 'rust': return 'rust';
    case 'go': return 'go';
    default: return 'python';
  }
};

export function CodeEditor({ 
  value, 
  onChange, 
  language, 
  readOnly = false, 
  label,
  className,
  loading
}: CodeEditorProps) {
  const [copied, setCopied] = useState(false);

  const highlight = (code: string) => {
    const lang = getLanguageName(language);
    return Prism.highlight(
      code,
      Prism.languages[lang] || Prism.languages.clike,
      lang
    );
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={cn(
      "flex flex-col h-full rounded-2xl overflow-hidden border border-border bg-card shadow-xl transition-all duration-300",
      "focus-within:border-primary/50 focus-within:shadow-2xl focus-within:shadow-primary/5",
      className
    )}>
      {/* Editor Toolbar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
        <div className="flex items-center gap-2">
          <div className={cn(
            "w-2 h-2 rounded-full",
            language === 'python' ? "bg-yellow-400" : "bg-blue-400"
          )} />
          <span className="text-sm font-semibold text-muted-foreground uppercase tracking-wider font-mono">
            {label}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {value && (
            <button
              onClick={handleCopy}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              title="Copy code"
            >
              {copied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Editor Area */}
      <div className="relative flex-1 overflow-hidden min-h-[400px] code-editor-wrapper bg-[#0d1117]">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/50 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
              <p className="text-sm font-medium text-primary animate-pulse">Transpiling...</p>
            </div>
          </div>
        )}
        
        <div className="absolute inset-0 overflow-auto custom-scrollbar">
          <Editor
            value={value}
            onValueChange={onChange || (() => {})}
            highlight={highlight}
            padding={24}
            className="font-mono text-sm min-h-full"
            textareaClassName="focus:outline-none"
            style={{
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: 14,
              backgroundColor: 'transparent',
              minHeight: '100%',
            }}
            readOnly={readOnly}
          />
        </div>
        
        {/* Empty State for Output */}
        {!value && readOnly && !loading && (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground/30 pointer-events-none select-none">
            <div className="text-center">
              <p className="text-6xl font-black opacity-10">C++</p>
              <p className="text-sm font-medium mt-2">Output will appear here</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
