from django.contrib.auth.password_validation import validate_password
from pathlib import Path
import json
from rest_framework import serializers
from .models import (
    User, Course, CourseModule, Lesson, LessonProgress, Assignment, Submission,
    ChatConversation, ChatMessage, Certificate, CourseReview,
)


class UserSerializer(serializers.ModelSerializer):
    display_name = serializers.CharField(read_only=True)
    role_label = serializers.CharField(source="get_role_display", read_only=True)

    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "middle_name", "headline", "position", "academic_title", "credentials", "achievements", "bio", "role", "role_label", "display_name", "is_active"]
        read_only_fields = ["id", "username", "email", "role", "role_label", "display_name", "is_active"]


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, validators=[validate_password])
    password_confirm = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ["username", "email", "first_name", "last_name", "password", "password_confirm"]

    def validate(self, attrs):
        if attrs["password"] != attrs.pop("password_confirm"):
            raise serializers.ValidationError({"password_confirm": "Пароли не совпадают."})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data, role=User.Role.STUDENT)
        user.set_password(password)
        user.save()
        return user


class AdminUserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, validators=[validate_password])

    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "middle_name", "headline", "position", "academic_title", "credentials", "achievements", "bio", "role", "is_active", "password", "display_name"]
        read_only_fields = ["id", "display_name"]

    def create(self, validated_data):
        password = validated_data.pop("password", None)
        if not password:
            raise serializers.ValidationError({"password": "Укажи временный пароль для нового пользователя."})
        user = User(**validated_data)
        user.is_staff = user.role == User.Role.ADMIN
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.is_staff = instance.role == User.Role.ADMIN
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class CourseSerializer(serializers.ModelSerializer):
    teacher_name = serializers.SerializerMethodField()
    teacher_profile = serializers.SerializerMethodField()
    cover_image = serializers.FileField(required=False, allow_null=True)
    enrolled_count = serializers.IntegerField(read_only=True)
    modules_count = serializers.IntegerField(read_only=True)
    lessons_count = serializers.IntegerField(read_only=True)
    rating_average = serializers.FloatField(read_only=True, allow_null=True)
    rating_count = serializers.IntegerField(read_only=True)
    rating_score = serializers.FloatField(read_only=True)
    is_enrolled = serializers.SerializerMethodField()
    progress_percent = serializers.SerializerMethodField()
    teacher = serializers.PrimaryKeyRelatedField(queryset=User.objects.filter(role=User.Role.TEACHER, is_active=True), required=False, allow_null=True)

    class Meta:
        model = Course
        fields = ["id", "title", "code", "subtitle", "description", "category", "level", "duration_hours", "language", "outcomes", "accent", "cover_image", "is_featured", "teacher", "teacher_name", "teacher_profile", "created_at", "updated_at", "is_active", "enrolled_count", "modules_count", "lessons_count", "rating_average", "rating_count", "rating_score", "is_enrolled", "progress_percent"]
        read_only_fields = ["created_at", "updated_at", "is_active"]

    def get_teacher_name(self, obj):
        return obj.teacher.display_name if obj.teacher_id else "Команда курса"

    def validate_outcomes(self, value):
        # Multipart form uploads send JSON fields as strings; normalize them to a list.
        if isinstance(value, str):
            try:
                value = json.loads(value)
            except (TypeError, ValueError):
                value = [line.strip() for line in value.splitlines() if line.strip()]
        if not isinstance(value, list) or not all(isinstance(item, str) for item in value):
            raise serializers.ValidationError("Результаты обучения должны быть списком текстовых пунктов.")
        return value

    def get_teacher_profile(self, obj):
        teacher = obj.teacher
        if not teacher:
            return None
        return {
            "id": teacher.id,
            "name": teacher.display_name,
            "headline": teacher.headline,
            "position": teacher.position,
            "academic_title": teacher.academic_title,
            "bio": teacher.bio,
            "credentials": teacher.credentials or [],
            "achievements": teacher.achievements or [],
        }

    def validate_cover_image(self, value):
        if value is None:
            return value
        if value.size > 5 * 1024 * 1024:
            raise serializers.ValidationError("Обложка не должна превышать 5 МБ.")
        suffix = Path(value.name).suffix.lower()
        if suffix not in {".jpg", ".jpeg", ".png", ".webp"}:
            raise serializers.ValidationError("Используйте изображение JPG, PNG или WebP.")
        return value

    def get_is_enrolled(self, obj):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and obj.enrollments.filter(student=request.user).exists())

    def get_progress_percent(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated or request.user.role != User.Role.STUDENT:
            return 0
        lesson_ids = Lesson.objects.filter(module__course=obj).values_list("id", flat=True)
        total = lesson_ids.count()
        if not total:
            return 0
        completed = LessonProgress.objects.filter(student=request.user, lesson_id__in=lesson_ids, is_completed=True).count()
        return round(completed * 100 / total)


class LessonSerializer(serializers.ModelSerializer):
    is_completed = serializers.SerializerMethodField()
    course_id = serializers.IntegerField(source="module.course_id", read_only=True)
    course_title = serializers.CharField(source="module.course.title", read_only=True)
    course_category = serializers.CharField(source="module.course.category", read_only=True)
    module_title = serializers.CharField(source="module.title", read_only=True)

    class Meta:
        model = Lesson
        fields = ["id", "module", "module_title", "course_id", "course_title", "course_category", "title", "kind", "content", "video_url", "duration_minutes", "order", "is_preview", "is_completed"]

    def get_is_completed(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated or request.user.role != User.Role.STUDENT:
            return False
        return LessonProgress.objects.filter(student=request.user, lesson=obj, is_completed=True).exists()


class CourseModuleSerializer(serializers.ModelSerializer):
    lessons = LessonSerializer(many=True, read_only=True)
    lessons_count = serializers.SerializerMethodField()

    class Meta:
        model = CourseModule
        fields = ["id", "course", "title", "description", "order", "lessons", "lessons_count"]

    def get_lessons_count(self, obj):
        return obj.lessons.count()


class AssignmentSerializer(serializers.ModelSerializer):
    course_title = serializers.CharField(source="course.title", read_only=True)
    course_code = serializers.CharField(source="course.code", read_only=True)
    module_title = serializers.CharField(source="module.title", read_only=True, allow_null=True)
    pending_count = serializers.IntegerField(read_only=True)
    reviewed_count = serializers.IntegerField(read_only=True)
    submission_count = serializers.IntegerField(read_only=True)
    my_submission = serializers.SerializerMethodField()
    correct_answer = serializers.JSONField(write_only=True, required=False)

    class Meta:
        model = Assignment
        fields = ["id", "course", "module", "lesson", "course_title", "course_code", "module_title", "title", "description", "answer_type", "options", "correct_answer", "explanation", "points", "order", "due_date", "created_at", "submission_count", "pending_count", "reviewed_count", "my_submission"]
        read_only_fields = ["created_at"]

    def validate(self, attrs):
        course = attrs.get("course", getattr(self.instance, "course", None))
        module = attrs.get("module", getattr(self.instance, "module", None))
        lesson = attrs.get("lesson", getattr(self.instance, "lesson", None))
        if module and course and module.course_id != course.id:
            raise serializers.ValidationError({"module": "Модуль должен относиться к выбранному курсу."})
        if lesson and course and lesson.module.course_id != course.id:
            raise serializers.ValidationError({"lesson": "Урок должен относиться к выбранному курсу."})
        if lesson and module and lesson.module_id != module.id:
            raise serializers.ValidationError({"lesson": "Урок должен относиться к выбранному модулю."})
        return attrs

    def get_my_submission(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated or request.user.role != User.Role.STUDENT:
            return None
        submission = obj.submissions.filter(student=request.user).first()
        if not submission:
            return None
        return {
            "id": submission.id,
            "submitted_at": submission.submitted_at,
            "grade": submission.grade,
            "feedback": submission.feedback,
            "answer": submission.answer,
            "attachment": request.build_absolute_uri(submission.attachment.url) if submission.attachment else None,
            "auto_is_correct": submission.auto_is_correct,
            "attempt_number": submission.attempt_number,
        }

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        if request and request.user.is_authenticated and request.user.role in (User.Role.ADMIN, User.Role.TEACHER):
            data["correct_answer"] = instance.correct_answer
        return data


class SubmissionSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.display_name", read_only=True)
    student_username = serializers.CharField(source="student.username", read_only=True)
    assignment_title = serializers.CharField(source="assignment.title", read_only=True)
    course_title = serializers.CharField(source="assignment.course.title", read_only=True)
    answer_type = serializers.CharField(source="assignment.answer_type", read_only=True)
    assignment_module_title = serializers.CharField(source="assignment.module.title", read_only=True, allow_null=True)
    assignment_course_id = serializers.IntegerField(source="assignment.course_id", read_only=True)
    assignment_module_id = serializers.IntegerField(source="assignment.module_id", read_only=True, allow_null=True)

    class Meta:
        model = Submission
        fields = ["id", "assignment", "assignment_title", "course_title", "assignment_course_id", "assignment_module_id", "assignment_module_title", "student", "student_name", "student_username", "answer", "attachment", "submitted_at", "grade", "feedback", "auto_is_correct", "attempt_number", "answer_type"]
        read_only_fields = ["student", "submitted_at", "assignment_title", "course_title", "student_name", "student_username", "auto_is_correct", "attempt_number", "answer_type"]
        extra_kwargs = {
            "grade": {"required": False, "allow_null": True, "min_value": 0, "max_value": 100},
            "feedback": {"required": False},
            "answer": {"required": False, "allow_blank": True},
            "attachment": {"required": False, "allow_null": True},
        }

    def validate_attachment(self, value):
        if value is None:
            return value
        if value.size > 15 * 1024 * 1024:
            raise serializers.ValidationError("Максимальный размер файла — 15 МБ.")
        allowed = {".pdf", ".doc", ".docx", ".txt", ".zip", ".png", ".jpg", ".jpeg", ".odt", ".xlsx", ".pptx"}
        suffix = Path(value.name).suffix.lower()
        if suffix not in allowed:
            raise serializers.ValidationError("Формат файла не поддерживается. Прикрепите PDF, DOCX, TXT, ZIP, изображение или офисный документ.")
        return value


class CourseReviewSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.display_name", read_only=True)
    is_mine = serializers.SerializerMethodField()

    class Meta:
        model = CourseReview
        fields = ["id", "course", "student", "student_name", "rating", "body", "created_at", "updated_at", "is_mine"]
        read_only_fields = ["student", "created_at", "updated_at", "student_name", "is_mine"]

    def validate_rating(self, value):
        if value < 1 or value > 5:
            raise serializers.ValidationError("Оценка должна быть от 1 до 5 звёзд.")
        return value

    def validate_body(self, value):
        value = value.strip()
        if len(value) < 10:
            raise serializers.ValidationError("Отзыв должен содержать не менее 10 символов.")
        if len(value) > 2500:
            raise serializers.ValidationError("Отзыв не должен превышать 2500 символов.")
        return value

    def get_is_mine(self, obj):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and obj.student_id == request.user.id)


class ChatMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source="sender.display_name", read_only=True)

    class Meta:
        model = ChatMessage
        fields = ["id", "conversation", "sender", "sender_name", "body", "created_at", "is_read"]
        read_only_fields = ["id", "conversation", "sender", "sender_name", "created_at", "is_read"]


class ChatConversationSerializer(serializers.ModelSerializer):
    course_title = serializers.CharField(source="course.title", read_only=True)
    student_name = serializers.CharField(source="student.display_name", read_only=True)
    teacher_name = serializers.CharField(source="teacher.display_name", read_only=True)
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()

    class Meta:
        model = ChatConversation
        fields = ["id", "course", "course_title", "student", "student_name", "teacher", "teacher_name", "created_at", "updated_at", "last_message", "unread_count"]
        read_only_fields = fields

    def get_last_message(self, obj):
        message = obj.messages.select_related("sender").last()
        if not message:
            return None
        return {"body": message.body, "sender_name": message.sender.display_name, "created_at": message.created_at}

    def get_unread_count(self, obj):
        request = self.context.get("request")
        if not request:
            return 0
        return obj.messages.exclude(sender=request.user).filter(is_read=False).count()


class CertificateSerializer(serializers.ModelSerializer):
    course_title = serializers.CharField(source="course.title", read_only=True)
    student_name = serializers.CharField(source="student.display_name", read_only=True)

    class Meta:
        model = Certificate
        fields = ["id", "code", "issued_at", "course", "course_title", "student_name"]
        read_only_fields = fields
