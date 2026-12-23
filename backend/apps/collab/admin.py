from django.contrib import admin
from .models import Project, ProjectMembership

class ProjectMembershipInline(admin.TabularInline):
    model = ProjectMembership
    extra = 1
    autocomplete_fields = ('user',)

@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ('name', 'key', 'created_by', 'get_members_count', 'created_at')
    list_filter = ('created_at', 'created_by')
    search_fields = ('name', 'key', 'description')
    inlines = [ProjectMembershipInline]

    def get_members_count(self, obj):
        return obj.members.count()
    get_members_count.short_description = 'Members'

@admin.register(ProjectMembership)
class ProjectMembershipAdmin(admin.ModelAdmin):
    list_display = ('project', 'user', 'role', 'joined_at')
    list_filter = ('role', 'joined_at', 'project')
    search_fields = ('project__name', 'user__username', 'user__email')


# --- Milestone 2 models (Nandhini) -------------------------------------------------
from .models import AuditLog, IssueAttachment, IssueComment, Notification, Release  # noqa: E402


@admin.register(IssueComment)
class IssueCommentAdmin(admin.ModelAdmin):
    list_display = ('id', 'issue', 'author', 'parent', 'is_edited', 'created_at')
    search_fields = ('body', 'author__username', 'issue__title')
    list_filter = ('is_edited', 'created_at')
    raw_id_fields = ('issue', 'author', 'parent')


@admin.register(IssueAttachment)
class IssueAttachmentAdmin(admin.ModelAdmin):
    list_display = ('id', 'original_name', 'issue', 'uploader', 'content_type', 'size', 'created_at')
    search_fields = ('original_name', 'issue__title', 'uploader__username')
    list_filter = ('content_type', 'created_at')
    raw_id_fields = ('issue', 'uploader')


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    """Read-only: the audit trail must not be edited from the admin."""
    list_display = ('created_at', 'issue_ref', 'actor_name', 'action', 'field', 'old_value', 'new_value')
    search_fields = ('issue_ref', 'actor_name', 'field', 'old_value', 'new_value')
    list_filter = ('action', 'field', 'created_at')
    date_hierarchy = 'created_at'

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ('id', 'recipient', 'notification_type', 'message', 'is_read', 'created_at')
    search_fields = ('message', 'recipient__username')
    list_filter = ('notification_type', 'is_read', 'created_at')
    raw_id_fields = ('recipient', 'actor', 'issue')


@admin.register(Release)
class ReleaseAdmin(admin.ModelAdmin):
    list_display = ('project', 'version', 'name', 'status', 'release_date', 'created_by')
    search_fields = ('version', 'name', 'project__name', 'project__key')
    list_filter = ('status', 'project', 'release_date')
    filter_horizontal = ('issues',)
