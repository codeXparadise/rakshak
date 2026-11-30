#!/usr/bin/env python3
"""Unit and integration tests for RAKSHAK Responder model installation."""

from __future__ import annotations

import functools
import http.server
import json
import sys
import tempfile
import threading
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import download_models  # noqa: E402


class _MockHFHandler(http.server.BaseHTTPRequestHandler):
    """Minimal Hugging Face Hub HTTP server for offline installer testing."""

    request_log: list[str] = []

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        return

    def do_GET(self) -> None:  # noqa: N802
        self.__class__.request_log.append(self.path)

        for spec in download_models.MODEL_REGISTRY:
            api_prefix = f"/api/models/{spec.repo_id}"
            if self.path == api_prefix:
                payload = {
                    "id": spec.repo_id,
                    "siblings": [{"rfilename": f} for f in spec.required_files],
                }
                body = json.dumps(payload).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            resolve_prefix = f"/{spec.repo_id}/resolve/main/"
            if self.path.startswith(resolve_prefix):
                rel = self.path[len(resolve_prefix) :]
                if rel in spec.required_files:
                    body = f"mock-weights:{spec.name}:{rel}".encode("utf-8")
                    self.send_response(200)
                    self.send_header("Content-Type", "application/octet-stream")
                    self.send_header("Content-Length", str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                    return

        self.send_response(404)
        self.end_headers()


class ModelInstallerTests(unittest.TestCase):
    def test_live_workspace_models_are_detected_as_ready(self) -> None:
        report = download_models.inspect_models()
        self.assertEqual(len(report), 2)
        weights_present = (download_models.DEFAULT_MODEL_DIR / "laya-multilingual" / "config.json").is_file()
        for item in report:
            if weights_present:
                self.assertTrue(item["ready"], f"Expected {item['name']} to be ready: {item}")
                self.assertEqual(item["missing_files"], [])
            else:
                self.assertIn("missing_files", item)

    def test_safe_target_path_blocks_traversal(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            safe = download_models._safe_target_path(root, "tokenizer/tokenizer.json")
            self.assertEqual(safe, root.resolve() / "tokenizer" / "tokenizer.json")

            with self.assertRaises(ValueError):
                download_models._safe_target_path(root, "../outside.txt")
            with self.assertRaises(ValueError):
                download_models._safe_target_path(root, "a/../../outside.txt")

    def test_missing_models_download_and_skip_on_second_run(self) -> None:
        _MockHFHandler.request_log = []
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _MockHFHandler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        hub_base = f"http://127.0.0.1:{server.server_address[1]}"

        try:
            with tempfile.TemporaryDirectory() as tmp:
                model_dir = Path(tmp)

                # Before install, both models should report missing.
                before = download_models.inspect_models(model_dir=model_dir)
                self.assertFalse(any(item["ready"] for item in before))

                # First run downloads both models into their respective subfolders.
                outcomes = download_models.ensure_models(
                    model_dir=model_dir,
                    hub_base=hub_base,
                    prefer_hf_hub=False,
                )
                self.assertEqual(
                    outcomes,
                    {"laya-multilingual": "downloaded", "cactus-mirage": "downloaded"},
                )

                for spec in download_models.MODEL_REGISTRY:
                    self.assertTrue(download_models.is_model_present(spec, model_dir))
                    for rel_path in spec.required_files:
                        saved = model_dir / spec.subdir / Path(*rel_path.split("/"))
                        self.assertTrue(saved.is_file())
                        self.assertEqual(
                            saved.read_text(encoding="utf-8"),
                            f"mock-weights:{spec.name}:{rel_path}",
                        )

                # Second run must skip without making any HTTP requests.
                requests_after_first = len(_MockHFHandler.request_log)
                second = download_models.ensure_models(
                    model_dir=model_dir,
                    hub_base=hub_base,
                    prefer_hf_hub=False,
                )
                self.assertEqual(
                    second,
                    {"laya-multilingual": "skipped", "cactus-mirage": "skipped"},
                )
                self.assertEqual(len(_MockHFHandler.request_log), requests_after_first)

                # Corrupting (0-byte) or deleting one file repairs only that model.
                mirage_weights = model_dir / "cactus-mirage" / "mirage.cact"
                mirage_weights.write_bytes(b"")
                self.assertFalse(
                    download_models.is_model_present(download_models.MODEL_REGISTRY[1], model_dir)
                )
                repaired = download_models.ensure_models(
                    model_dir=model_dir,
                    hub_base=hub_base,
                    prefer_hf_hub=False,
                )
                self.assertEqual(
                    repaired,
                    {"laya-multilingual": "skipped", "cactus-mirage": "downloaded"},
                )
                self.assertGreater(mirage_weights.stat().st_size, 0)
        finally:
            server.shutdown()
            server.server_close()

    def test_cli_check_exit_codes_and_json(self) -> None:
        with tempfile.TemporaryDirectory() as empty_dir:
            code_missing = download_models.main(["--check", "--json", "--model-dir", empty_dir])
            self.assertEqual(code_missing, 1)

        code_ready = download_models.main(["--check", "--json"])
        self.assertEqual(code_ready, 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
