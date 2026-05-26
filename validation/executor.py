"""
executor.py — Runs Python source or compiled/interpreted target code inside Docker containers.

Each execution is isolated: containers are ephemeral (--rm), network-less,
and resource-limited.
"""

import subprocess
import time
import os
import re
import tempfile
import shutil


TIMEOUT_SECONDS = 60   # Rust/Go first-time compile can be slow
MEMORY_LIMIT = "512m"  # Give Cargo enough headroom
CPU_LIMIT = "1.0"


# ---------------------------------------------------------------------------
# Low-level Docker helper
# ---------------------------------------------------------------------------

def _docker_run(extra_args: list, image: str, shell_cmd: str, timeout: int) -> dict:
    """
    Run `docker run --rm ... <image> /bin/sh -c <shell_cmd>`.
    Returns dict: stdout, stderr, exit_code, elapsed_ms, timed_out
    """
    docker_args = [
        "docker", "run", "--rm",
        "--network", "none",
        "--memory", MEMORY_LIMIT,
        "--cpus", CPU_LIMIT,
    ] + extra_args + [image, "/bin/sh", "-c", shell_cmd]

    start = time.monotonic()
    try:
        result = subprocess.run(docker_args, capture_output=True, text=True, timeout=timeout)
        elapsed_ms = int((time.monotonic() - start) * 1000)
        return {
            "stdout": result.stdout,
            "stderr": result.stderr,
            "exit_code": result.returncode,
            "elapsed_ms": elapsed_ms,
            "timed_out": False,
        }
    except subprocess.TimeoutExpired:
        elapsed_ms = int((time.monotonic() - start) * 1000)
        return {
            "stdout": "",
            "stderr": "Execution timed out",
            "exit_code": -1,
            "elapsed_ms": elapsed_ms,
            "timed_out": True,
        }


# ---------------------------------------------------------------------------
# Rust manifest parsing helpers
# ---------------------------------------------------------------------------

def _parse_rust_cargo_manifest(source: str) -> tuple[str, str]:
    """
    Split py2many-generated Rust source into:
      (cargo_toml_content, clean_rust_source)

    py2many emits a rust-script-style manifest comment at the top:
        //! ```cargo
        //! [package]
        //! edition = "2021"
        //! [dependencies]
        //! anyhow = "*"
        //! ```

    We strip that block, extract the TOML, add a `[package]` name/version
    if missing, and return the remaining Rust code.
    """
    manifest_lines = []
    source_lines = []
    in_manifest = False
    found_manifest = False

    for line in source.splitlines(keepends=True):
        stripped = line.strip()
        if not found_manifest and stripped in ('//! ```cargo', '//! ``` cargo'):
            in_manifest = True
            found_manifest = True
            continue
        if in_manifest:
            if stripped == '//! ```':
                in_manifest = False
                continue
            # Strip the //!  prefix (with leading spaces)
            manifest_lines.append(re.sub(r'^\s*//!\s?', '', line))
            continue
        source_lines.append(line)

    # Build Cargo.toml — ensure [package] block exists
    toml_body = "".join(manifest_lines)
    if "[package]" not in toml_body:
        toml_body = "[package]\nname = \"output\"\nversion = \"0.1.0\"\nedition = \"2021\"\n\n" + toml_body
    else:
        # Inject name/version after [package] if absent
        if "name" not in toml_body:
            toml_body = toml_body.replace("[package]", '[package]\nname = "output"\nversion = "0.1.0"', 1)

    clean_source = "".join(source_lines)
    return toml_body, clean_source


# ---------------------------------------------------------------------------
# Language-specific runners
# ---------------------------------------------------------------------------

