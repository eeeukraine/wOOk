# Generated for the MOOC learning experience: modules, lessons, progress, chat and certificates.
import django.db.models.deletion
import django.utils.timezone
import uuid
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("education", "0001_initial")]

    operations = [
        migrations.AddField("user", "headline", models.CharField(blank=True, max_length=180)),
        migrations.AddField("user", "bio", models.TextField(blank=True)),
        migrations.AddField("course", "subtitle", models.CharField(blank=True, max_length=240)),
        migrations.AddField("course", "category", models.CharField(default="Программирование", max_length=80)),
        migrations.AddField("course", "level", models.CharField(choices=[("beginner", "Начальный"), ("intermediate", "Средний"), ("advanced", "Продвинутый")], default="beginner", max_length=20)),
        migrations.AddField("course", "duration_hours", models.PositiveSmallIntegerField(default=12)),
        migrations.AddField("course", "language", models.CharField(default="Русский", max_length=30)),
        migrations.AddField("course", "outcomes", models.JSONField(blank=True, default=list)),
        migrations.AddField("course", "accent", models.CharField(default="violet", max_length=24)),
        migrations.AddField("course", "is_featured", models.BooleanField(default=False)),
        migrations.AddField("course", "updated_at", models.DateTimeField(auto_now=True)),
        migrations.AddField("assignment", "answer_type", models.CharField(choices=[("single", "Один вариант"), ("multiple", "Несколько вариантов"), ("numeric", "Числовой ответ"), ("text", "Текстовый ответ"), ("code", "Задача с кодом"), ("manual", "Проверка преподавателем")], default="manual", max_length=20)),
        migrations.AddField("assignment", "options", models.JSONField(blank=True, default=list)),
        migrations.AddField("assignment", "correct_answer", models.JSONField(blank=True, default=list)),
        migrations.AddField("assignment", "explanation", models.TextField(blank=True)),
        migrations.AddField("assignment", "points", models.PositiveSmallIntegerField(default=100)),
        migrations.AddField("assignment", "order", models.PositiveSmallIntegerField(default=1)),
        migrations.RemoveConstraint("submission", "unique_assignment_submission"),
        migrations.AddField("submission", "auto_is_correct", models.BooleanField(blank=True, null=True)),
        migrations.AddField("submission", "attempt_number", models.PositiveSmallIntegerField(default=1)),
        migrations.CreateModel(
            name="CourseModule",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=200)),
                ("description", models.TextField(blank=True)),
                ("order", models.PositiveSmallIntegerField(default=1)),
                ("course", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="modules", to="education.course")),
            ],
            options={"ordering": ["order", "id"]},
        ),
        migrations.AddConstraint("coursemodule", models.UniqueConstraint(fields=("course", "order"), name="unique_module_order_per_course")),
        migrations.CreateModel(
            name="Lesson",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=200)),
                ("kind", models.CharField(choices=[("article", "Текстовый урок"), ("video", "Видеолекция"), ("practice", "Практика"), ("resource", "Материалы")], default="article", max_length=20)),
                ("content", models.TextField(blank=True)),
                ("video_url", models.URLField(blank=True)),
                ("duration_minutes", models.PositiveSmallIntegerField(default=8)),
                ("order", models.PositiveSmallIntegerField(default=1)),
                ("is_preview", models.BooleanField(default=False)),
                ("module", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="lessons", to="education.coursemodule")),
            ],
            options={"ordering": ["order", "id"]},
        ),
        migrations.AddConstraint("lesson", models.UniqueConstraint(fields=("module", "order"), name="unique_lesson_order_per_module")),
        migrations.AddField("assignment", "module", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="assignments", to="education.coursemodule")),
        migrations.AddField("assignment", "lesson", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="assignments", to="education.lesson")),
        migrations.CreateModel(
            name="LessonProgress",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("is_completed", models.BooleanField(default=False)),
                ("completed_at", models.DateTimeField(blank=True, null=True)),
                ("lesson", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="progress_records", to="education.lesson")),
                ("student", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="lesson_progress", to="education.user")),
            ],
        ),
        migrations.AddConstraint("lessonprogress", models.UniqueConstraint(fields=("student", "lesson"), name="unique_student_lesson_progress")),
        migrations.CreateModel(
            name="ChatConversation",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("course", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="conversations", to="education.course")),
                ("student", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="student_conversations", to="education.user")),
                ("teacher", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="teacher_conversations", to="education.user")),
            ],
            options={"ordering": ["-updated_at"]},
        ),
        migrations.AddConstraint("chatconversation", models.UniqueConstraint(fields=("course", "student"), name="unique_course_student_conversation")),
        migrations.CreateModel(
            name="ChatMessage",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("body", models.TextField()),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("is_read", models.BooleanField(default=False)),
                ("conversation", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="messages", to="education.chatconversation")),
                ("sender", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="chat_messages", to="education.user")),
            ],
            options={"ordering": ["created_at", "id"]},
        ),
        migrations.CreateModel(
            name="Certificate",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("code", models.UUIDField(default=uuid.uuid4, editable=False, unique=True)),
                ("issued_at", models.DateTimeField(default=django.utils.timezone.now)),
                ("course", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="certificates", to="education.course")),
                ("student", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="certificates", to="education.user")),
            ],
            options={"ordering": ["-issued_at"]},
        ),
        migrations.AddConstraint("certificate", models.UniqueConstraint(fields=("student", "course"), name="unique_student_course_certificate")),
        migrations.AlterModelOptions(name="course", options={"ordering": ["-is_featured", "-created_at"]}),
        migrations.AlterModelOptions(name="assignment", options={"ordering": ["due_date", "order", "-created_at"]}),
        migrations.AlterModelOptions(name="submission", options={"ordering": ["-submitted_at", "-id"]}),
    ]
