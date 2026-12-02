"""
Milestone 2 QA - comments (CMT-xx) and file attachments (ATT-xx).
"""

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.collab.models import IssueAttachment, IssueComment, Notification

PNG = b'\x89PNG\r\n\x1a\n' + b'0' * 64


def comments_url(issue):
    return f'/api/v1/bugs/{issue.pk}/comments/'


def comment_url(issue, comment):
    return f'/api/v1/bugs/{issue.pk}/comments/{comment.pk}/'


def attachments_url(issue):
    return f'/api/v1/bugs/{issue.pk}/attachments/'


def upload(client, issue, name='shot.png', content=PNG, content_type='image/png'):
    file = SimpleUploadedFile(name, content, content_type=content_type)
    return client.post(attachments_url(issue), {'file': file}, format='multipart')


# ------------------------------------------------------------------- comments
class TestComments:
    def test_CMT_01_member_can_comment(self, auth, dev, issue):
        response = auth(dev).post(comments_url(issue), {'body': 'I can reproduce this.'}, format='json')
        assert response.status_code == 201
        body = response.json()
        assert body['author'] == dev.pk and body['author_detail']['username'] == 'dev' and body['replies'] == []
        assert 'email' not in body['author_detail']

    def test_CMT_02_replies_are_nested_under_their_parent(self, auth, dev, qa, issue):
        top = auth(dev).post(comments_url(issue), {'body': 'Top'}, format='json').json()
        auth(qa).post(comments_url(issue), {'body': 'Reply', 'parent': top['id']}, format='json')
        listing = auth(dev).get(comments_url(issue)).json()
        assert listing['count'] == 1
        assert [r['body'] for r in listing['results'][0]['replies']] == ['Reply']

    def test_CMT_03_reply_to_a_reply_attaches_to_the_top_level_comment(self, auth, dev, qa, issue):
        top = auth(dev).post(comments_url(issue), {'body': 'Top'}, format='json').json()
        reply = auth(qa).post(comments_url(issue), {'body': 'R1', 'parent': top['id']}, format='json').json()
        deeper = auth(dev).post(comments_url(issue), {'body': 'R2', 'parent': reply['id']}, format='json').json()
        assert deeper['parent'] == top['id']

    def test_CMT_04_parent_from_another_issue_is_rejected(self, auth, dev, issue, make_issue, project):
        other = make_issue(project, title='Other')
        foreign = IssueComment.objects.create(issue=other, author=dev, body='elsewhere')
        response = auth(dev).post(comments_url(issue), {'body': 'x', 'parent': foreign.pk}, format='json')
        assert response.status_code == 400

    @pytest.mark.parametrize('body', ['', '   ', 'x' * 5001])
    def test_CMT_05_invalid_body_rejected(self, auth, dev, issue, body):
        assert auth(dev).post(comments_url(issue), {'body': body}, format='json').status_code == 400

    def test_CMT_06_body_required(self, auth, dev, issue):
        assert auth(dev).post(comments_url(issue), {}, format='json').status_code == 400

    def test_CMT_07_non_member_gets_404(self, auth, dev2, issue):
        assert auth(dev2).get(comments_url(issue)).status_code == 404
        assert auth(dev2).post(comments_url(issue), {'body': 'hi'}, format='json').status_code == 404

    def test_CMT_08_observer_can_read_but_not_write(self, auth, viewer, dev, issue):
        auth(dev).post(comments_url(issue), {'body': 'hello'}, format='json')
        assert auth(viewer).get(comments_url(issue)).json()['count'] == 1
        assert auth(viewer).post(comments_url(issue), {'body': 'no'}, format='json').status_code == 403

    def test_CMT_09_anonymous_gets_401(self, client, issue):
        assert client.get(comments_url(issue)).status_code == 401
        assert client.post(comments_url(issue), {'body': 'x'}, format='json').status_code == 401

    def test_CMT_10_unknown_issue_404(self, auth, manager):
        assert auth(manager).get('/api/v1/bugs/99999/comments/').status_code == 404

    def test_CMT_11_author_can_edit_and_it_is_flagged_edited(self, auth, dev, issue):
        comment = IssueComment.objects.create(issue=issue, author=dev, body='old')
        response = auth(dev).patch(comment_url(issue, comment), {'body': 'new'}, format='json')
        assert response.status_code == 200 and response.json()['is_edited'] is True
        comment.refresh_from_db()
        assert comment.body == 'new'

    def test_CMT_12_others_cannot_edit_not_even_managers(self, auth, dev, qa, manager, issue):
        comment = IssueComment.objects.create(issue=issue, author=dev, body='mine')
        assert auth(qa).patch(comment_url(issue, comment), {'body': 'x'}, format='json').status_code == 403
        assert auth(manager).patch(comment_url(issue, comment), {'body': 'x'}, format='json').status_code == 403

    def test_CMT_13_delete_rules(self, auth, dev, qa, manager, issue):
        mine = IssueComment.objects.create(issue=issue, author=dev, body='a')
        theirs = IssueComment.objects.create(issue=issue, author=dev, body='b')
        assert auth(qa).delete(comment_url(issue, theirs)).status_code == 403
        assert auth(dev).delete(comment_url(issue, mine)).status_code == 204
        assert auth(manager).delete(comment_url(issue, theirs)).status_code == 204

    def test_CMT_14_deleting_a_comment_removes_its_replies(self, auth, dev, issue):
        top = IssueComment.objects.create(issue=issue, author=dev, body='top')
        IssueComment.objects.create(issue=issue, author=dev, body='reply', parent=top)
        auth(dev).delete(comment_url(issue, top))
        assert IssueComment.objects.count() == 0

    def test_CMT_15_comment_of_other_issue_cannot_be_reached_through_this_issue(self, auth, dev, issue, make_issue, project):
        other = make_issue(project, title='Other')
        comment = IssueComment.objects.create(issue=other, author=dev, body='x')
        assert auth(dev).patch(comment_url(issue, comment), {'body': 'y'}, format='json').status_code == 404

    def test_CMT_16_listing_does_not_have_n_plus_one_queries(self, auth, dev, qa, issue):
        def add(count):
            for i in range(count):
                top = IssueComment.objects.create(issue=issue, author=dev, body=f't{i}')
                IssueComment.objects.create(issue=issue, author=qa, body=f'r{i}', parent=top)

        client = auth(dev)
        add(2)
        with CaptureQueriesContext(connection) as small:
            client.get(comments_url(issue))
        add(15)
        with CaptureQueriesContext(connection) as large:
            client.get(comments_url(issue))
        assert len(large) <= len(small) + 1

    def test_CMT_17_comment_notifies_reporter_and_assignee_but_not_the_author(self, auth, manager, qa, dev, issue):
        auth(manager).post(comments_url(issue), {'body': 'Please prioritise'}, format='json')
        assert set(Notification.objects.filter(notification_type='COMMENTED').values_list('recipient__username', flat=True)) == {'qa', 'dev'}

    def test_CMT_18_author_is_not_notified_about_their_own_comment(self, auth, qa, dev, issue):
        auth(qa).post(comments_url(issue), {'body': 'Reporter note'}, format='json')
        assert set(Notification.objects.values_list('recipient__username', flat=True)) == {'dev'}

    def test_CMT_19_comments_are_paginated_in_creation_order(self, auth, dev, issue):
        for i in range(25):
            IssueComment.objects.create(issue=issue, author=dev, body=f'c{i:02d}')
        page1 = auth(dev).get(comments_url(issue)).json()
        assert page1['count'] == 25 and len(page1['results']) == 20 and page1['results'][0]['body'] == 'c00'


