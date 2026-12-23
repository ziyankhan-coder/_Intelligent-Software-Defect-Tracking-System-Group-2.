import os

from celery import Celery


os.environ.setdefault("DJANGO_SETTINGS_MODULE", "bugflow.settings")

app = Celery("bugflow")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()
