from datetime import timedelta

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.ai_triage.models import AIRecommendationFeedback
from apps.ai_triage.release_readiness import (
    build_quality_insights,
    calculate_release_readiness,
)
from apps.ai_triage.services import (
    calculate_priority,
    find_duplicate_bugs,
    get_recommendation_feedback_metrics,
    recommend_developer,
    rebuild_project_tfidf_index,
)
from apps.ai_triage.tasks import reindex_project_tfidf_indexes
from apps.collab.models import (
    Project,
    ProjectMembership,
    ProjectMembershipRole,
)
from apps.issues.models import Issue, IssueSeverity, IssueStatus
from apps.users.models import CustomUser, UserRole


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

    def test_empty_and_malformed_text_fall_back_safely(self):
        self.assertEqual(
            find_duplicate_bugs(title="", description="", project_id=self.project.id),
            [],
        )
        self.assertEqual(
            find_duplicate_bugs(title=None, description=object(), project_id=self.project.id),
            [],
        )

    def test_threshold_boundary_accepts_exact_match(self):
        self.create_issue(
            "Database crash",
            "Database system crashes during SQL query execution.",
        )
        matches = find_duplicate_bugs(
            title="Database crash",
            description="Database system crashes during SQL query execution.",
            project_id=self.project.id,
            threshold=0.99,
        )
        self.assertEqual(len(matches), 1)
        self.assertGreaterEqual(matches[0]["similarity"], 0.99)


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


class MilestoneThreeServiceTests(TestCase):
    def setUp(self):
        cache.clear()
        self.project = Project.objects.create(name="AI Project", key="AIP")
        self.reporter = CustomUser.objects.create_user(
            username="reporter",
            email="reporter@example.com",
            password="pass12345",
            role=UserRole.QA,
        )

    def create_issue(self, title, **kwargs):
        return Issue.objects.create(
            project=kwargs.pop("project", self.project),
            reporter=self.reporter,
            title=title,
            description=kwargs.pop("description", "A database failure"),
            **kwargs,
        )

    def test_release_readiness_handles_empty_project(self):
        result = calculate_release_readiness(self.project.id)
        self.assertEqual(result["total_issues"], 0)
        self.assertEqual(result["completion_percentage"], 100.0)
        self.assertEqual(result["risk_level"], "LOW")

    def test_release_readiness_handles_no_resolved_issues(self):
        self.create_issue(
            "Open low-severity issue",
            severity=IssueSeverity.LOW,
        )
        result = calculate_release_readiness(self.project.id)
        self.assertEqual(result["resolved_issues"], 0)
        self.assertEqual(result["estimated_weekly_velocity"], 0)
        self.assertEqual(result["risk_level"], "HIGH")

    def test_release_readiness_uses_project_issue_scope_and_recent_velocity(self):
        self.create_issue(
            "Critical unresolved database failure",
            severity=IssueSeverity.CRITICAL,
        )
        self.create_issue(
            "Resolved API failure",
            status=IssueStatus.CLOSED,
            resolved_at=timezone.now() - timedelta(days=7),
        )
        result = calculate_release_readiness(self.project.id)
        self.assertEqual(result["total_issues"], 2)
        self.assertEqual(result["open_critical_bugs"], 1)
        self.assertEqual(result["resolved_last_28_days"], 1)
        self.assertEqual(result["estimated_weekly_velocity"], 0.25)
        self.assertEqual(result["risk_level"], "MEDIUM")

    def test_quality_insights_detect_week_over_week_module_spike(self):
        now = timezone.now()
        current = self.create_issue("Current API defect", module="API")
        current_second = self.create_issue("Another current API defect", module="API")
        previous = self.create_issue("Previous API defect", module="API")
        Issue.objects.filter(id=current.id).update(created_at=now - timedelta(days=1))
        Issue.objects.filter(id=current_second.id).update(
            created_at=now - timedelta(days=2)
        )
        Issue.objects.filter(id=previous.id).update(
            created_at=now - timedelta(days=10)
        )
        result = build_quality_insights(self.project.id, now=now)
        self.assertEqual(result["module_trends"], [{
            "module": "API",
            "current_week": 2,
            "previous_week": 1,
            "change_percent": 100.0,
        }])
        self.assertEqual(result["reopened_issues_last_30_days"], 0)

    def test_quality_insights_handles_no_spike(self):
        now = timezone.now()
        current = self.create_issue("Current API defect", module="API")
        previous = self.create_issue("Previous API defect", module="API")
        Issue.objects.filter(id=current.id).update(created_at=now - timedelta(days=1))
        Issue.objects.filter(id=previous.id).update(
            created_at=now - timedelta(days=10)
        )
        result = build_quality_insights(self.project.id, now=now)
        self.assertEqual(result["module_trends"][0]["change_percent"], 0.0)
        self.assertIn("No week-over-week module defect spike", result["insights"][0])

    def test_duplicate_search_is_project_scoped_and_reindexable(self):
        issue = self.create_issue(
            "Database crashes during account update",
            description="PostgreSQL stops responding when an account record is updated.",
            module="Database",
        )
        other_project = Project.objects.create(name="Other", key="OTH")
        self.create_issue(
            "Database crashes during account update",
            project=other_project,
        )
        reindex_result = rebuild_project_tfidf_index(self.project.id)
        matches = find_duplicate_bugs(
            "Database crashes during account update",
            "PostgreSQL stops responding when an account record is updated.",
            project_id=self.project.id,
        )
        self.assertEqual(reindex_result["indexed_issues"], 1)
        self.assertEqual([match["issue_id"] for match in matches], [issue.id])

    def test_rebuild_empty_project_returns_zero(self):
        result = rebuild_project_tfidf_index(self.project.id)
        self.assertEqual(result["indexed_issues"], 0)

    def test_celery_reindex_task_indexes_all_projects(self):
        other_project = Project.objects.create(name="Other", key="OTH")
        self.create_issue("Database issue")
        self.create_issue("API issue", project=other_project)

        result = reindex_project_tfidf_indexes.run()

        self.assertEqual(result["projects_indexed"], 2)
        self.assertEqual(result["issues_indexed"], 2)

    def test_feedback_metrics_cover_all_recommendation_types(self):
        issue = self.create_issue("Feedback issue")
        for recommendation_type in ("PRIORITY", "ASSIGNEE", "CATEGORY", "DUPLICATE"):
            AIRecommendationFeedback.objects.create(
                project=self.project,
                issue=issue,
                user=self.reporter,
                recommendation_type=recommendation_type,
                suggested_value="suggested",
                selected_value="selected",
                accepted=recommendation_type != "CATEGORY",
            )

        metrics = get_recommendation_feedback_metrics(self.project.id)
        filtered = get_recommendation_feedback_metrics(
            self.project.id,
            recommendation_type="ASSIGNEE",
        )

        self.assertEqual(metrics["total"], 4)
        self.assertEqual(metrics["accepted"], 3)
        self.assertEqual(metrics["by_type"]["CATEGORY"]["rejected"], 1)
        self.assertEqual(filtered["total"], 1)
        self.assertEqual(filtered["accepted"], 1)


class MilestoneThreeApiTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.member = CustomUser.objects.create_user(
            username="qa-member",
            email="qa-member@example.com",
            password="pass12345",
            role=UserRole.QA,
        )
        self.project = Project.objects.create(name="API Project", key="API")
        self.project.members.add(self.member)
        self.issue = Issue.objects.create(
            project=self.project,
            reporter=self.member,
            title="Database query crashes",
            description="The database crashes during query execution.",
        )
        self.client.force_authenticate(self.member)

    def test_release_readiness_endpoint_requires_project_membership(self):
        response = self.client.get(
            "/api/v1/ai/release-readiness/",
            {"project": self.project.id},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("risk_level", response.data["data"])

        private_project = Project.objects.create(name="Private", key="PRV")
        denied = self.client.get(
            "/api/v1/ai/quality-insights/",
            {"project": private_project.id},
        )
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)

    def test_feedback_endpoint_records_decision_and_returns_metrics(self):
        response = self.client.post(
            "/api/v1/ai/recommendation-feedback/",
            {
                "project": self.project.id,
                "issue": self.issue.id,
                "recommendation_type": "PRIORITY",
                "suggested_value": "HIGH",
                "selected_value": "HIGH",
                "accepted": True,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data["data"]["accepted"])

        metrics = self.client.get(
            "/api/v1/ai/recommendation-feedback/",
            {"project": self.project.id},
        )
        self.assertEqual(metrics.status_code, status.HTTP_200_OK)
        self.assertEqual(metrics.data["data"]["acceptance_rate_percent"], 100.0)

    def test_duplicate_search_api_returns_matches(self):
        response = self.client.get(
            "/api/v1/ai/duplicates/",
            {
                "project": self.project.id,
                "title": self.issue.title,
                "description": self.issue.description,
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
