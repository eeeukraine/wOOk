from rest_framework.permissions import BasePermission


class IsPlatformAdmin(BasePermission):
    """Only an account explicitly assigned the platform admin role."""

    message = "Этот раздел доступен только администратору учреждения."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_active
            and request.user.role == "admin"
            and request.user.is_staff
        )
