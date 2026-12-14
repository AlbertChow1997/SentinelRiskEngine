"""Check real git histories: the ML checks must report on every PR and only do work when needed."""
from pathlib import Path
import subprocess
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "ml-changes.sh"


class MlChangesTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.git("init", "-q")
        self.git("config", "user.email", "fixture@example.invalid")
        self.git("config", "user.name", "CI fixture")
        self.write("ml-scorer/pyproject.toml", "base")
        self.write("contracts/openapi-ml-scorer-v1.yaml", "base")
        self.write("contracts/openapi-risk-engine-v1.yaml", "base")
        self.commit()
        self.base = self.git("rev-parse", "HEAD").strip()

    def git(self, *args):
        return subprocess.check_output(["git", *args], cwd=self.root, text=True, stderr=subprocess.DEVNULL)

    def write(self, path, content):
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content)

    def commit(self):
        self.git("add", ".")
        self.git("commit", "-qm", "Fixture change")

    def detect(self, base=None):
        return subprocess.check_output(["bash", str(SCRIPT), self.base if base is None else base, "HEAD"], cwd=self.root, text=True).strip()

    def test_unrelated_changes_report_no_ml_work(self):
        self.write("backend/pom.xml", "synthetic")
        self.write("contracts/openapi-risk-engine-v1.yaml", "changed")
        self.commit()
        self.assertEqual(self.detect(), "false")

    def test_ml_scorer_change_runs_verification(self):
        self.write("ml-scorer/pyproject.toml", "changed")
        self.commit()
        self.assertEqual(self.detect(), "true")

    def test_ml_contract_change_runs_verification(self):
        self.write("contracts/openapi-ml-scorer-v1.yaml", "changed")
        self.commit()
        self.assertEqual(self.detect(), "true")

    def test_workflow_and_script_changes_run_verification(self):
        self.write(".github/workflows/ci-ml.yml", "synthetic")
        self.commit()
        self.assertEqual(self.detect(), "true")

    def test_unknown_or_missing_base_runs_verification(self):
        self.assertEqual(self.detect(""), "true")
        self.assertEqual(self.detect("not-a-commit"), "true")


if __name__ == "__main__":
    unittest.main()
