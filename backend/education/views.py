from decimal import Decimal, InvalidOperation

from django.db import connection, transaction
from django.db.models import Avg, Case, Count, ExpressionWrapper, F, FloatField, Q, OuterRef, Subquery, Value, When
from django.utils import timezone
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    User, Course, Enrollment, CourseModule, Lesson, LessonProgress,
    Assignment, Submission, ChatConversation, ChatMessage, Certificate, CourseReview,
)
from .permissions import IsPlatformAdmin
from .serializers import (
    UserSerializer, RegisterSerializer, AdminUserSerializer, CourseSerializer,
    CourseModuleSerializer, LessonSerializer, AssignmentSerializer,
    SubmissionSerializer, ChatConversationSerializer, ChatMessageSerializer, CourseReviewSerializer,
    CertificateSerializer,
)


def can_manage_course(user, course):
    if not user or not user.is_authenticated:
        return False
    return user.role == User.Role.TEACHER and course.teacher_id == user.id


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]


class MeView(APIView):
    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        allowed = {"first_name", "last_name", "middle_name", "headline", "position", "academic_title", "credentials", "achievements", "bio"}
        if set(request.data.keys()) - allowed:
            raise ValidationError("Можно изменять только данные собственного профиля.")
        serializer = UserSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class HealthView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
            return Response({"status": "ok", "database": "connected"})
        except Exception:
            return Response({"status": "error", "database": "unavailable"}, status=status.HTTP_503_SERVICE_UNAVAILABLE)


class DashboardView(APIView):
    def get(self, request):
        user = request.user
        if user.role == User.Role.STUDENT:
            course_ids = Enrollment.objects.filter(student=user).values_list("course_id", flat=True)
            courses = Course.objects.filter(id__in=course_ids, is_active=True)
            assignments = Assignment.objects.filter(course_id__in=course_ids)
        elif user.role == User.Role.TEACHER:
            courses = Course.objects.filter(teacher=user, is_active=True)
            assignments = Assignment.objects.filter(course__teacher=user)
        else:
            courses = Course.objects.filter(is_active=True)
            assignments = Assignment.objects.all()

        upcoming = assignments.filter(Q(due_date__isnull=True) | Q(due_date__gte=timezone.now())).select_related("course").annotate(submission_count=Count("submissions")).order_by("due_date", "-created_at")[:6]
        enrolled_students = Enrollment.objects.filter(course__in=courses).values("student_id").distinct().count()
        pending = Submission.objects.filter(assignment__in=assignments, grade__isnull=True).count()
        stats = {
            "courses": courses.count(),
            "assignments": assignments.count(),
            "students": enrolled_students,
            "pending_submissions": pending,
        }
        if user.role == User.Role.ADMIN:
            stats.update({"users": User.objects.filter(is_active=True).count(), "teachers": User.objects.filter(role=User.Role.TEACHER, is_active=True).count(), "total_submissions": Submission.objects.count()})
        if user.role == User.Role.TEACHER:
            stats["my_students"] = enrolled_students
        if user.role == User.Role.STUDENT:
            student_submissions = Submission.objects.filter(student=user)
            stats["submitted"] = student_submissions.count()
            stats["graded"] = student_submissions.filter(grade__isnull=False).count()
            stats["completed_lessons"] = LessonProgress.objects.filter(student=user, is_completed=True).count()
            stats["certificates"] = Certificate.objects.filter(student=user).count()
        course_qs = courses.annotate(
            enrolled_count=Count("enrollments", distinct=True),
            modules_count=Count("modules", distinct=True),
            lessons_count=Count("modules__lessons", distinct=True),
        ).select_related("teacher")[:6]
        return Response({
            "role": user.role,
            "stats": stats,
            "courses": CourseSerializer(course_qs, many=True, context={"request": request}).data,
            "upcoming_assignments": AssignmentSerializer(upcoming, many=True, context={"request": request}).data,
        })


