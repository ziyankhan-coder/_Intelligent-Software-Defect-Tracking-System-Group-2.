import time
from locust import HttpUser, between, task


class BugFlowLoadUser(HttpUser):
    wait_time = between(0.2, 0.8)
    max_p95_ms = 300

    @task(3)
    def list_issues(self):
        with self.client.get("/api/v1/issues/", name="/api/v1/issues/", catch_response=True) as res:
            if res.status_code in (200, 401, 403):
                res.success()
            else:
                res.failure(f"Unexpected status: {res.status_code}")

    @task(1)
    def check_webhook_health(self):
        start = time.perf_counter()
        with self.client.post(
            "/api/v1/webhooks/github/",
            json={"ref": "refs/heads/main", "commits": []},
            name="/api/v1/webhooks/github/",
            catch_response=True,
        ) as res:
            elapsed_ms = (time.perf_counter() - start) * 1000
            if res.status_code in (200, 202, 400, 401, 403, 404) and elapsed_ms < 2000:
                res.success()
            else:
                res.failure(f"Webhook failed or slow: {res.status_code} ({elapsed_ms:.1f}ms)")
