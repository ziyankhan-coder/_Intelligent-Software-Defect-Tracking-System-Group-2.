import json
import math
import statistics
import time

from django.core.management.base import BaseCommand, CommandError

from apps.ai_triage.services import (
    DUPLICATE_THRESHOLD,
    find_duplicate_bugs,
    rebuild_project_tfidf_index,
)
from apps.collab.models import Project
from apps.issues.models import Issue


class Command(BaseCommand):
    help = "Benchmark project-scoped AI duplicate search and TF-IDF index build."

    def add_arguments(self, parser):
        parser.add_argument("--project", type=int, required=True)
        parser.add_argument("--iterations", type=int, default=10)
        parser.add_argument(
            "--title",
            default="Database crash during account update",
        )
        parser.add_argument(
            "--description",
            default="PostgreSQL stops responding when an account record is updated.",
        )
        parser.add_argument("--threshold", type=float, default=DUPLICATE_THRESHOLD)

    def handle(self, *args, **options):
        project_id = options["project"]
        iterations = options["iterations"]
        threshold = options["threshold"]
        if iterations < 1:
            raise CommandError("--iterations must be at least 1.")
        if not 0 <= threshold <= 1:
            raise CommandError("--threshold must be between 0 and 1.")
        if not Project.objects.filter(id=project_id).exists():
            raise CommandError(f"Project {project_id} does not exist.")

        candidate_count = (
            Issue.objects.filter(project_id=project_id, is_duplicate=False)
            .exclude(status="CLOSED")
            .count()
        )

        build_start = time.perf_counter()
        build_result = rebuild_project_tfidf_index(project_id)
        build_ms = (time.perf_counter() - build_start) * 1000

        cached_times = []
        matches = []
        for _ in range(iterations):
            search_start = time.perf_counter()
            matches = find_duplicate_bugs(
                title=options["title"],
                description=options["description"],
                project_id=project_id,
                threshold=threshold,
            )
            cached_times.append((time.perf_counter() - search_start) * 1000)

        ordered_times = sorted(cached_times)
        p95_index = math.ceil(0.95 * len(ordered_times)) - 1
        result = {
            "project_id": project_id,
            "candidate_issues": candidate_count,
            "indexed_issues": build_result["indexed_issues"],
            "iterations": iterations,
            "index_build_ms": round(build_ms, 2),
            "cached_search_average_ms": round(statistics.mean(cached_times), 2),
            "cached_search_p95_ms": round(ordered_times[p95_index], 2),
            "within_300ms_p95": ordered_times[p95_index] <= 300,
            "matches": matches,
        }
        self.stdout.write(json.dumps(result, indent=2))
