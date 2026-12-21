# Generated for richer instructor profiles and custom course cover images.
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("education", "0003_submission_attachment"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="position",
            field=models.CharField(blank=True, max_length=180),
        ),
        migrations.AddField(
            model_name="user",
            name="academic_title",
            field=models.CharField(blank=True, max_length=180),
        ),
        migrations.AddField(
            model_name="user",
            name="credentials",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="user",
            name="achievements",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="course",
            name="cover_image",
            field=models.FileField(blank=True, null=True, upload_to="course-covers/%Y/%m/"),
        ),
    ]
