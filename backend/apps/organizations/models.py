from django.db import models

from apps.common.models import TimeStampedModel


class Organization(TimeStampedModel):
    slug = models.SlugField(max_length=80, unique=True)
    name = models.CharField(max_length=180)
    is_active = models.BooleanField(default=True)
    timezone = models.CharField(max_length=64, default="Africa/Cairo")
    locale = models.CharField(max_length=12, default="ar-EG")
    currency = models.CharField(max_length=8, default="EGP")

    class Meta:
        ordering = ("name",)

    def __str__(self) -> str:
        return self.name
