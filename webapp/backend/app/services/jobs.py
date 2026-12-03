"""Background job execution for allowlisted project commands.

The browser can never send arbitrary shell commands: callers pass an action
name, and this module maps it to a fixed command defined in ``build_steps``.
"""

from __future__ import annotations

import os
import subprocess
import threading
import uuid
from collections import OrderedDict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from app.core import config


class JobConflict(Exception):
    """Raised when an exclusive pipeline operation is already running."""


class UnknownAction(Exception):
    """Raised when an action is not in the allowlist."""


@dataclass
class JobStep:
    args: list[str]
    label: str


@dataclass
class Job:
    id: str
    action: str
    name: str
    status: str = "queued"
    created_at: str = ""
    started_at: Optional[str] = None
    finished_at: Optional[str] = None
    exit_code: Optional[int] = None
    error: Optional[str] = None
    logs: list[dict] = field(default_factory=list)
    _lock: threading.Lock = field(default_factory=threading.Lock, repr=False)

    def add_log(self, stream: str, message: str) -> None:
        entry = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "stream": stream,
            "message": message.rstrip("\n"),
        }
        with self._lock:
            self.logs.append(entry)

    def snapshot(self, since: int = 0) -> dict:
        with self._lock:
            logs = self.logs[since:]
            total = len(self.logs)
        return {
            "id": self.id,
            "action": self.action,
            "name": self.name,
            "status": self.status,
            "created_at": self.created_at,
            "started_at": self.started_at,
            "finished_at": self.finished_at,
            "exit_code": self.exit_code,
            "error": self.error,
            "log_count": total,
            "logs": logs,
        }


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _action_steps(action: str) -> tuple[str, list[JobStep]]:
    """Return (human name, ordered steps) for an allowlisted action."""
    py = str(config.VENV_PYTHON)
    dbt = str(config.DBT_EXE)
    action = action.lower()

    if action == "setup":
        return "Setup environment", [
            JobStep(
                [config.POWERSHELL, "-NoProfile", "-ExecutionPolicy", "Bypass",
                 "-File", "run.ps1", "setup"],
                "setup",
            )
        ]
    if action == "data":
        return "Generate raw data", [
            JobStep([py, "scripts/generate_raw_data.py"], "generate data")
        ]
    if action == "build":
        return "dbt build (models + tests)", [
            JobStep([dbt, "build", "--profiles-dir", config.DBT_PROFILES_DIR], "dbt build")
        ]
    if action == "test":
        return "dbt test", [
            JobStep([dbt, "test", "--profiles-dir", config.DBT_PROFILES_DIR], "dbt test")
        ]
    if action == "analytics":
        return "Run analytical queries", [
            JobStep([py, "scripts/run_analyses.py"], "run analyses")
        ]
    if action == "docs":
        return "Generate dbt docs", [
            JobStep([dbt, "docs", "generate", "--profiles-dir", config.DBT_PROFILES_DIR],
                    "dbt docs generate")
        ]
    if action == "full":
        return "Full pipeline", [
            JobStep([py, "scripts/generate_raw_data.py"], "generate data"),
            JobStep([dbt, "build", "--profiles-dir", config.DBT_PROFILES_DIR], "dbt build"),
            JobStep([py, "scripts/run_analyses.py"], "run analyses"),
            JobStep([dbt, "docs", "generate", "--profiles-dir", config.DBT_PROFILES_DIR],
                    "dbt docs generate"),
        ]
    raise UnknownAction(action)


class JobManager:
    """Thread-based job runner with a single exclusive pipeline slot."""

    def __init__(self, max_jobs: int = 30) -> None:
        self._jobs: "OrderedDict[str, Job]" = OrderedDict()
        self._lock = threading.Lock()
        self._active_id: Optional[str] = None
        self._max_jobs = max_jobs

    # -- status helpers -------------------------------------------------
    @property
    def active_job_id(self) -> Optional[str]:
        with self._lock:
            return self._active_id

    def is_busy(self) -> bool:
        with self._lock:
            return self._active_id is not None

    # -- job submission -------------------------------------------------
    def submit(self, action: str) -> Job:
        name, steps = _action_steps(action)
        with self._lock:
            if self._active_id is not None:
                raise JobConflict(
                    f"Another pipeline operation is running ({self._active_id}). "
                    "Wait for it to finish."
                )
            job = Job(
                id=uuid.uuid4().hex[:12],
                action=action.lower(),
                name=name,
                created_at=_now(),
            )
            self._jobs[job.id] = job
            self._active_id = job.id
            while len(self._jobs) > self._max_jobs:
                self._jobs.popitem(last=False)

        thread = threading.Thread(
            target=self._run,
            args=(job, steps),
            name=f"job-{job.id}",
            daemon=True,
        )
        thread.start()
        return job

    def _run(self, job: Job, steps: list[JobStep]) -> None:
        job.status = "running"
        job.started_at = _now()
        cwd = str(config.PROJECT_DIR)
        env = os.environ.copy()
        env["DBT_PROFILES_DIR"] = config.DBT_PROFILES_DIR
        env["PYTHONUNBUFFERED"] = "1"
        env["PYTHONIOENCODING"] = "utf-8"

        creationflags = 0
        if os.name == "nt":
            creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)

        overall_code = 0
        try:
            for step in steps:
                job.add_log("command", f"$ {' '.join(step.args)}")
                code = self._run_step(job, step, cwd, env, creationflags)
                overall_code = code
                if code != 0:
                    job.add_log("error", f"Step '{step.label}' failed with exit code {code}.")
                    break
            else:
                job.add_log("info", "All steps completed successfully.")
        except Exception as exc:  # pragma: no cover - defensive
            job.error = str(exc)
            job.add_log("error", f"Unexpected error: {exc}")
            overall_code = -1
        finally:
            job.exit_code = overall_code
            job.status = "success" if overall_code == 0 else "failed"
            job.finished_at = _now()
            with self._lock:
                if self._active_id == job.id:
                    self._active_id = None

    def _run_step(
        self,
        job: Job,
        step: JobStep,
        cwd: str,
        env: dict,
        creationflags: int,
    ) -> int:
        try:
            proc = subprocess.Popen(
                step.args,
                cwd=cwd,
                env=env,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
                bufsize=1,
                creationflags=creationflags,
            )
        except FileNotFoundError as exc:
            job.add_log("error", f"Command not found: {step.args[0]} ({exc})")
            return 127

        def pump(stream, label: str) -> None:
            assert stream is not None
            for line in iter(stream.readline, ""):
                job.add_log(label, line)
            stream.close()

        threads = [
            threading.Thread(target=pump, args=(proc.stdout, "stdout"), daemon=True),
            threading.Thread(target=pump, args=(proc.stderr, "stderr"), daemon=True),
        ]
        for t in threads:
            t.start()
        code = proc.wait()
        for t in threads:
            t.join(timeout=5)
        return code

    # -- retrieval ------------------------------------------------------
    def get(self, job_id: str) -> Optional[Job]:
        with self._lock:
            return self._jobs.get(job_id)

    def list(self, limit: int = 10) -> list[Job]:
        with self._lock:
            jobs = list(self._jobs.values())
        return list(reversed(jobs))[:limit]


job_manager = JobManager()
