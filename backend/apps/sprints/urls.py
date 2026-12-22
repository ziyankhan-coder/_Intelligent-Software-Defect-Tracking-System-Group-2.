from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import EpicViewSet, IssuePlanView, SprintViewSet, StoryViewSet

router = SimpleRouter()
router.register('epics', EpicViewSet, basename='epic')
router.register('stories', StoryViewSet, basename='story')
router.register('', SprintViewSet, basename='sprint')

urlpatterns = [
    path('issues/<int:pk>/', IssuePlanView.as_view(), name='issue-plan'),
    *router.urls,
]
