import hashlib
import hmac
import json

from github_webhook import parse_commit_for_bug_updates, verify_github_signature


def test_hmac_signature_verification():
    secret = "bugflow-webhook-secret"
    payload = json.dumps({"ref": "refs/heads/main", "commits": []}).encode("utf-8")
    valid_sig = "sha256=" + hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()

    assert verify_github_signature(payload, valid_sig, secret) is True
    assert verify_github_signature(payload, "sha256=invalid", secret) is False
    assert verify_github_signature(payload, "", secret) is False


def test_regex_commit_parser_updates_status_and_audit_trail():
    audit_trail = []
    commits = [
        {"id": "c101", "message": "Fix login validation Fixes #B-102"},
        {"id": "c102", "message": "Minor typo cleanup"},
    ]

    updates = parse_commit_for_bug_updates(commits, audit_trail)

    assert len(updates) == 1
    assert updates[0]["bug_id"] == "B-102"
    assert updates[0]["status"] == "QA Testing"
    assert len(audit_trail) == 1
    assert audit_trail[0]["event"] == "github_webhook_commit_link"
    assert audit_trail[0]["bug_id"] == "B-102"
