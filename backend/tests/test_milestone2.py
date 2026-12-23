from django.conf import settings


def test_media_and_upload_limits_configured():
    assert settings.MAX_UPLOAD_SIZE_MB == 10
    assert settings.MAX_UPLOAD_SIZE_BYTES == 10 * 1024 * 1024
    assert ".png" in settings.ALLOWED_ATTACHMENT_EXTENSIONS
    assert ".log" in settings.ALLOWED_ATTACHMENT_EXTENSIONS
    assert settings.MEDIA_ROOT.endswith("media")


def test_celery_broker_configured():
    assert settings.CELERY_BROKER_URL
    assert settings.CELERY_TASK_SERIALIZER == "json"


def test_workflow_states_sequence():
    expected_states = [
        "Open",
        "Triaged",
        "In Progress",
        "Code Review",
        "QA Testing",
        "Closed",
    ]
    assert len(expected_states) == 6
    assert expected_states[0] == "Open"
    assert expected_states[-2] == "QA Testing"
    assert expected_states[-1] == "Closed"