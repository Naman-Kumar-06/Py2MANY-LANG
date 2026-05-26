import { Terminal } from "lucide-react";

export function Header() {
  return (
    <header className="border-b border-border bg-background/50 backdrop-blur-md sticky top-0 z-50">
      <div className="max-w-[1800px] mx-auto px-4 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-primary to-secondary flex items-center justify-center shadow-lg shadow-primary/20">
            <Terminal className="text-primary-foreground w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display font-bold text-xl tracking-tight text-foreground">
              Py2Many
            </h1>
            <p className="text-xs text-muted-foreground font-medium">
              Python to C++ Transpiler
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <a 
            href="https://github.com/adsharma/py2many" 
            target="_blank" 
            rel="noopener noreferrer"
            className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
          >
            GitHub
          </a>
          <div className="h-4 w-px bg-border" />
          <span className="text-xs font-mono text-primary bg-primary/10 px-2 py-1 rounded-full border border-primary/20">
            v1.0.0
          </span>
        </div>
      </div>
    </header>
  );
}
