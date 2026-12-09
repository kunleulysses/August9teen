"""Contract tests for the Compose health runner. No Docker daemon is needed."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "compose-health-check.sh"
DOCKER = """#!/usr/bin/env python3
import json, os, sys
args = sys.argv[1:]
with open("docker-calls.jsonl", "a") as calls:
    calls.write(json.dumps(args) + "\\n")
scenario = os.environ["SCENARIO"]
if "up" in args and "--wait" in args and scenario == "unhealthy":
    sys.exit(23)
if "ps" in args:
    if scenario == "unhealthy":
        sys.exit(23)
    print('[{"Health":"healthy"}]')
if "down" in args and scenario == "cleanup-error":
    sys.exit(24)
"""


class ComposeHealthTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.compose = self.root / "fixture compose.yml"
        self.compose.write_text('services:\n  api:\n    ports: ["3000:3000"]\n')
        self.envfile = self.root / "fixture env"
        self.envfile.write_text("HEALTH_FIXTURE=1\n")
        for name, text in {
            "docker": DOCKER,
            "curl": '#!/bin/sh\necho "$@" >> probes\n[ "$SCENARIO" != probe-error ]\n',
            "sleep": "#!/bin/sh\nexit 0\n",
        }.items():
            executable = self.root / name
            executable.write_text(text)
            executable.chmod(0o700)

    def run_check(self, scenario):
        return subprocess.run(
            ["bash", str(SCRIPT), str(self.compose), str(self.envfile)],
            cwd=self.root, capture_output=True, text=True, timeout=15,
            env={**os.environ, "PATH": f"{self.root}:{os.environ['PATH']}",
                 "SCENARIO": scenario, "COMPOSE_PROJECT_NAME": "other-project"},
        )

    def calls(self):
        return [json.loads(line) for line in
                (self.root / "docker-calls.jsonl").read_text().splitlines()]

    def test_health_failure_stops_before_endpoint_probe(self):
        result = self.run_check("unhealthy")
        self.assertNotEqual(result.returncode, 0, result.stdout)
        self.assertFalse((self.root / "probes").exists())
        self.assertIn("down", self.calls()[-1])

    def test_success_probes_and_cleans_only_its_own_project(self):
        result = self.run_check("healthy")
        self.assertEqual(result.returncode, 0, result.stderr)
        up, down = self.calls()
        self.assertIn("--wait", up)
        self.assertEqual(up[up.index("--wait-timeout") + 1], "120")
        self.assertIn("down", down)
        project = up[up.index("--project-name") + 1]
        self.assertRegex(project, r"^ci-health-[a-z0-9-]+$")
        for call in [up, down]:
            self.assertEqual(call[call.index("--project-name") + 1], project)
            self.assertEqual(call[call.index("--env-file") + 1], str(self.envfile))
        self.assertIn("http://localhost:3000/health", (self.root / "probes").read_text())
        self.assertEqual(self.envfile.read_text(), "HEALTH_FIXTURE=1\n")

    def test_endpoint_failure_propagates_after_cleanup(self):
        result = self.run_check("probe-error")
        self.assertEqual(result.returncode, 3, result.stdout)
        self.assertIn("down", self.calls()[-1])

    def test_cleanup_failure_marks_check_incomplete(self):
        result = self.run_check("cleanup-error")
        self.assertNotEqual(result.returncode, 0, result.stdout)


if __name__ == "__main__":
    unittest.main()
