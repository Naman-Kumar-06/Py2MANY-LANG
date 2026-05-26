"""
reporter.py — Assembles the final structured validation report.

Merges execution results with comparison outcome into a clean JSON-serialisable dict.
"""

from typing import Optional


def build_report(
    comparison: dict,
    python_result: dict,
    target_result: dict,
    compile_time_ms: Optional[int] = None,
    binary_size_kb: Optional[float] = None,
) -> dict:
    """
    Build the final validation report.

    Args:
        comparison:      Output of comparator.compare_outputs().
        python_result:   Execution result from executor.run_python().
        target_result:   Execution result from executor.run_cpp() (or other target).
        compile_time_ms: Optional compile duration in ms.
        binary_size_kb:  Optional binary size in KB.

    Returns:
        Structured report dict matching the required schema:
        {
            "status":           "MATCH" | "MISMATCH" | "ERROR",
            "python_output":    str,
            "target_output":    str,
            "compile_time_ms":  int | None,
            "execution_time_ms":int,
            "binary_size_kb":   float | None,
            "errors":           list[str],   # non-empty only on failures
        }
    """
    errors = []

    if python_result.get("timed_out"):
        errors.append("Python execution timed out")
    elif python_result.get("exit_code", 0) != 0:
        errors.append(f"Python error: {python_result.get('stderr', '').strip()}")

    if target_result.get("timed_out"):
        errors.append("Target execution timed out")
    elif target_result.get("exit_code", 0) != 0:
        errors.append(f"Target error: {target_result.get('stderr', '').strip()}")

    status = comparison.get("status", "ERROR") if not errors else "ERROR"

    return {
        "status": status,
        "python_output": comparison.get("python_output", python_result.get("stdout", "")),
        "target_output": comparison.get("target_output", target_result.get("stdout", "")),
        "compile_time_ms": compile_time_ms,
        "execution_time_ms": target_result.get("elapsed_ms"),
        "binary_size_kb": binary_size_kb,
        "errors": errors,
    }
