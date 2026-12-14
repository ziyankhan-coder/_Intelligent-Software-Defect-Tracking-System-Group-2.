from django.urls import path

from .views import (
    AIRecommendationFeedbackView,
    AnalyzeDraftView,
    DuplicateBugSearchView,
    QualityInsightsView,
    ReleaseReadinessView,
)

urlpatterns = [
    path("analyze-draft/", AnalyzeDraftView.as_view(), name="analyze-draft"),
    path("duplicates/", DuplicateBugSearchView.as_view(), name="duplicate-search"),
    path("release-readiness/", ReleaseReadinessView.as_view(), name="release-readiness"),
    path("quality-insights/", QualityInsightsView.as_view(), name="quality-insights"),
    path(
        "recommendation-feedback/",
        AIRecommendationFeedbackView.as_view(),
        name="ai-recommendation-feedback",
    ),
]
