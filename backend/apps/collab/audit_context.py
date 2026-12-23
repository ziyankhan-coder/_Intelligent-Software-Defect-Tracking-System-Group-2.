"""
Tells the audit-trail signals WHO is making a change.

Django signals know nothing about the HTTP request, so a small middleware stores the
current request in a context variable. Django REST Framework copies the authenticated
user onto that same request object after it runs JWT authentication, so reading
`request.user` later (inside a signal) returns the right person. Outside a request
(management commands, shell) there is no actor and entries are logged as "system".
"""

from contextvars import ContextVar

_current_request = ContextVar('bugflow_current_request', default=None)


def get_current_actor():
    request = _current_request.get()
    user = getattr(request, 'user', None) if request is not None else None
    if user is not None and getattr(user, 'is_authenticated', False):
        return user
    return None


class AuditActorMiddleware:
    """Add 'apps.collab.audit_context.AuditActorMiddleware' to MIDDLEWARE (after AuthenticationMiddleware)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        token = _current_request.set(request)
        try:
            return self.get_response(request)
        finally:
            _current_request.reset(token)