# ---------------------------------------------------------------- attachments
class TestAttachments:
    def test_ATT_01_member_can_upload_an_image(self, auth, dev, issue):
        response = upload(auth(dev), issue)
        assert response.status_code == 201
        body = response.json()
        assert body['original_name'] == 'shot.png' and body['content_type'] == 'image/png'
        assert body['size'] == len(PNG) and body['uploader'] == dev.pk
        assert 'file' not in body  # internal storage path is not exposed

    def test_ATT_02_download_returns_the_same_bytes_as_an_attachment(self, auth, dev, qa, issue):
        created = upload(auth(dev), issue).json()
        response = auth(qa).get(f"/api/v1/bugs/{issue.pk}/attachments/{created['id']}/download/")
        assert response.status_code == 200
        assert b''.join(response.streaming_content) == PNG
        assert 'attachment' in response['Content-Disposition'] and 'shot.png' in response['Content-Disposition']
        assert response['X-Content-Type-Options'] == 'nosniff'

    @pytest.mark.parametrize('name', ['virus.exe', 'page.html', 'logo.svg', 'shell.php', 'run.sh', 'a.png.exe', 'noextension', 'x.js'])
    def test_ATT_03_unsafe_file_types_rejected(self, auth, dev, issue, name):
        assert upload(auth(dev), issue, name=name, content=b'data', content_type='text/plain').status_code == 400
        assert IssueAttachment.objects.count() == 0

    @pytest.mark.parametrize('name', ['a.png', 'b.JPG', 'c.jpeg', 'd.gif', 'e.webp', 'f.txt', 'g.log', 'h.pdf', 'i.json', 'j.csv', 'k.md'])
    def test_ATT_04_allowed_types_accepted(self, auth, dev, issue, name):
        assert upload(auth(dev), issue, name=name, content=b'ok data').status_code == 201

    def test_ATT_05_exactly_10mb_is_allowed_and_one_byte_more_is_not(self, auth, dev, issue):
        ten_mb = 10 * 1024 * 1024
        assert upload(auth(dev), issue, name='ok.log', content=b'a' * ten_mb).status_code == 201
        too_big = upload(auth(dev), issue, name='big.log', content=b'a' * (ten_mb + 1))
        assert too_big.status_code == 400 and 'too large' in str(too_big.json()).lower()

    def test_ATT_06_empty_file_and_missing_file_rejected(self, auth, dev, issue):
        assert upload(auth(dev), issue, name='empty.txt', content=b'').status_code == 400
        assert auth(dev).post(attachments_url(issue), {}, format='multipart').status_code == 400

    def test_ATT_07_path_traversal_in_filename_is_neutralised(self, auth, dev, issue):
        response = upload(auth(dev), issue, name='../../etc/passwd.txt', content=b'x')
        assert response.status_code == 201
        stored = IssueAttachment.objects.get()
        assert stored.original_name == 'passwd.txt'
        assert stored.file.name.startswith(f'attachments/issue_{issue.pk}/') and '..' not in stored.file.name

    def test_ATT_08_content_type_comes_from_the_extension_not_the_client(self, auth, dev, issue):
        upload(auth(dev), issue, name='notes.txt', content=b'hi', content_type='text/html')
        assert IssueAttachment.objects.get().content_type == 'text/plain'

    def test_ATT_09_stored_file_name_is_random(self, auth, dev, issue):
        upload(auth(dev), issue, name='shot.png')
        upload(auth(dev), issue, name='shot.png')
        names = list(IssueAttachment.objects.values_list('file', flat=True))
        assert len(set(names)) == 2 and all('shot' not in n for n in names)

    def test_ATT_10_non_member_gets_404_everywhere(self, auth, dev, dev2, issue):
        created = upload(auth(dev), issue).json()
        client = auth(dev2)
        assert client.get(attachments_url(issue)).status_code == 404
        assert upload(client, issue).status_code == 404
        assert client.get(f"/api/v1/bugs/{issue.pk}/attachments/{created['id']}/download/").status_code == 404
        assert client.delete(f"/api/v1/bugs/{issue.pk}/attachments/{created['id']}/").status_code == 404

    def test_ATT_11_observer_can_download_but_not_upload(self, auth, viewer, dev, issue):
        created = upload(auth(dev), issue).json()
        assert upload(auth(viewer), issue).status_code == 403
        assert auth(viewer).get(f"/api/v1/bugs/{issue.pk}/attachments/{created['id']}/download/").status_code == 200

    def test_ATT_12_delete_rules_and_file_is_removed_from_disk(self, auth, dev, qa, manager, issue):
        mine = upload(auth(dev), issue).json()
        stored = IssueAttachment.objects.get(pk=mine['id'])
        path = stored.file.path
        assert auth(qa).delete(f"/api/v1/bugs/{issue.pk}/attachments/{mine['id']}/").status_code == 403
        assert auth(dev).delete(f"/api/v1/bugs/{issue.pk}/attachments/{mine['id']}/").status_code == 204
        import os
        assert not os.path.exists(path)
        again = upload(auth(dev), issue).json()
        assert auth(manager).delete(f"/api/v1/bugs/{issue.pk}/attachments/{again['id']}/").status_code == 204

    def test_ATT_13_attachment_cannot_be_fetched_through_a_different_issue(self, auth, dev, issue, make_issue, project):
        other = make_issue(project, title='Other')
        created = upload(auth(dev), issue).json()
        assert auth(dev).get(f"/api/v1/bugs/{other.pk}/attachments/{created['id']}/download/").status_code == 404

    def test_ATT_14_anonymous_gets_401(self, client, issue):
        assert client.get(attachments_url(issue)).status_code == 401
        assert upload(client, issue).status_code == 401

    def test_ATT_15_listing_shows_uploader_and_download_link(self, auth, dev, issue):
        upload(auth(dev), issue)
        body = auth(dev).get(attachments_url(issue)).json()
        assert body['count'] == 1
        item = body['results'][0]
        assert item['uploader_detail']['username'] == 'dev' and item['download_url'].endswith('/download/')

    def test_ATT_16_missing_file_on_disk_returns_404_not_500(self, auth, dev, issue):
        created = upload(auth(dev), issue).json()
        import os
        os.remove(IssueAttachment.objects.get(pk=created['id']).file.path)
        assert auth(dev).get(f"/api/v1/bugs/{issue.pk}/attachments/{created['id']}/download/").status_code == 404
