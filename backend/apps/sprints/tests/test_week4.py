import pytest

from apps.collab.models import ProjectMembership, ProjectMembershipRole
from apps.issues.models import IssueStatus


SPRINTS = '/api/v1/sprints/'
BUGS = '/api/v1/bugs/'


def sprint_payload(project, **fields):
    return {
        'project': project.pk,
        'name': 'Week 4',
        'goal': 'Deliver sprint planning',
        'start_date': '2026-12-21',
        'end_date': '2026-12-28',
        **fields,
    }


def create_sprint(api, project, **fields):
    response = api.post(SPRINTS, sprint_payload(project, **fields), format='json')
    assert response.status_code == 201, response.data
    return response.data['id']


def plan_issue(api, issue, **fields):
    return api.patch(f'{SPRINTS}issues/{issue.pk}/', fields, format='json')


def action(api, sprint_id, name, **data):
    return api.post(f'{SPRINTS}{sprint_id}/{name}/', data, format='json')


def test_sprint_visibility_and_write_roles(client, auth, manager, dev, dev2, project, other_project):
    lead = auth(manager)
    mine = create_sprint(lead, project)
    foreign = create_sprint(lead, other_project)
    assert client.get(SPRINTS).status_code == 401
    member = auth(dev)
    result = member.get(SPRINTS)
    assert [s['id'] for s in result.data['results']] == [mine]
    assert result.data['results'][0]['can_manage'] is False
    assert member.get(f'{SPRINTS}{foreign}/').status_code == 404
    assert member.get(f'{SPRINTS}{foreign}/metrics/').status_code == 404
    assert action(member, mine, 'start').status_code == 403
    assert member.post(SPRINTS, sprint_payload(project), format='json').status_code == 403
    ProjectMembership.objects.filter(project=project, user=dev).update(role=ProjectMembershipRole.LEAD)
    assert action(member, mine, 'start').status_code == 200
    assert auth(dev2).get(SPRINTS, {'project': project.pk}).data['count'] == 0


def test_dates_and_one_active_sprint_per_project(auth, manager, project, other_project):
    api = auth(manager)
    invalid = api.post(SPRINTS, sprint_payload(project, end_date='2026-12-01'), format='json')
    assert invalid.status_code == 400
    assert 'end_date' in invalid.data
    first = create_sprint(api, project)
    second = create_sprint(api, project, name='Another sprint')
    foreign = create_sprint(api, other_project)
    assert action(api, first, 'complete').status_code == 400
    start = action(api, first, 'start')
    assert start.data['status'] == 'ACTIVE'
    assert action(api, first, 'start').data['started_at'] == start.data['started_at']
    assert action(api, second, 'start').status_code == 400
    assert action(api, foreign, 'start').status_code == 200
    assert api.delete(f'{SPRINTS}{first}/').status_code == 400
    assert api.delete(f'{SPRINTS}{second}/').status_code == 204


def test_carry_over_freezes_completion_rate_and_velocity(auth, manager, project, other_project, make_issue):
    api = auth(manager)
    sprint = create_sprint(api, project)
    next_sprint = create_sprint(api, project, name='Carry over')
    foreign = create_sprint(api, other_project)
    closed = make_issue(project, status=IssueStatus.CLOSED)
    open_issue = make_issue(project)
    assert plan_issue(api, closed, sprint=sprint, story_points=3).status_code == 200
    assert plan_issue(api, open_issue, sprint=sprint, story_points=5).status_code == 200
    assert action(api, sprint, 'start').status_code == 200
    assert action(api, sprint, 'complete', target_sprint=foreign).status_code == 400
    result = action(api, sprint, 'complete', target_sprint=next_sprint)
    assert result.status_code == 200
    assert result.data['status'] == 'COMPLETED'
    assert action(api, sprint, 'complete').data['completed_at'] == result.data['completed_at']
    assert api.get(f'{BUGS}{open_issue.pk}/').data['sprint'] == next_sprint
    assert api.get(f'{BUGS}{closed.pk}/').data['sprint'] == sprint
    assert api.get(f'{SPRINTS}{sprint}/metrics/').data == {
        'sprint': sprint, 'total_issues': 2, 'completed_issues': 1, 'estimated_issues': 2,
        'total_story_points': 8, 'velocity': 3, 'completion_rate': 50.0,
    }
    assert plan_issue(api, closed, sprint=None).status_code == 400
    closed.transition_to(IssueStatus.REOPENED)
    assert plan_issue(api, closed, sprint=next_sprint).status_code == 200
    assert api.get(f'{SPRINTS}{sprint}/metrics/').data['velocity'] == 3


