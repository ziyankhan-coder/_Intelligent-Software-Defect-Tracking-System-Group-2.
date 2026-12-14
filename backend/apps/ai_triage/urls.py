from django.urls import path
from .views import AnalyzeDraftView, DuplicateBugSearchView

urlpatterns = [
    path(
        "analyze-draft/",
        AnalyzeDraftView.as_view(),
        name="analyze-draft"
    ),
    path(
        "duplicates/",
        DuplicateBugSearchView.as_view(),
        name="duplicate-search"
    ),
]