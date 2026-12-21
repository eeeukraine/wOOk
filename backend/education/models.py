from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone
import uuid


class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = "admin", "Администратор"
        TEACHER = "teacher", "Преподаватель"
        STUDENT = "student", "Студент"

    role = models.CharField(max_length=20, choices=Role.choices, default=Role.STUDENT)
    middle_name = models.CharField(max_length=150, blank=True)
    headline = models.CharField(max_length=180, blank=True)
    position = models.CharField(max_length=180, blank=True)
    academic_title = models.CharField(max_length=180, blank=True)
    credentials = models.JSONField(default=list, blank=True)
    achievements = models.JSONField(default=list, blank=True)
    bio = models.TextField(blank=True)

    def save(self, *args, **kwargs):
        if self.is_superuser:
            self.role = self.Role.ADMIN
        super().save(*args, **kwargs)

    @property
    def display_name(self):
        full = " ".join(part for part in [self.first_name, self.last_name, self.middle_name] if part)
        return full or self.username

    def __str__(self):
        return f"{self.display_name} ({self.get_role_display()})"


class Course(models.Model):
    class Level(models.TextChoices):
        BEGINNER = "beginner", "Начальный"
        INTERMEDIATE = "intermediate", "Средний"
        ADVANCED = "advanced", "Продвинутый"

    title = models.CharField(max_length=200)
    code = models.CharField(max_length=30, unique=True)
    subtitle = models.CharField(max_length=240, blank=True)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=80, default="Программирование")
    level = models.CharField(max_length=20, choices=Level.choices, default=Level.BEGINNER)
    duration_hours = models.PositiveSmallIntegerField(default=12)
    language = models.CharField(max_length=30, default="Русский")
    outcomes = models.JSONField(default=list, blank=True)
    accent = models.CharField(max_length=24, default="violet")
    cover_image = models.FileField(upload_to="course-covers/%Y/%m/", null=True, blank=True)
    is_featured = models.BooleanField(default=False)
    teacher = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="teaching_courses")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["-is_featured", "-created_at"]

    def __str__(self):
        return f"{self.code} — {self.title}"


class Enrollment(models.Model):
    student = models.ForeignKey(User, on_delete=models.CASCADE, related_name="enrollments")
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="enrollments")
    enrolled_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["student", "course"], name="unique_course_enrollment")]
        ordering = ["-enrolled_at"]

    def __str__(self):
        return f"{self.student} → {self.course}"


class CourseModule(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="modules")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    order = models.PositiveSmallIntegerField(default=1)

    class Meta:
        ordering = ["order", "id"]
        constraints = [models.UniqueConstraint(fields=["course", "order"], name="unique_module_order_per_course")]

    def __str__(self):
        return f"{self.course.code} / {self.title}"


class Lesson(models.Model):
    class Kind(models.TextChoices):
        ARTICLE = "article", "Текстовый урок"
        VIDEO = "video", "Видеолекция"
        PRACTICE = "practice", "Практика"
        RESOURCE = "resource", "Материалы"

    module = models.ForeignKey(CourseModule, on_delete=models.CASCADE, related_name="lessons")
    title = models.CharField(max_length=200)
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.ARTICLE)
    content = models.TextField(blank=True)
    video_url = models.URLField(blank=True)
    duration_minutes = models.PositiveSmallIntegerField(default=8)
    order = models.PositiveSmallIntegerField(default=1)
    is_preview = models.BooleanField(default=False)

    class Meta:
        ordering = ["order", "id"]
        constraints = [models.UniqueConstraint(fields=["module", "order"], name="unique_lesson_order_per_module")]

    def __str__(self):
        return f"{self.module.title} / {self.title}"


class LessonProgress(models.Model):
    student = models.ForeignKey(User, on_delete=models.CASCADE, related_name="lesson_progress")
    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, related_name="progress_records")
    is_completed = models.BooleanField(default=False)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["student", "lesson"], name="unique_student_lesson_progress")]

    def save(self, *args, **kwargs):
        if self.is_completed and not self.completed_at:
            self.completed_at = timezone.now()
        if not self.is_completed:
            self.completed_at = None
        super().save(*args, **kwargs)


class Assignment(models.Model):
    class AnswerType(models.TextChoices):
        SINGLE = "single", "Один вариант"
        MULTIPLE = "multiple", "Несколько вариантов"
        NUMERIC = "numeric", "Числовой ответ"
        TEXT = "text", "Текстовый ответ"
        CODE = "code", "Задача с кодом"
        MANUAL = "manual", "Проверка преподавателем"

    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="assignments")
    module = models.ForeignKey(CourseModule, on_delete=models.SET_NULL, null=True, blank=True, related_name="assignments")
    lesson = models.ForeignKey(Lesson, on_delete=models.SET_NULL, null=True, blank=True, related_name="assignments")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    answer_type = models.CharField(max_length=20, choices=AnswerType.choices, default=AnswerType.MANUAL)
    options = models.JSONField(default=list, blank=True)
    correct_answer = models.JSONField(default=list, blank=True)
    explanation = models.TextField(blank=True)
    points = models.PositiveSmallIntegerField(default=100)
    order = models.PositiveSmallIntegerField(default=1)
    due_date = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["due_date", "order", "-created_at"]

    def __str__(self):
        return f"{self.course.code}: {self.title}"


class Submission(models.Model):
    assignment = models.ForeignKey(Assignment, on_delete=models.CASCADE, related_name="submissions")
    student = models.ForeignKey(User, on_delete=models.CASCADE, related_name="submissions")
    answer = models.TextField(blank=True)
    attachment = models.FileField(upload_to="submissions/%Y/%m/", null=True, blank=True)
    submitted_at = models.DateTimeField(auto_now_add=True)
    grade = models.PositiveSmallIntegerField(null=True, blank=True)
    feedback = models.TextField(blank=True)
    auto_is_correct = models.BooleanField(null=True, blank=True)
    attempt_number = models.PositiveSmallIntegerField(default=1)

    class Meta:
        ordering = ["-submitted_at", "-id"]

    def __str__(self):
        return f"{self.student} — {self.assignment}"


class CourseReview(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="reviews")
    student = models.ForeignKey(User, on_delete=models.CASCADE, related_name="course_reviews")
    rating = models.PositiveSmallIntegerField()
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(fields=["course", "student"], name="unique_course_student_review"),
        ]

    def __str__(self):
        return f"{self.student} — {self.course} ({self.rating}/5)"


class ChatConversation(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="conversations")
    student = models.ForeignKey(User, on_delete=models.CASCADE, related_name="student_conversations")
    teacher = models.ForeignKey(User, on_delete=models.CASCADE, related_name="teacher_conversations")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        constraints = [models.UniqueConstraint(fields=["course", "student"], name="unique_course_student_conversation")]

    def __str__(self):
        return f"{self.course.code}: {self.student} ↔ {self.teacher}"


class ChatMessage(models.Model):
    conversation = models.ForeignKey(ChatConversation, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(User, on_delete=models.CASCADE, related_name="chat_messages")
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    is_read = models.BooleanField(default=False)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"{self.sender}: {self.body[:40]}"


class Certificate(models.Model):
    student = models.ForeignKey(User, on_delete=models.CASCADE, related_name="certificates")
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="certificates")
    code = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    issued_at = models.DateTimeField(default=timezone.now)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["student", "course"], name="unique_student_course_certificate")]
        ordering = ["-issued_at"]

    def __str__(self):
        return f"{self.course.title} — {self.student.display_name}"
