from django.contrib import admin
from django.conf import settings
from django.conf.urls.static import static
from django.urls import include, path, re_path
from django.views.static import serve
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from education.views import (
    RegisterView, MeView, DashboardView, HealthView, UserViewSet,
    CourseViewSet, CourseModuleViewSet, LessonViewSet, AssignmentViewSet,
    SubmissionViewSet, ConversationViewSet, CertificateViewSet, CourseReviewViewSet,
)

router = DefaultRouter()
router.register("users", UserViewSet, basename="user")
router.register("courses", CourseViewSet, basename="course")
router.register("modules", CourseModuleViewSet, basename="module")
router.register("lessons", LessonViewSet, basename="lesson")
router.register("assignments", AssignmentViewSet, basename="assignment")
router.register("submissions", SubmissionViewSet, basename="submission")
router.register("conversations", ConversationViewSet, basename="conversation")
router.register("certificates", CertificateViewSet, basename="certificate")
router.register("reviews", CourseReviewViewSet, basename="review")

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", HealthView.as_view(), name="health"),
    path("api/auth/register/", RegisterView.as_view(), name="register"),
    path("api/auth/token/", TokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("api/auth/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("api/auth/me/", MeView.as_view(), name="me"),
    path("api/dashboard/", DashboardView.as_view(), name="dashboard"),
    path("api/", include(router.urls)),
]

# For a demo deployment, media URLs can be served directly. This makes uploaded
# covers/attachments viewable, but URLs are public to anyone who has the link.
# For real student data, replace this with authenticated file downloads or object storage.
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
elif settings.SERVE_MEDIA:
    urlpatterns += [
        re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
    ]
