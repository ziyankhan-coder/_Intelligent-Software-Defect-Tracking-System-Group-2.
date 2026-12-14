from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APITestCase
from rest_framework import status

from apps.collab.models import Project, ProjectMembership, ProjectMembershipRole
from apps.issues.models import Issue, IssueStatus
from apps.users.models import CustomUser, UserRole
from apps.ai_triage.services import (
    calculate_priority,
    find_duplicate_bugs,
    recommend_developer,
    triage_issue,
)


class DuplicateDetectionTests(TestCase):
    def setUp(self):
        cache.clear()
        self.project = Project.objects.create(name="BugFlow", key="BF")
        self.user = CustomUser.objects.create_user(
            username="qa",
            email="qa@example.com",
            password="test1234",
            role=UserRole.QA,
        )
        self.project.members.add(self.user)

    def create_issue(self, title, description, issue_status=IssueStatus.OPEN):
        return Issue.objects.create(
            project=self.project,
            reporter=self.user,
            title=title,
            description=description,
            module="Database",
            status=issue_status,
        )

    def test_paraphrased_database_bug_is_detected(self):
        existing = self.create_issue(
            "Database crashes during record update",
            "PostgreSQL database stops working and all record updates fail.",
        )

        matches = find_duplicate_bugs(
            title="Record update causes database crash",
            description="All database updates stop working in PostgreSQL.",
            project_id=self.project.id,
        )

        self.assertTrue(matches)
        self.assertEqual(matches[0]["issue_id"], existing.id)
        self.assertGreaterEqual(matches[0]["similarity"], 0.70)

    def test_unrelated_bug_does_not_match(self):
        self.create_issue(
            "Database connection failure",
            "PostgreSQL refuses connections after restart.",
        )

        matches = find_duplicate_bugs(
            title="Footer button alignment",
            description="The login button is shifted outside the footer panel.",
            project_id=self.project.id,
        )

        self.assertEqual(matches, [])

    def test_closed_issue_is_not_considered_open_duplicate(self):
        self.create_issue(
            "Database crash",
            "Database system crashes during SQL query execution.",
            issue_status=IssueStatus.CLOSED,
        )

        matches = find_duplicate_bugs(
            title="Database crash",
            description="Database system crashes during SQL query execution.",
            project_id=self.project.id,
        )

        self.assertEqual(matches, [])

    def test_empty_text_falls_back_safely(self):
        self.assertEqual(
            find_duplicate_bugs(title="", description="", project_id=self.project.id),
            [],
        )


class DeveloperAndPriorityTests(TestCase):
    def setUp(self):
        self.project = Project.objects.create(name="Sprint", key="SPR")
        self.developer_with_experience = CustomUser.objects.create_user(
            username="experienced",
            email="experienced@example.com",
            password="test1234",
            role=UserRole.DEVELOPER,
        )
        self.developer_with_workload = CustomUser.objects.create_user(
            username="busy",
            email="busy@example.com",
            password="test1234",
            role=UserRole.DEVELOPER,
        )
        ProjectMembership.objects.create(
            project=self.project,
            user=self.developer_with_experience,
            role=ProjectMembershipRole.DEVELOPER,
        )
        ProjectMembership.objects.create(
            project=self.project,
            user=self.developer_with_workload,
            role=ProjectMembershipRole.DEVELOPER,
        )
        reporter = CustomUser.objects.create_user(
            username="reporter",
            email="reporter@example.com",
            password="test1234",
            role=UserRole.QA,
        )
        for index in range(2):
            Issue.objects.create(
                project=self.project,
                reporter=reporter,
                assignee=self.developer_with_experience,
                title=f"Database bug {index}",
                description="Database failure",
                module="Database",
                status=IssueStatus.CLOSED,
            )

    def test_experience_ranks_ahead_of_workload(self):
        recommendations = recommend_developer(
            self.project.id,
            module_name="Database",
        )

        self.assertTrue(recommendations)
        self.assertEqual(
            recommendations[0]["developer_id"],
            self.developer_with_experience.id,
        )

    def test_priority_matrix_is_deterministic(self):
        result = calculate_priority(
            "CRITICAL",
            business_impact="critical",
            module_criticality="critical",
        )
        self.assertEqual(result["priority"], "URGENT")
        self.assertEqual(result["score"], 100)


class AiTriageApiTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = CustomUser.objects.create_user(
            username="api-user",
            email="api@example.com",
            password="test1234",
            role=UserRole.MANAGER,
        )
        self.project = Project.objects.create(name="API", key="API")
        self.project.members.add(self.user)
        self.client.force_authenticate(self.user)

    def test_analyze_draft_accepts_empty_text(self):
        response = self.client.post(
            "/api/v1/ai/analyze-draft/",
            {"title": "", "description": ""},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("category", response.data["data"])
        self.assertIn("severity", response.data["data"])

    def test_duplicate_endpoint_returns_project_matches(self):
        Issue.objects.create(
            project=self.project,
            reporter=self.user,
            title="Database crash during SQL update",
            description="The PostgreSQL database crashes when a SQL record is updated.",
            module="Database",
            status=IssueStatus.OPEN,
        )

        response = self.client.get(
            "/api/v1/ai/duplicates/",
            {
                "project": self.project.id,
                "title": "SQL update crashes the database",
                "description": "PostgreSQL crashes while updating a database record.",
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("data", response.data)

    def test_issue_creation_includes_ai_triage_payload(self):
        response = self.client.post(
            "/api/v1/bugs/",
            {
                "title": "Database crash",
                "description": "The database loses all records.",
                "project": self.project.id,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("ai_triage", response.data)
        self.assertIn("category", response.data["ai_triage"])