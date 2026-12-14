from rest_framework import serializers


class BugAnalysisSerializer(serializers.Serializer):
    title = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        default="",
    )
    description = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
    )
    project = serializers.IntegerField(required=False, min_value=1)
    module = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=100,
        default="",
    )
    reproduction_steps = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
    )
    business_impact = serializers.CharField(
        required=False,
        allow_blank=True,
        default="medium",
    )
    module_criticality = serializers.CharField(
        required=False,
        allow_blank=True,
        default="medium",
    )


class DuplicateSearchSerializer(serializers.Serializer):
    title = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=300,
        default="",
    )
    description = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
    )
    project = serializers.IntegerField(required=True, min_value=1)
    reproduction_steps = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
    )
    module = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=100,
        default="",
    )


class ProjectInsightQuerySerializer(serializers.Serializer):
    project = serializers.IntegerField(min_value=1)


class ProjectQuerySerializer(serializers.Serializer):
    project = serializers.IntegerField(min_value=1)


class AIRecommendationFeedbackSerializer(serializers.Serializer):
    project = serializers.IntegerField(min_value=1)
    issue = serializers.IntegerField(min_value=1)
    recommendation_type = serializers.ChoiceField(
        choices=("PRIORITY", "ASSIGNEE", "CATEGORY", "DUPLICATE"),
    )
    suggested_value = serializers.CharField(max_length=255, allow_blank=False)
    selected_value = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        default="",
    )
    accepted = serializers.BooleanField()