class UserViewSet(viewsets.ModelViewSet):
    serializer_class = AdminUserSerializer
    queryset = User.objects.all().order_by("role", "last_name", "first_name", "username")

    def get_permissions(self):
        return [IsPlatformAdmin()]

    def perform_update(self, serializer):
        target = self.get_object()
        next_role = serializer.validated_data.get("role", target.role)
        next_active = serializer.validated_data.get("is_active", target.is_active)
        if target.pk == self.request.user.pk and (next_role != User.Role.ADMIN or not next_active):
            raise ValidationError("Нельзя отключить или понизить роль собственной учётной записи.")
        serializer.save()

    def get_queryset(self):
        return super().get_queryset().exclude(is_superuser=True)

    def perform_destroy(self, instance):
        if instance.pk == self.request.user.pk:
            raise ValidationError("Нельзя отключить собственную учётную запись.")
        instance.is_active = False
        instance.save(update_fields=["is_active"])


class CourseViewSet(viewsets.ModelViewSet):
    serializer_class = CourseSerializer

    def get_permissions(self):
        # Каталог, карточка курса и открытая программа доступны без входа.
        if self.request.method in permissions.SAFE_METHODS and self.action in ("list", "retrieve", "curriculum"):
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        role = getattr(user, "role", None)
        # A Bayesian-style score prevents a course with one 5-star review from
        # outranking a course with a large, consistently strong review history.
        # The neutral prior is 4.0 with the weight of 20 hypothetical reviews.
        prior_mean = 4.0
        prior_weight = 20
        qs = Course.objects.select_related("teacher").annotate(
            enrolled_count=Count("enrollments", distinct=True),
            modules_count=Count("modules", distinct=True),
            lessons_count=Count("modules__lessons", distinct=True),
            rating_average=Avg("reviews__rating"),
            rating_count=Count("reviews", distinct=True),
        ).annotate(
            rating_score=Case(
                When(
                    rating_count__gt=0,
                    then=ExpressionWrapper(
                        (F("rating_count") * F("rating_average") + Value(prior_weight * prior_mean))
                        / (F("rating_count") + Value(prior_weight)),
                        output_field=FloatField(),
                    ),
                ),
                default=Value(0.0),
                output_field=FloatField(),
            )
        )
        include_inactive = self.request.query_params.get("include_inactive") == "1" and role == User.Role.ADMIN
        if not include_inactive:
            qs = qs.filter(is_active=True)
        if role == User.Role.TEACHER and self.request.query_params.get("mine") == "1":
            qs = qs.filter(teacher=user)
        search = self.request.query_params.get("search") or self.request.query_params.get("q")
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(subtitle__icontains=search) | Q(description__icontains=search) | Q(category__icontains=search) | Q(code__icontains=search))
        category = self.request.query_params.get("category")
        if category and category != "Все направления":
            qs = qs.filter(category__iexact=category)
        level = self.request.query_params.get("level")
        if level:
            qs = qs.filter(level=level)
        if self.request.query_params.get("featured") == "1":
            qs = qs.filter(is_featured=True)
        if self.request.query_params.get("mine") == "1" and role == User.Role.STUDENT:
            qs = qs.filter(enrollments__student=user)

        ordering = self.request.query_params.get("ordering", "rating")
        if ordering == "newest":
            qs = qs.order_by("-created_at", "-rating_score", "-is_featured")
        elif ordering == "popular":
            qs = qs.order_by("-enrolled_count", "-rating_score", "-created_at")
        else:
            # Default catalogue order: reliable rating first, then review volume.
            qs = qs.order_by("-rating_score", "-rating_count", "-is_featured", "-created_at")
        return qs.distinct()

    def perform_create(self, serializer):
        user = self.request.user
        if user.role != User.Role.TEACHER:
            raise PermissionDenied("Создавать курсы могут только преподаватели.")
        serializer.save(teacher=user)

    def perform_update(self, serializer):
        user = self.request.user
        course = self.get_object()
        if not can_manage_course(user, course):
            raise PermissionDenied("Редактировать курс может только назначенный преподаватель.")
        serializer.save(teacher=user)

    def perform_destroy(self, instance):
        if self.request.user.role != User.Role.ADMIN:
            raise PermissionDenied("Удалять курсы может только администратор платформы.")
        # Admin deletion is permanent and cascades through course content and enrollments.
        instance.delete()

    @action(detail=True, methods=["get"])
    def curriculum(self, request, pk=None):
        course = self.get_object()
        has_full_access = (request.user.is_authenticated and request.user.role == User.Role.ADMIN) or can_manage_course(request.user, course) or (
            request.user.is_authenticated
            and request.user.role == User.Role.STUDENT
            and course.enrollments.filter(student=request.user).exists()
        )
        if not has_full_access:
            # Public preview lessons only; hide locked lesson content from non-enrolled learners and other authors.
            modules = course.modules.prefetch_related("lessons").all()
            payload = []
            for module in modules:
                lessons = [lesson for lesson in module.lessons.all() if lesson.is_preview]
                payload.append({"id": module.id, "course": course.id, "title": module.title, "description": module.description,
                                "order": module.order, "lessons": LessonSerializer(lessons, many=True, context={"request": request}).data,
                                "locked_lessons_count": module.lessons.count() - len(lessons)})
            return Response(payload)
        modules = course.modules.prefetch_related("lessons").all()
        return Response(CourseModuleSerializer(modules, many=True, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def enroll(self, request, pk=None):
        course = self.get_object()
        if request.user.role != User.Role.STUDENT:
            raise PermissionDenied("Записываться на курсы могут только студенты.")
        enrollment, created = Enrollment.objects.get_or_create(student=request.user, course=course)
        if not created:
            return Response({"detail": "Вы уже записаны на этот курс."})
        return Response({"detail": "Вы записались на курс.", "enrollment_id": enrollment.id}, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["delete"])
    def unenroll(self, request, pk=None):
        if request.user.role != User.Role.STUDENT:
            raise PermissionDenied("Отменить запись может только студент.")
        Enrollment.objects.filter(student=request.user, course=self.get_object()).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied("Восстанавливать курсы может только администратор.")
        course = self.get_object()
        course.is_active = True
        course.save(update_fields=["is_active"])
        return Response({"detail": "Курс восстановлен."})

    @action(detail=True, methods=["post"])
    def certificate(self, request, pk=None):
        course = self.get_object()
        if request.user.role != User.Role.STUDENT:
            raise PermissionDenied("Сертификаты доступны студентам.")
        if not Enrollment.objects.filter(student=request.user, course=course).exists():
            raise PermissionDenied("Сначала запишитесь на курс.")
        total_lessons = Lesson.objects.filter(module__course=course).count()
        completed_lessons = LessonProgress.objects.filter(student=request.user, lesson__module__course=course, is_completed=True).count()
        latest_submission_id = Submission.objects.filter(
            student=request.user, assignment_id=OuterRef("assignment_id")
        ).order_by("-submitted_at", "-id").values("id")[:1]
        latest_submissions = Submission.objects.filter(
            student=request.user,
            assignment__course=course,
            id=Subquery(latest_submission_id),
        )
        pending_or_failed = latest_submissions.filter(Q(grade__isnull=True) | Q(grade__lt=70)).count()
        total_assignments = Assignment.objects.filter(course=course).count()
        done_assignments = latest_submissions.filter(grade__gte=70).count()
        if (total_lessons and completed_lessons < total_lessons) or done_assignments < total_assignments or pending_or_failed:
            return Response({"detail": "Для сертификата завершите все уроки и получите не менее 70 баллов за каждое задание.",
                             "lessons_completed": completed_lessons, "lessons_total": total_lessons,
                             "assignments_passed": done_assignments, "assignments_total": total_assignments}, status=status.HTTP_400_BAD_REQUEST)
        certificate, _ = Certificate.objects.get_or_create(student=request.user, course=course)
        return Response(CertificateSerializer(certificate).data, status=status.HTTP_201_CREATED)


class CourseModuleViewSet(viewsets.ModelViewSet):
    serializer_class = CourseModuleSerializer

    def get_queryset(self):
        qs = CourseModule.objects.select_related("course").prefetch_related("lessons")
        course_id = self.request.query_params.get("course")
        if course_id:
            qs = qs.filter(course_id=course_id)
        user = self.request.user
        if user.role == User.Role.TEACHER:
            qs = qs.filter(course__teacher=user)
        elif user.role == User.Role.STUDENT:
            qs = qs.filter(Q(course__enrollments__student=user) | Q(lessons__is_preview=True)).distinct()
        return qs

    def perform_create(self, serializer):
        course = serializer.validated_data["course"]
        if not can_manage_course(self.request.user, course):
            raise PermissionDenied("Добавлять модули может только преподаватель курса.")
        serializer.save()

    def perform_update(self, serializer):
        module = self.get_object()
        if not can_manage_course(self.request.user, module.course):
            raise PermissionDenied("Редактировать модуль может только преподаватель курса.")
        target_course = serializer.validated_data.get("course", module.course)
        if not can_manage_course(self.request.user, target_course):
            raise PermissionDenied("Нельзя переносить модуль в чужой курс.")
        serializer.save()

    def perform_destroy(self, instance):
        if not can_manage_course(self.request.user, instance.course):
            raise PermissionDenied("Удалять модуль может только преподаватель курса.")
        instance.delete()


class LessonViewSet(viewsets.ModelViewSet):
    serializer_class = LessonSerializer

    def get_permissions(self):
        # Ознакомительные уроки можно открывать без авторизации.
        if self.action == "retrieve" and self.request.method in permissions.SAFE_METHODS:
            return [permissions.AllowAny()]
        return super().get_permissions()

    def get_queryset(self):
        qs = Lesson.objects.select_related("module", "module__course")
        module_id = self.request.query_params.get("module")
        if module_id:
            qs = qs.filter(module_id=module_id)
        user = self.request.user
        role = getattr(user, "role", None)
        if role == User.Role.TEACHER:
            qs = qs.filter(module__course__teacher=user)
        elif role == User.Role.STUDENT:
            qs = qs.filter(Q(module__course__enrollments__student=user) | Q(is_preview=True)).distinct()
        elif not getattr(user, "is_authenticated", False):
            qs = qs.filter(is_preview=True)
        return qs

    def _ensure_access(self, lesson):
        user = self.request.user
        course = lesson.module.course
        if user.is_authenticated and user.role == User.Role.ADMIN:
            return
        if can_manage_course(user, course):
            return
        if not getattr(user, "is_authenticated", False):
            if not lesson.is_preview:
                raise PermissionDenied("Этот урок доступен после записи на курс.")
            return
        if not Enrollment.objects.filter(student=user, course=course).exists() and not lesson.is_preview:
            raise PermissionDenied("Запишитесь на курс, чтобы открыть этот урок.")

    def retrieve(self, request, *args, **kwargs):
        lesson = self.get_object()
        self._ensure_access(lesson)
        return Response(self.get_serializer(lesson).data)

    def perform_create(self, serializer):
        module = serializer.validated_data["module"]
        if not can_manage_course(self.request.user, module.course):
            raise PermissionDenied("Добавлять уроки может только преподаватель курса.")
        serializer.save()

    def perform_update(self, serializer):
        lesson = self.get_object()
        if not can_manage_course(self.request.user, lesson.module.course):
            raise PermissionDenied("Редактировать урок может только преподаватель курса.")
        target_module = serializer.validated_data.get("module", lesson.module)
        if not can_manage_course(self.request.user, target_module.course):
            raise PermissionDenied("Нельзя переносить урок в чужой курс.")
        serializer.save()

    def perform_destroy(self, instance):
        if not can_manage_course(self.request.user, instance.module.course):
            raise PermissionDenied("Удалять урок может только преподаватель курса.")
        instance.delete()

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        lesson = self.get_object()
        self._ensure_access(lesson)
        if request.user.role != User.Role.STUDENT:
            raise PermissionDenied("Отмечать уроки пройденными могут студенты.")
        if not Enrollment.objects.filter(student=request.user, course=lesson.module.course).exists():
            raise PermissionDenied("Сначала запишитесь на курс.")
        progress, _ = LessonProgress.objects.get_or_create(student=request.user, lesson=lesson)
        progress.is_completed = True
        progress.save()
        return Response({"detail": "Урок отмечен как пройденный.", "completed": True})


class AssignmentViewSet(viewsets.ModelViewSet):
    serializer_class = AssignmentSerializer

    def get_queryset(self):
        qs = Assignment.objects.select_related("course", "course__teacher", "module", "lesson").annotate(
            submission_count=Count("submissions", distinct=True),
            pending_count=Count("submissions", filter=Q(submissions__grade__isnull=True), distinct=True),
            reviewed_count=Count("submissions", filter=Q(submissions__grade__isnull=False), distinct=True),
        )
        user = self.request.user
        if user.role == User.Role.TEACHER:
            qs = qs.filter(course__teacher=user)
        elif user.role == User.Role.STUDENT:
            enrolled_ids = Enrollment.objects.filter(student=user).values_list("course_id", flat=True)
            qs = qs.filter(course_id__in=enrolled_ids)
        course_id = self.request.query_params.get("course")
        if course_id:
            qs = qs.filter(course_id=course_id)
        module_id = self.request.query_params.get("module")
        if module_id:
            qs = qs.filter(module_id=module_id)
        return qs

    def perform_create(self, serializer):
        user = self.request.user
        if user.role != User.Role.TEACHER:
            raise PermissionDenied("Создавать задания могут только преподаватели.")
        course = serializer.validated_data["course"]
        if not can_manage_course(user, course):
            raise PermissionDenied("Можно создавать задания только для своих курсов.")
        serializer.save()

    def perform_update(self, serializer):
        assignment = self.get_object()
        if not can_manage_course(self.request.user, assignment.course):
            raise PermissionDenied("Редактировать задание может только преподаватель курса.")
        course = serializer.validated_data.get("course", assignment.course)
        if not can_manage_course(self.request.user, course):
            raise PermissionDenied("Нельзя перенести задание в чужой курс.")
        serializer.save()

    def perform_destroy(self, instance):
        if not can_manage_course(self.request.user, instance.course):
            raise PermissionDenied("Удалять задание может только преподаватель курса.")
        instance.delete()


def normalize_answer(value, answer_type):
    if answer_type == Assignment.AnswerType.MULTIPLE:
        if isinstance(value, str):
            return sorted(part.strip() for part in value.split(",") if part.strip())
        return sorted(str(part).strip() for part in (value or []))
    if answer_type == Assignment.AnswerType.NUMERIC:
        try:
            return Decimal(str(value).replace(",", ".")).normalize()
        except (InvalidOperation, ValueError, TypeError):
            return None
    if answer_type == Assignment.AnswerType.TEXT:
        return " ".join(str(value).strip().casefold().split())
    return str(value).strip().casefold()


class SubmissionViewSet(viewsets.ModelViewSet):
    serializer_class = SubmissionSerializer
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        qs = Submission.objects.select_related("student", "assignment", "assignment__course")
        user = self.request.user
        if user.role == User.Role.STUDENT:
            qs = qs.filter(student=user)
        elif user.role == User.Role.TEACHER:
            qs = qs.filter(assignment__course__teacher=user)
        else:
            raise PermissionDenied("Работы студентов доступны только студенту и преподавателю соответствующего курса.")
        assignment_id = self.request.query_params.get("assignment")
        if assignment_id:
            qs = qs.filter(assignment_id=assignment_id)
        return qs

    @transaction.atomic
    def perform_create(self, serializer):
        user = self.request.user
        if user.role != User.Role.STUDENT:
            raise PermissionDenied("Отправлять решения могут только студенты.")
        assignment = serializer.validated_data["assignment"]
        if not Enrollment.objects.filter(student=user, course=assignment.course).exists():
            raise PermissionDenied("Сначала запишитесь на курс.")
        if assignment.due_date and assignment.due_date < timezone.now():
            raise ValidationError("Срок сдачи задания истёк.")
        answer = serializer.validated_data.get("answer", "")
        attachment = serializer.validated_data.get("attachment")
        if not str(answer).strip() and not attachment:
            raise ValidationError("Добавьте текст ответа или прикрепите файл.")
        latest = Submission.objects.filter(student=user, assignment=assignment).first()
        if latest and (latest.grade is None or latest.auto_is_correct is True):
            raise ValidationError("Предыдущий ответ ещё ожидает проверки или уже принят. Повторная попытка пока недоступна.")
        attempt_number = (latest.attempt_number + 1) if latest else 1
        extra = {"student": user, "attempt_number": attempt_number}
        if assignment.answer_type in (Assignment.AnswerType.SINGLE, Assignment.AnswerType.MULTIPLE, Assignment.AnswerType.NUMERIC, Assignment.AnswerType.TEXT):
            if not str(answer).strip():
                raise ValidationError("Для задания с автопроверкой необходимо заполнить ответ.")
            submitted = normalize_answer(answer, assignment.answer_type)
            expected = normalize_answer(assignment.correct_answer, assignment.answer_type)
            correct = submitted == expected
            extra.update({"grade": assignment.points if correct else 0, "auto_is_correct": correct,
                          "feedback": assignment.explanation or ("Верно! Отличная работа." if correct else "Пока неверно. Посмотри объяснение и попробуй разобраться." )})
        serializer.save(**extra)

    def perform_update(self, serializer):
        user = self.request.user
        submission = self.get_object()
        if user.role == User.Role.STUDENT:
            if submission.student_id != user.id:
                raise PermissionDenied("Нельзя изменять чужое решение.")
            if set(self.request.data.keys()) - {"answer", "attachment"}:
                raise PermissionDenied("Студент может изменить только свой ответ и вложение.")
            if submission.grade is not None:
                raise PermissionDenied("Проверенное решение нельзя изменить.")
            if submission.assignment.due_date and submission.assignment.due_date < timezone.now():
                raise PermissionDenied("Срок сдачи задания истёк.")
            serializer.save(grade=None, feedback="", student=submission.student, assignment=submission.assignment)
            return
        if user.role != User.Role.TEACHER:
            raise PermissionDenied("Проверять работы могут только преподаватели.")
        if submission.assignment.course.teacher_id != user.id:
            raise PermissionDenied("Проверять можно только работы по своим курсам.")
        allowed = {key: value for key, value in serializer.validated_data.items() if key in ("grade", "feedback")}
        if "grade" not in allowed and "feedback" not in allowed:
            raise ValidationError("Для проверки укажи оценку или комментарий.")
        serializer.save(**allowed, student=submission.student, assignment=submission.assignment, answer=submission.answer)

    def create(self, request, *args, **kwargs):
        if request.user.role != User.Role.STUDENT:
            raise PermissionDenied("Отправлять решения могут только студенты.")
        if set(request.data.keys()) - {"assignment", "answer", "attachment"}:
            raise PermissionDenied("При отправке решения можно передать задание, ответ и вложение.")
        return super().create(request, *args, **kwargs)


    @action(detail=False, methods=["get"], url_path="history")
    def history(self, request):
        if request.user.role != User.Role.TEACHER:
            raise PermissionDenied("История проверки доступна только преподавателю.")

        rows = Assignment.objects.filter(course__teacher=request.user).select_related("course", "module").annotate(
            total_count=Count("submissions", distinct=True),
            pending_count=Count("submissions", filter=Q(submissions__grade__isnull=True), distinct=True),
            reviewed_count=Count("submissions", filter=Q(submissions__grade__isnull=False), distinct=True),
        ).order_by("course__title", "module__order", "order", "title")

        courses = {}
        for assignment in rows:
            course = courses.setdefault(assignment.course_id, {
                "id": assignment.course_id,
                "title": assignment.course.title,
                "pending_count": 0,
                "reviewed_count": 0,
                "total_count": 0,
                "modules": {},
                "unassigned": [],
            })
            item = {
                "id": assignment.id,
                "title": assignment.title,
                "total_count": assignment.total_count,
                "pending_count": assignment.pending_count,
                "reviewed_count": assignment.reviewed_count,
                "answer_type": assignment.answer_type,
                "module_id": assignment.module_id,
                "module_title": assignment.module.title if assignment.module_id else "Без модуля",
            }
            course["pending_count"] += assignment.pending_count
            course["reviewed_count"] += assignment.reviewed_count
            course["total_count"] += assignment.total_count
            if assignment.module_id:
                module = course["modules"].setdefault(assignment.module_id, {
                    "id": assignment.module_id,
                    "title": assignment.module.title,
                    "pending_count": 0,
                    "reviewed_count": 0,
                    "total_count": 0,
                    "assignments": [],
                })
                module["pending_count"] += assignment.pending_count
                module["reviewed_count"] += assignment.reviewed_count
                module["total_count"] += assignment.total_count
                module["assignments"].append(item)
            else:
                course["unassigned"].append(item)

        result = []
        for course in courses.values():
            course["modules"] = list(course["modules"].values())
            result.append(course)
        return Response(result)


class CourseReviewViewSet(viewsets.ModelViewSet):
    serializer_class = CourseReviewSerializer
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        qs = CourseReview.objects.select_related("course", "student")
        course_id = self.request.query_params.get("course")
        if course_id:
            qs = qs.filter(course_id=course_id)
        return qs

    def perform_create(self, serializer):
        user = self.request.user
        if user.role != User.Role.STUDENT:
            raise PermissionDenied("Оставлять отзывы могут студенты.")
        course = serializer.validated_data["course"]
        if not Enrollment.objects.filter(student=user, course=course).exists():
            raise PermissionDenied("Сначала запишитесь на курс, чтобы оставить отзыв.")
        if CourseReview.objects.filter(student=user, course=course).exists():
            raise ValidationError({"course": "Вы уже оставили отзыв на этот курс. Его можно отредактировать."})
        serializer.save(student=user)

    def perform_update(self, serializer):
        review = self.get_object()
        if self.request.user.role != User.Role.STUDENT or review.student_id != self.request.user.id:
            raise PermissionDenied("Изменить можно только собственный отзыв.")
        if serializer.validated_data.get("course", review.course).id != review.course_id:
            raise ValidationError({"course": "Нельзя перенести отзыв на другой курс."})
        serializer.save(student=review.student, course=review.course)

    def perform_destroy(self, instance):
        if self.request.user.role != User.Role.ADMIN and instance.student_id != self.request.user.id:
            raise PermissionDenied("Удалить можно только собственный отзыв.")
        instance.delete()


class ConversationViewSet(viewsets.ModelViewSet):
    serializer_class = ChatConversationSerializer
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        user = self.request.user
        qs = ChatConversation.objects.select_related("course", "student", "teacher").prefetch_related("messages")
        if user.role == User.Role.STUDENT:
            return qs.filter(student=user)
        if user.role == User.Role.TEACHER:
            return qs.filter(teacher=user)
        return qs.none()

    def create(self, request, *args, **kwargs):
        if request.user.role != User.Role.STUDENT:
            raise PermissionDenied("Начать диалог с автором курса может студент.")
        try:
            course = Course.objects.get(pk=request.data.get("course"), is_active=True)
        except (Course.DoesNotExist, TypeError, ValueError):
            raise ValidationError({"course": "Курс не найден."})
        if not course.teacher_id:
            raise ValidationError("У курса пока не назначен преподаватель.")
        if not Enrollment.objects.filter(student=request.user, course=course).exists():
            raise PermissionDenied("Сначала запишитесь на курс.")
        conversation, _ = ChatConversation.objects.get_or_create(course=course, student=request.user, defaults={"teacher": course.teacher})
        return Response(self.get_serializer(conversation).data, status=status.HTTP_201_CREATED)

    def _participant_check(self, conversation):
        user = self.request.user
        if user.id in (conversation.student_id, conversation.teacher_id):
            return
        raise PermissionDenied("У вас нет доступа к этому диалогу.")

    @action(detail=True, methods=["get", "post"])
    def messages(self, request, pk=None):
        conversation = self.get_object()
        self._participant_check(conversation)
        if request.method == "GET":
            conversation.messages.exclude(sender=request.user).filter(is_read=False).update(is_read=True)
            messages = conversation.messages.select_related("sender").all()
            return Response(ChatMessageSerializer(messages, many=True).data)
        body = str(request.data.get("body", "")).strip()
        if not body:
            raise ValidationError({"body": "Напишите сообщение."})
        if len(body) > 5000:
            raise ValidationError({"body": "Сообщение не должно превышать 5000 символов."})
        message = ChatMessage.objects.create(conversation=conversation, sender=request.user, body=body)
        conversation.save(update_fields=["updated_at"])
        return Response(ChatMessageSerializer(message).data, status=status.HTTP_201_CREATED)


class CertificateViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = CertificateSerializer

    def get_queryset(self):
        qs = Certificate.objects.select_related("student", "course")
        if self.request.user.role == User.Role.STUDENT:
            qs = qs.filter(student=self.request.user)
        elif self.request.user.role == User.Role.TEACHER:
            qs = qs.filter(course__teacher=self.request.user)
        return qs
