# Generated for submission attachments and optional text-only/file-only answers.
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("education", "0002_mooc_learning_chat"),
    ]

    operations = [
        migrations.AlterField(
            model_name="submission",
            name="answer",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="submission",
            name="attachment",
            field=models.FileField(blank=True, null=True, upload_to="submissions/%Y/%m/"),
        ),
    ]
