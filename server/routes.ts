import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { exec } from "child_process";
import fs from "fs/promises";
import path from "path";
import os from "os";
import { execFile } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

const pythonCmd = os.platform() === 'win32' ? 'python' : 'python3';
const pathSep = os.platform() === 'win32' ? ';' : ':';
const extraPath = `${process.env.PATH}${pathSep}${path.join(process.cwd(), '.pythonlibs/bin')}`;

// ---------------------------------------------------------------------------
// Helper: transpile Python code to a single target language
// ---------------------------------------------------------------------------
async function transpileToLanguage(
  code: string,
  language: 'cpp' | 'rust' | 'go'
): Promise<{ generatedCode: string; stdout: string }> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'py2many-'));
  const inputPath = path.join(tempDir, 'input.py');
  await fs.writeFile(inputPath, code);

  const command = `${pythonCmd} -m py2many --${language}=1 "${inputPath}" --outdir="${tempDir}" --no-strict`;

  try {
    const { stdout, stderr } = await execAsync(command, {
      env: { ...process.env, PATH: extraPath },
    });

    const extension = language === 'cpp' ? '.cpp' : language === 'rust' ? '.rs' : '.go';
    const files = await fs.readdir(tempDir);
    const outputFile = files.find(f => f.endsWith(extension) && f !== 'input.py');

    if (!outputFile) {
      throw new Error(`No ${extension} output file generated`);
    }

    const generatedCode = await fs.readFile(path.join(tempDir, outputFile), 'utf-8');
    return { generatedCode, stdout };
  } finally {
    try { await fs.rm(tempDir, { recursive: true, force: true }); } catch (_) {}
  }
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // -------------------------------------------------------------------------
  // POST /api/transpile — single language
  // -------------------------------------------------------------------------
  app.post(api.transpile.path, async (req, res) => {
    try {
      const { code, language } = api.transpile.input.parse(req.body);

      const { generatedCode, stdout } = await transpileToLanguage(code, language);

      storage.createHistory({
        pythonCode: code,
        targetLanguage: language,
        generatedCode,
        status: 'success',
      }).catch(err => console.error("Failed to save history:", err));

      res.json({ generatedCode, output: stdout });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ message: err.errors[0].message });
      } else {
        console.error("Transpilation error:", err);
        res.status(500).json({ message: err.message || "Transpilation failed" });
      }
    }
  });

  // -------------------------------------------------------------------------
  // POST /api/transpile-all — all three languages in parallel
  // -------------------------------------------------------------------------
  app.post(api.transpileAll.path, async (req, res) => {
    try {
      const { code } = api.transpileAll.input.parse(req.body);

      const languages = ['cpp', 'rust', 'go'] as const;

      const results = await Promise.allSettled(
        languages.map(lang => transpileToLanguage(code, lang))
      );

      const response: Record<string, { generatedCode: string | null; error: string | null }> = {};

      languages.forEach((lang, i) => {
        const result = results[i];
        if (result.status === 'fulfilled') {
          response[lang] = { generatedCode: result.value.generatedCode, error: null };
        } else {
          response[lang] = { generatedCode: null, error: result.reason?.message || 'Unknown error' };
        }
      });

      // Save a history entry for each successful transpilation
      languages.forEach(lang => {
        const r = response[lang];
        if (r.generatedCode) {
          storage.createHistory({
            pythonCode: code,
            targetLanguage: lang,
            generatedCode: r.generatedCode,
            status: 'success',
          }).catch(err => console.error("Failed to save history:", err));
        }
      });

      res.json(response);
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ message: err.errors[0].message });
      } else {
        console.error("Transpile-all error:", err);
        res.status(500).json({ message: err.message || "Internal server error" });
      }
    }
  });

  // -------------------------------------------------------------------------
  // POST /api/validate — Docker differential execution
  // -------------------------------------------------------------------------
  app.post(api.validate.path, async (req, res) => {
    let tmpDir: string | null = null;
    try {
      const { code, target } = api.validate.input.parse(req.body);

      // Write the runner script and payload to temp files so there are no
      // shell-escaping or stdin-pipe issues on Windows.
      tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'py2many-validate-'));
      const scriptFile = path.join(tmpDir, 'runner.py');
      const payloadFile = path.join(tmpDir, 'payload.json');
      const projectRoot = process.cwd().replace(/\\/g, '/');

      await fs.writeFile(payloadFile, JSON.stringify({ code, target }), 'utf-8');
      await fs.writeFile(scriptFile, `
import sys, json
sys.path.insert(0, r'${process.cwd()}')
from backend.differential_pipeline import run_differential_test
with open(r'${payloadFile}', encoding='utf-8') as f:
    data = json.load(f)
result = run_differential_test(data['code'], data.get('target', 'cpp'))
print(json.dumps(result))
`, 'utf-8');

      execFile(pythonCmd, [scriptFile], {
        env: { ...process.env, PATH: extraPath },
        timeout: 120000, // 2 min — Rust cargo pulls can be slow
      }, async (error, stdout, stderr) => {
        // Clean up temp files
        try { if (tmpDir) await fs.rm(tmpDir, { recursive: true, force: true }); } catch (_) {}

        if (error) {
          const detail = stderr?.trim() || error.message;
          console.error("Validation subprocess error:", detail);
          return res.status(500).json({ message: "Validation failed: " + detail });
        }
        try {
          const report = JSON.parse(stdout.trim());
          res.json(report);
        } catch (_) {
          res.status(500).json({ message: "Failed to parse validation output: " + stdout.trim() });
        }
      });

    } catch (err: any) {
      if (tmpDir) fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      if (err instanceof z.ZodError) {
        res.status(400).json({ message: err.errors[0].message });
      } else {
        console.error("Validate route error:", err);
        res.status(500).json({ message: err.message || "Internal server error" });
      }
    }
  });

  // -------------------------------------------------------------------------
  // GET /api/history
  // -------------------------------------------------------------------------
  app.get(api.history.list.path, async (req, res) => {
    try {
      const items = await storage.getHistory();
      res.json(items);
    } catch (e) {
      res.status(500).json({ message: "Failed to fetch history" });
    }
  });

  return httpServer;
}