def run_python(source_code: str, timeout: int = TIMEOUT_SECONDS) -> dict:
    """Execute a Python script inside a python:3.11-slim container."""
    tmp_dir = tempfile.mkdtemp(prefix="py_exec_")
    try:
        with open(os.path.join(tmp_dir, "script.py"), "w") as f:
            f.write(source_code)
        return _docker_run(
            extra_args=["-v", f"{tmp_dir}:/app:ro"],
            image="python:3.11-slim",
            shell_cmd="python3 /app/script.py",
            timeout=timeout,
        )
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def run_cpp(cpp_source: str, timeout: int = TIMEOUT_SECONDS) -> dict:
    """Compile with g++ and execute inside a gcc:13 container."""
    tmp_dir = tempfile.mkdtemp(prefix="cpp_exec_")
    try:
        with open(os.path.join(tmp_dir, "source.cpp"), "w") as f:
            f.write(cpp_source)
        return _docker_run(
            extra_args=["-v", f"{tmp_dir}:/src:ro"],
            image="gcc:13",
            shell_cmd=(
                "cp /src/source.cpp /tmp/source.cpp && "
                "g++ -O2 -o /tmp/program /tmp/source.cpp && "
                "/tmp/program"
            ),
            timeout=timeout,
        )
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def run_rust(rust_source: str, timeout: int = TIMEOUT_SECONDS) -> dict:
    """
    Build and execute Rust source inside a rust:1.78-slim container.

    py2many generates code that:
      - Has a //! ```cargo manifest block (rust-script style)
      - Depends on external crates (anyhow, etc.)
      - Has main() -> Result<()>

    We parse the manifest, build a proper Cargo project, and use
    `cargo run -q` so only the program's stdout is captured.

    Network access is enabled (no --network none) so Cargo can fetch crates.
    """
    tmp_dir = tempfile.mkdtemp(prefix="rust_exec_")
    try:
        cargo_toml, clean_source = _parse_rust_cargo_manifest(rust_source)

        # Write Cargo.toml
        with open(os.path.join(tmp_dir, "Cargo.toml"), "w") as f:
            f.write(cargo_toml)

        # Write src/main.rs
        src_dir = os.path.join(tmp_dir, "src")
        os.makedirs(src_dir, exist_ok=True)
        with open(os.path.join(src_dir, "main.rs"), "w") as f:
            f.write(clean_source)

        # Network is enabled so Cargo can download crates on first run.
        # The project is mounted read-only; we copy it inside the container
        # to a writable path before building.
        docker_args = [
            "docker", "run", "--rm",
            "--memory", MEMORY_LIMIT,
            "--cpus", CPU_LIMIT,
            "-v", f"{tmp_dir}:/src:ro",
            "rust:1.78-slim",
            "/bin/sh", "-c",
            (
                "cp -r /src /tmp/project && "
                "cd /tmp/project && "
                "cargo run -q 2>/tmp/cargo_stderr; "
                "EXIT=$?; "
                "if [ $EXIT -ne 0 ]; then cat /tmp/cargo_stderr >&2; fi; "
                "exit $EXIT"
            ),
        ]

        start = time.monotonic()
        try:
            proc = subprocess.run(docker_args, capture_output=True, text=True, timeout=timeout)
            elapsed_ms = int((time.monotonic() - start) * 1000)
            return {
                "stdout": proc.stdout,
                "stderr": proc.stderr,
                "exit_code": proc.returncode,
                "elapsed_ms": elapsed_ms,
                "timed_out": False,
            }
        except subprocess.TimeoutExpired:
            elapsed_ms = int((time.monotonic() - start) * 1000)
            return {
                "stdout": "",
                "stderr": "Execution timed out",
                "exit_code": -1,
                "elapsed_ms": elapsed_ms,
                "timed_out": True,
            }
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def run_go(go_source: str, timeout: int = TIMEOUT_SECONDS) -> dict:
    """Compile and run Go source inside a golang:1.22-alpine container."""
    tmp_dir = tempfile.mkdtemp(prefix="go_exec_")
    try:
        with open(os.path.join(tmp_dir, "source.go"), "w") as f:
            f.write(go_source)
        return _docker_run(
            extra_args=["-v", f"{tmp_dir}:/src:ro"],
            image="golang:1.22-alpine",
            shell_cmd=(
                "cp /src/source.go /tmp/source.go && "
                "cd /tmp && go run source.go"
            ),
            timeout=timeout,
        )
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)
