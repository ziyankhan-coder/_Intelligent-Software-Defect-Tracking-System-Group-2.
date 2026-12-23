from django.urls import path
from .views import (
    IssueAssignView,
    IssueDetailView,
    IssueEscalateView,
    IssueListCreateView,
    IssueReassignView,
    IssueSummaryView,
    IssueTransitionView,
)

app_name = 'issues'

urlpatterns = [
    path('summary/', IssueSummaryView.as_view(), name='issue_summary'),
    path('', IssueListCreateView.as_view(), name='issue_list_create'),
    path('<int:pk>/', IssueDetailView.as_view(), name='issue_detail'),
    path('<int:pk>/transition/', IssueTransitionView.as_view(), name='issue_transition'),
    path('<int:pk>/assign/', IssueAssignView.as_view(), name='issue_assign'),
    path('<int:pk>/reassign/', IssueReassignView.as_view(), name='issue_reassign'),
    path('<int:pk>/escalate/', IssueEscalateView.as_view(), name='issue_escalate'),
]
