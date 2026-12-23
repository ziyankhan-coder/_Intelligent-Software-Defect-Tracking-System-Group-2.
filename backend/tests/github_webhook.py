import hashlib
import hmac
import re
from typing import Dict, List

ISSUE_REF_PATTERN = re.compile(r"(?:Fixes|Closes|Resolves)?\s*#B-(\d+)", re.IGNORECASE)


def verify_github_signature(payload_body: bytes, signature_header: str, secret: str) -> bool:
    if not signature_header or not secret:
        return False
    if not signature_header.startswith("sha256="):
        return False

    received_sig = signature_header.split("=", 1)[1].strip()
    expected_sig = hmac.new(
        secret.encode("utf-8"),
        payload_body,
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(received_sig, expected_sig)


def parse_commit_for_bug_updates(commits: List[Dict], audit_trail: List[Dict]) -> List[Dict]:
    updated_bugs = []
    for commit in commits:
        message = commit.get("message", "")
        commit_id = commit.get("id", "unknown")
        matches = ISSUE_REF_PATTERN.findall(message)

        for bug_num in matches:
            bug_code = f"B-{bug_num}"
            update_record = {
                "bug_id": bug_code,
                "status": "QA Testing",
                "commit_id": commit_id,
            }
            updated_bugs.append(update_record)
            audit_trail.append(
                {
                    "event": "github_webhook_commit_link",
                    "bug_id": bug_code,
                    "new_status": "QA Testing",
                    "commit_id": commit_id,
                    "message": message,
                }
            )
    return updated_bugs