def test_completion_can_return_open_issues_to_backlog(auth, manager, project, make_issue):
    api = auth(manager)
    sprint = create_sprint(api, project)
    issue = make_issue(project)
    assert plan_issue(api, issue, sprint=sprint).status_code == 200
    assert action(api, sprint, 'start').status_code == 200
    assert action(api, sprint, 'complete').status_code == 200
    assert api.get(f'{BUGS}{issue.pk}/').data['sprint'] is None
    assert api.get(f'{SPRINTS}{sprint}/metrics/').data['total_issues'] == 1
    assert plan_issue(api, issue, sprint=sprint).status_code == 400


def test_grouping_and_backlog_are_project_scoped(auth, manager, dev, project, other_project, make_issue):
    api = auth(manager)
    sprint = create_sprint(api, project)
    issue = make_issue(project)
    untouched = make_issue(project, title='Unplanned')
    assert api.get(f'{BUGS}{untouched.pk}/').data['sprint'] is None

    epics = f'{SPRINTS}epics/'
    stories = f'{SPRINTS}stories/'
    epic = api.post(epics, {'project': project.pk, 'title': 'Platform'}, format='json')
    assert epic.status_code == 201, epic.data
    outside = api.post(epics, {'project': other_project.pk, 'title': 'Other'}, format='json')
    assert outside.status_code == 201, outside.data
    story = api.post(stories, {'epic': epic.data['id'], 'title': 'Reporting'}, format='json')
    assert story.status_code == 201, story.data
    foreign = api.post(stories, {'epic': outside.data['id'], 'title': 'Other story'}, format='json')
    assert foreign.status_code == 201, foreign.data

    assert plan_issue(auth(dev), issue, sprint=sprint).status_code == 403
    assert plan_issue(api, issue, story=foreign.data['id']).status_code == 400
    assert plan_issue(api, issue, sprint=sprint, story=story.data['id'], story_points=5).status_code == 200
    detail = api.get(f'{BUGS}{issue.pk}/').data
    assert (detail['sprint'], detail['sprint_name'], detail['epic'], detail['story_points']) == (
        sprint, 'Week 4', epic.data['id'], 5,
    )
    for query in ({'sprint': sprint}, {'epic': epic.data['id']}, {'story': story.data['id']}):
        assert [row['id'] for row in api.get(BUGS, query).data['results']] == [issue.pk]
    assert [row['id'] for row in api.get(BUGS, {'sprint': 'backlog'}).data['results']] == [untouched.pk]
    assert api.get(BUGS, {'sprint': 'invalid'}).status_code == 400


def test_create_draft_returns_project_recommendation_only_to_authorized_users(
    auth, dev, dev2, project, other_project, make_issue,
):
    make_issue(project, title='Older fix', status=IssueStatus.CLOSED, module='API', assignee=dev)
    endpoint = '/api/v1/ai/analyze-draft/'
    data = {'title': 'API endpoint timeout', 'module': 'API', 'project': project.pk}
    result = auth(dev).post(endpoint, data, format='json')
    assert result.status_code == 200
    assert result.data['data']['recommended_developer']['developer_id'] == dev.pk
    assert result.data['data']['recommended_developer']['resolved_in_module'] == 1
    assert auth(dev2).post(endpoint, data, format='json').status_code == 403
    assert auth(dev).post(endpoint, {**data, 'project': other_project.pk}, format='json').status_code == 403

    created = auth(dev).post(BUGS, {'title': data['title'], 'project': project.pk, 'module': 'API'}, format='json')
    assert created.status_code == 201
    assert created.data['assignee'] is None
    assert created.data['ai_triage']['recommended_developer']['developer_id'] == dev.pk
