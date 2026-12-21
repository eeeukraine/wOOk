from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import User, Course, Enrollment, CourseModule, Lesson, LessonProgress, Assignment, Submission, ChatConversation, ChatMessage, Certificate, CourseReview


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    fieldsets = BaseUserAdmin.fieldsets + (("Профиль платформы", {"fields": ("role", "middle_name", "headline", "bio")}),)
    list_display = ("username", "email", "first_name", "last_name", "role", "is_active")
    list_filter = ("role", "is_active")


class LessonInline(admin.TabularInline):
    model = Lesson
    extra = 0


class ModuleInline(admin.TabularInline):
    model = CourseModule
    extra = 0


@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = ("title", "code", "category", "level", "teacher", "is_active", "is_featured")
    list_filter = ("category", "level", "is_active", "is_featured")
    search_fields = ("title", "code", "description")
    inlines = [ModuleInline]


@admin.register(CourseModule)
class CourseModuleAdmin(admin.ModelAdmin):
    list_display = ("title", "course", "order")
    list_filter = ("course",)
    inlines = [LessonInline]


@admin.register(Lesson)
class LessonAdmin(admin.ModelAdmin):
    list_display = ("title", "module", "kind", "order", "is_preview")
    list_filter = ("kind", "is_preview")


@admin.register(Assignment)
class AssignmentAdmin(admin.ModelAdmin):
    list_display = ("title", "course", "answer_type", "points", "due_date")
    list_filter = ("answer_type", "course")


@admin.register(Submission)
class SubmissionAdmin(admin.ModelAdmin):
    list_display = ("student", "assignment", "grade", "auto_is_correct", "submitted_at")
    list_filter = ("grade", "auto_is_correct")


admin.site.register([Enrollment, LessonProgress, ChatConversation, ChatMessage, Certificate])


@admin.register(CourseReview)
class CourseReviewAdmin(admin.ModelAdmin):
    list_display = ("course", "student", "rating", "created_at")
    list_filter = ("rating", "course")
    search_fields = ("course__title", "student__username", "body")
    readonly_fields = ("created_at", "updated_at")
