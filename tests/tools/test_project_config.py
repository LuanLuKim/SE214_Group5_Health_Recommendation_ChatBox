"""Configuration and migration regression tests; temporary data only."""
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))
import project_config
from project_config import ROOT, data_path, load_paths, read_env
from migrate_data import migration_moves


class ProjectConfigTests(unittest.TestCase):
    def test_environment_overrides_file(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / ".env"
            path.write_text("# synthetic\nAI_LLM_API_KEY=file-key\nTRANSLATE_LLM_API_KEY=other-key\n")
            with patch.dict(os.environ, {"AI_LLM_API_KEY": "process-key"}, clear=True):
                self.assertEqual(read_env(path), {
                    "AI_LLM_API_KEY": "process-key", "TRANSLATE_LLM_API_KEY": "other-key",
                })

    def test_m7_tools_share_gateway_credentials_with_separate_models(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            profile = root / "tools/translate/.env"
            profile.parent.mkdir(parents=True)
            profile.write_text(
                "LLM_BASE_URL=https://router.example.test/v1\n"
                "LLM_API_KEY=fixture-key\n"
                "LLM_MODEL=translation-model\n"
            )
            (root / ".env").write_text("REVIEW_LLM_MODEL=review-model\n")
            with patch.object(project_config, "ROOT", root), patch.dict(os.environ, {}, clear=True):
                translation = project_config.read_m7_llm_env("TRANSLATE")
                review = project_config.read_m7_llm_env("REVIEW")
            self.assertEqual(translation["TRANSLATE_LLM_MODEL"], "translation-model")
            self.assertEqual(review["REVIEW_LLM_MODEL"], "review-model")
            self.assertEqual(review["REVIEW_LLM_BASE_URL"], translation["TRANSLATE_LLM_BASE_URL"])
            self.assertEqual(review["REVIEW_LLM_API_KEY"], translation["TRANSLATE_LLM_API_KEY"])

    def test_m7_profile_does_not_mix_credentials_or_use_translation_model_for_review(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            profile = root / "tools/translate/.env"
            profile.parent.mkdir(parents=True)
            profile.write_text(
                "LLM_BASE_URL=https://router.example.test/v1\n"
                "LLM_API_KEY=fixture-key\n"
                "LLM_MODEL=translation-model\n"
            )
            with patch.object(project_config, "ROOT", root), patch.dict(
                os.environ, {"TRANSLATE_LLM_BASE_URL": "https://other.example.test/v1"}, clear=True
            ):
                translation = project_config.read_m7_llm_env("TRANSLATE")
                review = project_config.read_m7_llm_env("REVIEW")
            self.assertEqual(translation["TRANSLATE_LLM_BASE_URL"], "https://other.example.test/v1")
            self.assertNotIn("TRANSLATE_LLM_API_KEY", translation)
            self.assertNotIn("REVIEW_LLM_MODEL", review)
            self.assertNotIn("REVIEW_LLM_API_KEY", review)

    def test_paths_do_not_depend_on_working_directory(self):
        before = Path.cwd()
        with tempfile.TemporaryDirectory() as directory:
            try:
                os.chdir(directory)
                self.assertEqual(data_path("collection"), ROOT / ".data/crawl/collection")
            finally:
                os.chdir(before)

    def test_invalid_path_configuration_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "paths.yaml"
            path.write_text('{"collection": null}')
            with self.assertRaises(ValueError):
                load_paths(path)

    def test_migration_conflict_is_detected_before_changes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / ".data/collection").mkdir(parents=True)
            (root / ".data/crawl/collection").mkdir(parents=True)
            with self.assertRaises(ValueError):
                migration_moves(root)
            self.assertTrue((root / ".data/collection").exists())

    def test_migration_preserves_checkpoint_and_is_idempotent(self):
        import shutil
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / ".data/crawl").mkdir(parents=True)
            (root / ".data/crawl/state.json").write_text('{"requests": 42}')
            for source, target in migration_moves(root):
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.move(str(source), str(target))
            self.assertEqual((root / ".data/crawl/checkpoint/state.json").read_text(), '{"requests": 42}')
            self.assertEqual(migration_moves(root), [])


if __name__ == "__main__":
    unittest.main()
