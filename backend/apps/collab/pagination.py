from rest_framework.pagination import PageNumberPagination


class CollabPagination(PageNumberPagination):
    """Larger pages for comment / history / notification lists (default 20, max 100)."""
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 100
