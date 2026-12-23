"""
Contract checks (CTR-xx): every URL the frontend API module and the Postman collection use must exist in Django.
A typo in a path now fails CI instead of the live demo.
"""

import json
import re
from pathlib import Path

import pytest
from django.urls import Resolver404, resolve

REPO = Path(__file__).resolve().parents[4]
JS_FILES = ['frontend/src/api/collabApi.js', 'frontend/src/api/issues.js']
POSTMAN = REPO / 'docs/postman/BugFlow_API_Collection.json'
CALL = re.compile(r"api\.(get|post|patch|put|delete)\(\s*(?:`([^`]+)`|'([^']+)')")


def check(method, path):
    path = re.sub(r'\$\{[^}]+\}', '1', path)
    path = re.sub(r'\{\{[^}]+\}\}', '1', path).split('?')[0]
    full = '/api/v1/' + path.lstrip('/')
    try:
        match = resolve(full)
    except Resolver404:
        pytest.fail(f'{method.upper()} {full} does not exist in the Django URL table')
    cls = getattr(match.func, 'cls', None)
    if cls is not None:
        assert hasattr(cls, method.lower()), f'{full} does not accept {method.upper()}'


def js_calls(relative):
    text = (REPO / relative).read_text(encoding='utf-8')
    return [(m.group(1), m.group(2) or m.group(3)) for m in CALL.finditer(text)]


@pytest.mark.parametrize('relative', JS_FILES)
def test_CTR_01_frontend_api_paths_exist_in_the_backend(relative):
    if not (REPO / relative).exists():
        pytest.skip('frontend not present in this checkout')
    calls = js_calls(relative)
    assert calls, 'no api calls found - the pattern needs updating'
    for method, path in calls:
        check(method, path)


def test_CTR_02_collab_api_covers_every_milestone2_endpoint_family():
    paths = ' '.join(p for _, p in js_calls('frontend/src/api/collabApi.js'))
    for part in ('comments', 'attachments', 'history', 'merge', 'notifications', 'releases', 'readiness',
                 'analytics/export/csv', 'analytics/report/pdf'):
        assert part in paths, f'collabApi.js has no call for {part}'


def _postman_requests(items):
    for item in items:
        if 'item' in item:
            yield from _postman_requests(item['item'])
        else:
            yield item


def test_CTR_03_every_postman_request_hits_a_real_endpoint():
    requests = [r for r in _postman_requests(json.loads(POSTMAN.read_text(encoding='utf-8'))['item'])
                if 'PENDING' not in r['name']]
    assert len(requests) > 50
    for item in requests:
        request = item['request']
        raw = request['url']['raw'] if isinstance(request['url'], dict) else request['url']
        raw = raw.replace('{{base_url}}', '')
        check(request['method'], raw)


def test_CTR_04_postman_path_arrays_match_raw_urls():
    """Postman uses the structured path when sending: it must agree with the raw string."""
    for item in _postman_requests(json.loads(POSTMAN.read_text(encoding='utf-8'))['item']):
        url = item['request']['url']
        if isinstance(url, dict) and 'path' in url:
            from_raw = [p for p in url['raw'].replace('{{base_url}}', '').split('?')[0].strip('/').split('/') if p != '']
            from_path = [p for p in url['path'] if p != '']
            assert from_raw == from_path, f'{item["name"]}: raw {from_raw} != path {from_path}'
