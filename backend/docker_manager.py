"""
docker_manager.py — Manages Docker image availability.

Checks if required images exist locally and builds them from their Dockerfiles
when missing. For standard public images (python, gcc, rust, golang) we rely
on Docker's own pull mechanism — no custom build needed.
"""

import subprocess
import os
import logging

logger = logging.getLogger(__name__)

# Registry maps image name → Dockerfile directory relative to project root.
# None means it is a public Docker Hub image that will be pulled automatically.
IMAGE_REGISTRY = {
    "python:3.11-slim": None,
    "gcc:13": None,
    "rust:1.78-slim": None,
    "golang:1.22-alpine": None,
}

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _image_exists(image_name: str) -> bool:
    """Return True if the Docker image is already available locally."""
    result = subprocess.run(
        ["docker", "images", "-q", image_name],
        capture_output=True,
        text=True,
    )
    return bool(result.stdout.strip())


def _pull_image(image_name: str) -> None:
    """Pull a public image from Docker Hub."""
    logger.info("Pulling Docker image '%s' ...", image_name)
    result = subprocess.run(
        ["docker", "pull", image_name],
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        raise RuntimeError(f"Failed to pull image '{image_name}':\n{result.stderr}")
    logger.info("Image '%s' ready.", image_name)


def ensure_images(*image_names: str) -> None:
    """
    Ensure all requested images are locally available, pulling if necessary.

    Args:
        *image_names: Names of images to check (must be in IMAGE_REGISTRY).
    """
    for name in image_names:
        if name not in IMAGE_REGISTRY:
            raise ValueError(f"Unknown image '{name}'. Register it in IMAGE_REGISTRY first.")
        if not _image_exists(name):
            _pull_image(name)
        else:
            logger.debug("Image '%s' already present.", name)


def ensure_all_images() -> None:
    """Ensure every registered image is available."""
    ensure_images(*IMAGE_REGISTRY.keys())
