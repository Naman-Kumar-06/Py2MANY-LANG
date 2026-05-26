"""
differential_pipeline.py — Single-entry-point for differential testing.

Usage:
    from backend.differential_pipeline import run_differential_test
    report = run_differential_test(python_source, target="cpp")

Pipeline:
    1. Pull Docker image if not present.
    2. Run the Python source in a python:3.11-slim container.
    3. Transpile the Python source via py2many.
    4. Run the transpiled code in the appropriate language container.
    5. Compare outputs.
    6. Return a structured JSON-serialisable report.
"""

import os
import sys
import subprocess
import tempfile
import shutil
import logging

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.docker_manager import ensure_images
from validation.executor import run_python, run_cpp, run_rust, run_go
from validation.comparator import compare_outputs
from validation.reporter import build_report

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Backend registry — add new languages here + a new executor function.
# ---------------------------------------------------------------------------
BACKEND_REGISTRY = {
    "cpp": {
        "py2many_flag": "--cpp=1",
        "extension": ".cpp",
        "docker_image": "gcc:13",
        "executor": run_cpp,
    },
    "rust": {
        "py2many_flag": "--rust=1",
        "extension": ".rs",
        "docker_image": "rust:1.78-slim",
        "executor": run_rust,
    },
    "go": {
        "py2many_flag": "--go=1",
        "extension": ".go",
        "docker_image": "golang:1.22-alpine",
        "executor": run_go,
    },
}


def _transpile(python_source: str, target: str) -> str:
    """Transpile Python source to target language via py2many. Returns generated code."""
    backend = BACKEND_REGISTRY[target]
    tmp_dir = tempfile.mkdtemp(prefix="diff_py2many_")
    try:
        input_path = os.path.join(tmp_dir, "input.py")
        with open(input_path, "w") as f:
            f.write(python_source)

        python_cmd = "python" if sys.platform == "win32" else "python3"
        cmd = [
            python_cmd, "-m", "py2many",
            backend["py2many_flag"],
            input_path,
            f"--outdir={tmp_dir}",
            "--no-strict",
        ]

        result = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
        if result.returncode != 0:
            raise RuntimeError(f"py2many failed:\n{result.stderr or result.stdout}")

        ext = backend["extension"]
        generated = next(
            (f for f in os.listdir(tmp_dir) if f.endswith(ext) and f != "input.py"),
            None,
        )
        if not generated:
            raise RuntimeError(f"py2many produced no {ext} output file.")

        with open(os.path.join(tmp_dir, generated)) as f:
            return f.read()
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def run_differential_test(source_code: str, target: str = "cpp") -> dict:
    """
    Run a full differential test for the given Python source against target language.

    Returns a JSON-serialisable report:
    {
        "status":            "MATCH" | "MISMATCH" | "ERROR",
        "python_output":     str,
        "target_output":     str,
        "compile_time_ms":   int | None,
        "execution_time_ms": int | None,
        "binary_size_kb":    float | None,
        "errors":            list[str],
    }
    """
    if target not in BACKEND_REGISTRY:
        return _error_report(
            f"Unsupported target '{target}'. Supported: {list(BACKEND_REGISTRY.keys())}"
        )

    backend = BACKEND_REGISTRY[target]

    try:
        ensure_images("python:3.11-slim", backend["docker_image"])
    except Exception as e:
        return _error_report(f"Docker image setup failed: {e}")

    logger.info("Running Python source in container...")
    python_result = run_python(source_code)

    logger.info("Transpiling Python → %s ...", target)
    try:
        target_source = _transpile(source_code, target)
    except Exception as e:
        return _error_report(f"Transpilation failed: {e}")

    logger.info("Running %s code in container...", target)
    target_result = backend["executor"](target_source)

    comparison = compare_outputs(
        python_result.get("stdout", ""),
        target_result.get("stdout", ""),
    )

    return build_report(
        comparison=comparison,
        python_result=python_result,
        target_result=target_result,
    )


def _error_report(message: str) -> dict:
    return {
        "status": "ERROR",
        "python_output": "",
        "target_output": "",
        "compile_time_ms": None,
        "execution_time_ms": None,
        "binary_size_kb": None,
        "errors": [message],
    }


if __name__ == "__main__":
    import json
    sample = "print(sum([1, 2, 3]))\n"
    for lang in ["cpp", "rust", "go"]:
        print(f"\n--- {lang.upper()} ---")
        print(json.dumps(run_differential_test(sample, target=lang), indent=2))
