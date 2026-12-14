from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.collab.models import Project
from apps.issues.models import Issue
from .release_readiness import build_quality_insights, calculate_release_readiness
from .serializers import (
    AIRecommendationFeedbackSerializer,
    BugAnalysisSerializer,
    DuplicateSearchSerializer,
    ProjectInsightQuerySerializer,
    ProjectQuerySerializer,
)
from .services import (
    DUPLICATE_LIMIT,
    DUPLICATE_THRESHOLD,
    find_duplicate_bugs,
    get_recommendation_feedback_metrics,
    record_recommendation_feedback,
    triage_issue,
)


def _get_accessible_project(request, project_id):
    project = get_object_or_404(Project, id=project_id)
    user = request.user
    has_global_access = (
        user.is_staff or getattr(user, "role", "") in ("ADMIN", "MANAGER")
    )
    if not has_global_access and not project.members.filter(id=user.id).exists():
        raise PermissionDenied("You do not have access to this project.")
    return project


class AnalyzeDraftView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = BugAnalysisSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"success": False, "errors": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = serializer.validated_data
        project_id = data.get("project")
        if project_id:
            _get_accessible_project(request, project_id)

        prediction = triage_issue(
            title=data.get("title", ""),
            description=data.get("description", ""),
            project_id=project_id,
            module_name=data.get("module", ""),
            reproduction_steps=data.get("reproduction_steps", ""),
            business_impact=data.get("business_impact", "medium"),
            module_criticality=data.get("module_criticality", "medium"),
        )
        return Response({
            "success": True,
            "message": "Bug analysis completed",
            "data": prediction,
        }, status=status.HTTP_200_OK)


class DuplicateBugSearchView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = DuplicateSearchSerializer(data=request.query_params)
        if not serializer.is_valid():
            return Response(
                {"success": False, "errors": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = serializer.validated_data
        _get_accessible_project(request, data["project"])
        matches = find_duplicate_bugs(
            title=data.get("title", ""),
            description=data.get("description", ""),
            project_id=data["project"],
            reproduction_steps=data.get("reproduction_steps", ""),
            module_name=data.get("module", ""),
        )
        return Response({
            "success": True,
            "count": len(matches),
            "threshold": DUPLICATE_THRESHOLD,
            "limit": DUPLICATE_LIMIT,
            "data": matches,
        }, status=status.HTTP_200_OK)


class ReleaseReadinessView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = ProjectInsightQuerySerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        _get_accessible_project(request, data["project"])
        return Response({
            "success": True,
            "data": calculate_release_readiness(
                data["project"],
            ),
        }, status=status.HTTP_200_OK)


class QualityInsightsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = ProjectQuerySerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        project_id = serializer.validated_data["project"]
        _get_accessible_project(request, project_id)
        return Response({
            "success": True,
            "data": build_quality_insights(project_id),
        }, status=status.HTTP_200_OK)


class AIRecommendationFeedbackView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        project_id = request.query_params.get("project")
        if not project_id or not project_id.isdigit():
            return Response(
                {"project": ["A valid project id is required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        project_id = int(project_id)
        _get_accessible_project(request, project_id)

        recommendation_type = request.query_params.get("type")
        valid_types = {"PRIORITY", "ASSIGNEE", "CATEGORY", "DUPLICATE"}
        if recommendation_type and recommendation_type not in valid_types:
            return Response(
                {"type": ["Invalid recommendation type."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({
            "success": True,
            "data": get_recommendation_feedback_metrics(
                project_id,
                recommendation_type=recommendation_type,
            ),
        }, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = AIRecommendationFeedbackSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        project = _get_accessible_project(request, data["project"])
        issue = get_object_or_404(Issue, id=data["issue"], project=project)
        feedback = record_recommendation_feedback(
            project=project,
            issue=issue,
            user=request.user,
            recommendation_type=data["recommendation_type"],
            suggested_value=data["suggested_value"],
            selected_value=data["selected_value"],
            accepted=data["accepted"],
        )
        return Response({
            "success": True,
            "data": {
                "id": feedback.id,
                "issue": feedback.issue_id,
                "recommendation_type": feedback.recommendation_type,
                "suggested_value": feedback.suggested_value,
                "selected_value": feedback.selected_value,
                "accepted": feedback.accepted,
                "created_at": feedback.created_at,
            },
        }, status=status.HTTP_201_CREATED)
