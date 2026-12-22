from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from django.shortcuts import get_object_or_404

from apps.collab.models import Project
from apps.issues.permissions import is_admin_or_manager
from .serializers import BugAnalysisSerializer, DuplicateSearchSerializer
from .services import find_duplicate_bugs, triage_issue


def project_is_visible(user, project_id):
    project = get_object_or_404(Project, pk=project_id)
    return is_admin_or_manager(user) or project.members.filter(pk=user.pk).exists()


class AnalyzeDraftView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request):

        serializer = BugAnalysisSerializer(data=request.data)

        if serializer.is_valid():

            title = serializer.validated_data.get("title", "")
            description = serializer.validated_data.get("description", "")
            project_id = serializer.validated_data.get("project")
            if project_id is not None and not project_is_visible(request.user, project_id):
                return Response(
                    {"detail": "You do not have access to this project."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            module_name = serializer.validated_data.get("module", "")
            reproduction_steps = serializer.validated_data.get("reproduction_steps", "")
            business_impact = serializer.validated_data.get("business_impact", "medium")
            module_criticality = serializer.validated_data.get("module_criticality", "medium")

            prediction = triage_issue(
                title=title,
                description=description,
                project_id=project_id,
                module_name=module_name,
                reproduction_steps=reproduction_steps,
                business_impact=business_impact,
                module_criticality=module_criticality,
            )

            return Response({
                "success": True,
                "message": "Bug analysis completed",
                "data": prediction
            }, status=status.HTTP_200_OK)

        return Response({
            "success": False,
            "errors": serializer.errors
        }, status=status.HTTP_400_BAD_REQUEST)


class DuplicateBugSearchView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = DuplicateSearchSerializer(data=request.query_params)

        if not serializer.is_valid():
            return Response({
                "success": False,
                "errors": serializer.errors,
            }, status=status.HTTP_400_BAD_REQUEST)

        project_id = serializer.validated_data["project"]
        if not project_is_visible(request.user, project_id):
            return Response(
                {"detail": "You do not have access to this project."},
                status=status.HTTP_403_FORBIDDEN,
            )

        matches = find_duplicate_bugs(
            title=serializer.validated_data.get("title", ""),
            description=serializer.validated_data.get("description", ""),
            project_id=project_id,
            reproduction_steps=serializer.validated_data.get("reproduction_steps", ""),
            module_name=serializer.validated_data.get("module", ""),
        )
        return Response({
            "success": True,
            "count": len(matches),
            "threshold": 0.70,
            "data": matches,
        }, status=status.HTTP_200_OK)
