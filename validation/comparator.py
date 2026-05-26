"""
comparator.py — Compares output from two execution runs.

Performs strict stdout equivalence check with optional whitespace trimming.
"""


def compare_outputs(python_output: str, target_output: str, trim_whitespace: bool = True) -> dict:
    """
    Compare the stdout of two execution runs.

    Args:
        python_output: stdout captured from the Python runner container.
        target_output: stdout captured from the target language container.
        trim_whitespace: if True, strip leading/trailing whitespace before comparing.

    Returns:
        dict with keys:
            status        — "MATCH" | "MISMATCH"
            python_output — raw python stdout
            target_output — raw target stdout
    """
    lhs = python_output.strip() if trim_whitespace else python_output
    rhs = target_output.strip() if trim_whitespace else target_output

    status = "MATCH" if lhs == rhs else "MISMATCH"

    return {
        "status": status,
        "python_output": python_output,
        "target_output": target_output,
    }
