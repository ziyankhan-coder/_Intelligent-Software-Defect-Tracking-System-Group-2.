from django.conf import settings
from django.db import models


class AIRecommendationType(models.TextChoices):
    PRIORITY = "PRIORITY", "Priority"
    ASSIGNEE = "ASSIGNEE", "Assignee"
    CATEGORY = "CATEGORY", "Category"
    DUPLICATE = "DUPLICATE", "Duplicate"


class AIRecommendationFeedback(models.Model):
    project = models.ForeignKey(
        "collab.Project",
        on_delete=models.CASCADE,
        related_name="ai_recommendation_feedback",
    )
    issue = models.ForeignKey(
        "issues.Issue",
        on_delete=models.CASCADE,
        related_name="ai_recommendation_feedback",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="ai_recommendation_feedback",
    )
    recommendation_type = models.CharField(
        max_length=20,
        choices=AIRecommendationType.choices,
    )
    suggested_value = models.CharField(max_length=255)
    selected_value = models.CharField(max_length=255, blank=True, default="")
    accepted = models.BooleanField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(
                fields=["project", "recommendation_type", "created_at"],
                name="ai_fb_proj_type_created",
            ),
        ]

    def __str__(self):
        return (
            f"{self.recommendation_type} feedback for issue {self.issue_id}: "
            f"{'accepted' if self.accepted else 'rejected'}"
        )
