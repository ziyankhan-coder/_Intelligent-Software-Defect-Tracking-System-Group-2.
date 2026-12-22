from django.db import models


class SprintStatus(models.TextChoices):
    PLANNING = 'PLANNING', 'Planning'
    ACTIVE = 'ACTIVE', 'Active'
    COMPLETED = 'COMPLETED', 'Completed'


class Sprint(models.Model):
    project = models.ForeignKey('collab.Project', on_delete=models.CASCADE, related_name='sprints')
    name = models.CharField(max_length=150)
    goal = models.TextField(blank=True, default='')
    start_date = models.DateField()
    end_date = models.DateField()
    status = models.CharField(max_length=12, choices=SprintStatus.choices, default=SprintStatus.PLANNING)
    created_at = models.DateTimeField(auto_now_add=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    metrics_snapshot = models.JSONField(null=True, blank=True, editable=False)

    class Meta:
        ordering = ['-start_date', '-id']
        constraints = [
            models.UniqueConstraint(
                fields=['project'], condition=models.Q(status=SprintStatus.ACTIVE),
                name='one_active_sprint_per_project',
            ),
        ]

    def __str__(self):
        return self.name


class Epic(models.Model):
    project = models.ForeignKey('collab.Project', on_delete=models.CASCADE, related_name='epics')
    title = models.CharField(max_length=150)
    description = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['id']

    def __str__(self):
        return self.title


class Story(models.Model):
    epic = models.ForeignKey(Epic, on_delete=models.CASCADE, related_name='stories')
    title = models.CharField(max_length=150)
    description = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['id']

    def __str__(self):
        return self.title


class IssuePlan(models.Model):
    """Planning metadata stays independent of updates to the issue workflow."""

    issue = models.OneToOneField('issues.Issue', on_delete=models.CASCADE, related_name='plan')
    sprint = models.ForeignKey(
        Sprint, on_delete=models.SET_NULL, related_name='issue_plans', null=True, blank=True,
    )
    story = models.ForeignKey(
        Story, on_delete=models.SET_NULL, related_name='issue_plans', null=True, blank=True,
    )
    story_points = models.PositiveSmallIntegerField(null=True, blank=True)
