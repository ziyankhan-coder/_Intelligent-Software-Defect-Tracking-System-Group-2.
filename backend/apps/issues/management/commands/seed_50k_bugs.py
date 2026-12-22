import random
from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from apps.issues.models import Issue
from apps.collab.models import Project
User = get_user_model()

class Command(BaseCommand):
    help = "Insert 50,000+ simulated issues for load testing"

    def handle(self, *args, **options):
        projects = list(Project.objects.all())
        users = list(User.objects.all())

        if not projects or not users:
            self.stdout.write(self.style.ERROR("Pehle kam se kam 1 Project aur 1 User seed karo."))
            return

        total = 50000
        batch_size = 5000
        statuses = ["OPEN", "TRIAGED", "IN_PROGRESS", "QA_TESTING", "CLOSED"]
        severities = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]

        batch = []
        for i in range(1, total + 1):
            batch.append(
                Issue(
                    title=f"Load Test Bug #{i}",
                    description=f"Simulated defect {i} for Milestone 4 stress testing.",
                    project=random.choice(projects),
                    reporter=random.choice(users),
                    status=random.choice(statuses),
                    severity=random.choice(severities),
                )
            )
            if len(batch) == batch_size:
                Issue.objects.bulk_create(batch, ignore_conflicts=True)
                self.stdout.write(f"Inserted {i}/{total} bugs...")
                batch = []

        if batch:
            Issue.objects.bulk_create(batch, ignore_conflicts=True)

        self.stdout.write(self.style.SUCCESS("50,000 dummy bugs insert ho gaye!"))