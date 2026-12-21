from rest_framework.test import APITestCase

from .models import (
    User, Course, Enrollment, CourseModule, Lesson, Assignment, Submission, CourseReview,
)


class RoleAccessTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin_test", password="StrongPass123!", role=User.Role.ADMIN, is_staff=True,
        )
        self.teacher = User.objects.create_user(
            username="teacher_test", password="StrongPass123!", role=User.Role.TEACHER,
        )
        self.other_teacher = User.objects.create_user(
            username="other_teacher", password="StrongPass123!", role=User.Role.TEACHER,
        )
        self.student = User.objects.create_user(
            username="student_test", password="StrongPass123!", role=User.Role.STUDENT,
        )
        self.visitor = User.objects.create_user(
            username="visitor_test", password="StrongPass123!", role=User.Role.STUDENT,
        )
        self.course = Course.objects.create(title="Web", code="WEB-T", teacher=self.teacher)
        self.other_course = Course.objects.create(title="Math", code="MATH-T", teacher=self.other_teacher)
        Enrollment.objects.create(student=self.student, course=self.course)
        self.assignment = Assignment.objects.create(course=self.course, title="Task", due_date=None)
        self.other_assignment = Assignment.objects.create(course=self.other_course, title="Other task", due_date=None)
        self.submission = Submission.objects.create(
            assignment=self.assignment, student=self.student, answer="My solution",
        )

    def test_teacher_can_browse_catalog_but_mine_filter_is_scoped(self):
        self.client.force_authenticate(self.teacher)
        response = self.client.get("/api/courses/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual({row["code"] for row in response.data["results"]}, {"WEB-T", "MATH-T"})

        own = self.client.get("/api/courses/?mine=1")
        self.assertEqual(own.status_code, 200)
        self.assertEqual([row["code"] for row in own.data["results"]], ["WEB-T"])

    def test_student_cannot_manage_users(self):
        self.client.force_authenticate(self.student)
        response = self.client.get("/api/users/")
        self.assertEqual(response.status_code, 403)

    def test_student_cannot_assign_own_grade(self):
        self.client.force_authenticate(self.student)
        response = self.client.patch(
            f"/api/submissions/{self.submission.id}/",
            {"grade": 100, "feedback": "I graded myself"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)
        self.submission.refresh_from_db()
        self.assertIsNone(self.submission.grade)

    def test_teacher_can_grade_work_for_own_course(self):
        self.client.force_authenticate(self.teacher)
        response = self.client.patch(
            f"/api/submissions/{self.submission.id}/",
            {"grade": 92, "feedback": "Good work"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.submission.refresh_from_db()
        self.assertEqual(self.submission.grade, 92)

    def test_teacher_cannot_read_other_teachers_submissions(self):
        other_submission = Submission.objects.create(
            assignment=self.other_assignment, student=self.student, answer="Private work",
        )
        self.client.force_authenticate(self.teacher)
        response = self.client.get(f"/api/submissions/{other_submission.id}/")
        self.assertEqual(response.status_code, 404)

    def test_student_can_submit_only_to_enrolled_course(self):
        self.client.force_authenticate(self.student)
        response = self.client.post(
            "/api/submissions/",
            {"assignment": self.other_assignment.id, "answer": "Trying to bypass enrollment"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_single_choice_assignment_is_autograded(self):
        quiz = Assignment.objects.create(
            course=self.course,
            title="Autograded quiz",
            answer_type=Assignment.AnswerType.SINGLE,
            options=[{"value": "a", "label": "Correct"}, {"value": "b", "label": "Wrong"}],
            correct_answer="a",
            points=100,
        )
        self.client.force_authenticate(self.student)
        response = self.client.post(
            "/api/submissions/", {"assignment": quiz.id, "answer": "a"}, format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["grade"], 100)
        self.assertTrue(response.data["auto_is_correct"])


    def test_multiple_choice_is_autograded_independent_of_order(self):
        quiz = Assignment.objects.create(
            course=self.course,
            title="Multi-select quiz",
            answer_type=Assignment.AnswerType.MULTIPLE,
            options=[{"value": "a", "label": "A"}, {"value": "b", "label": "B"}, {"value": "c", "label": "C"}],
            correct_answer=["a", "c"],
            points=100,
        )
        self.client.force_authenticate(self.student)
        response = self.client.post(
            "/api/submissions/", {"assignment": quiz.id, "answer": "c,a"}, format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["grade"], 100)
        self.assertTrue(response.data["auto_is_correct"])

    def test_numeric_answer_is_autograded_with_decimal_comma(self):
        quiz = Assignment.objects.create(
            course=self.course, title="Numeric quiz",
            answer_type=Assignment.AnswerType.NUMERIC, correct_answer=42.5,
        )
        self.client.force_authenticate(self.student)
        response = self.client.post(
            "/api/submissions/", {"assignment": quiz.id, "answer": "42,5"}, format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["grade"], 100)
        self.assertTrue(response.data["auto_is_correct"])

    def test_short_text_answer_is_normalized_before_grading(self):
        quiz = Assignment.objects.create(
            course=self.course, title="Text quiz",
            answer_type=Assignment.AnswerType.TEXT, correct_answer="Привет   мир",
        )
        self.client.force_authenticate(self.student)
        response = self.client.post(
            "/api/submissions/", {"assignment": quiz.id, "answer": "  ПРИВЕТ мир  "}, format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["grade"], 100)
        self.assertTrue(response.data["auto_is_correct"])

    def test_student_sees_only_preview_lessons_before_enrollment(self):
        module = CourseModule.objects.create(course=self.other_course, title="Intro", order=1)
        preview = Lesson.objects.create(module=module, title="Open lesson", is_preview=True, order=1)
        locked = Lesson.objects.create(module=module, title="Locked lesson", is_preview=False, order=2)
        self.client.force_authenticate(self.visitor)

        curriculum = self.client.get(f"/api/courses/{self.other_course.id}/curriculum/")
        self.assertEqual(curriculum.status_code, 200)
        self.assertEqual([item["id"] for item in curriculum.data[0]["lessons"]], [preview.id])

        preview_response = self.client.get(f"/api/lessons/{preview.id}/")
        locked_response = self.client.get(f"/api/lessons/{locked.id}/")
        self.assertEqual(preview_response.status_code, 200)
        self.assertEqual(locked_response.status_code, 404)

    def test_student_can_start_course_chat_and_send_message(self):
        self.client.force_authenticate(self.student)
        conversation = self.client.post("/api/conversations/", {"course": self.course.id}, format="json")
        self.assertEqual(conversation.status_code, 201)
        conversation_id = conversation.data["id"]

        sent = self.client.post(
            f"/api/conversations/{conversation_id}/messages/",
            {"body": "Здравствуйте! Нужна помощь с уроком."},
            format="json",
        )
        self.assertEqual(sent.status_code, 201)
        self.assertEqual(sent.data["body"], "Здравствуйте! Нужна помощь с уроком.")

    def test_admin_can_delete_course(self):
        self.client.force_authenticate(self.admin)
        response = self.client.delete(f"/api/courses/{self.course.id}/")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Course.objects.filter(id=self.course.id).exists())

    def test_admin_cannot_review_or_read_submissions(self):
        self.client.force_authenticate(self.admin)
        list_response = self.client.get("/api/submissions/")
        self.assertEqual(list_response.status_code, 403)
        grade_response = self.client.patch(
            f"/api/submissions/{self.submission.id}/",
            {"grade": 100, "feedback": "Admin grading"},
            format="json",
        )
        self.assertEqual(grade_response.status_code, 403)
        self.submission.refresh_from_db()
        self.assertIsNone(self.submission.grade)

    def test_admin_cannot_create_course_content(self):
        self.client.force_authenticate(self.admin)
        response = self.client.post(
            "/api/modules/",
            {"course": self.course.id, "title": "Admin module", "order": 1},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_teacher_cannot_delete_course(self):
        self.client.force_authenticate(self.teacher)
        response = self.client.delete(f"/api/courses/{self.course.id}/")
        self.assertEqual(response.status_code, 403)
        self.assertTrue(Course.objects.filter(id=self.course.id).exists())

    def test_admin_cannot_read_private_course_chats(self):
        self.client.force_authenticate(self.admin)
        response = self.client.get("/api/conversations/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["results"], [])

    def test_course_reviews_are_public_and_enrolled_student_can_create_one(self):
        public_response = self.client.get(f"/api/reviews/?course={self.course.id}")
        self.assertEqual(public_response.status_code, 200)
        self.assertEqual(public_response.data["results"], [])

        self.client.force_authenticate(self.student)
        response = self.client.post("/api/reviews/", {
            "course": self.course.id,
            "rating": 5,
            "body": "Понятные объяснения и хорошие практические задания.",
        }, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertTrue(CourseReview.objects.filter(course=self.course, student=self.student, rating=5).exists())

        duplicate = self.client.post("/api/reviews/", {
            "course": self.course.id,
            "rating": 4,
            "body": "Второй отзыв для проверки уникальности.",
        }, format="json")
        self.assertEqual(duplicate.status_code, 400)

    def test_student_must_be_enrolled_to_review_course(self):
        self.client.force_authenticate(self.visitor)
        response = self.client.post("/api/reviews/", {
            "course": self.course.id,
            "rating": 4,
            "body": "Проверяем запрет для незаписанного пользователя.",
        }, format="json")
        self.assertEqual(response.status_code, 403)
        self.assertFalse(CourseReview.objects.filter(course=self.course, student=self.visitor).exists())

    def test_teacher_cannot_leave_course_review(self):
        self.client.force_authenticate(self.teacher)
        response = self.client.post("/api/reviews/", {
            "course": self.course.id,
            "rating": 4,
            "body": "Преподаватель не должен оставлять отзыв на собственный курс.",
        }, format="json")
        self.assertEqual(response.status_code, 403)

    def test_review_owner_can_edit_review(self):
        review = CourseReview.objects.create(
            course=self.course,
            student=self.student,
            rating=3,
            body="Сначала было сложно, но примеры помогли разобраться.",
        )
        self.client.force_authenticate(self.student)
        response = self.client.patch(
            f"/api/reviews/{review.id}/",
            {"rating": 5, "body": "После прохождения стало намного понятнее, хорошая практика."},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        review.refresh_from_db()
        self.assertEqual(review.rating, 5)
    def test_catalog_exposes_average_rating_and_review_count(self):
        CourseReview.objects.create(course=self.course, student=self.student, rating=5, body="Отличный курс, всё понятно и полезно.")
        response = self.client.get("/api/courses/")
        self.assertEqual(response.status_code, 200)
        rows = response.data["results"]
        course_row = next(row for row in rows if row["id"] == self.course.id)
        self.assertEqual(course_row["rating_average"], 5.0)
        self.assertEqual(course_row["rating_count"], 1)
        self.assertGreater(course_row["rating_score"], 4.0)

    def test_bayesian_catalog_sort_prefers_well_reviewed_course_over_single_five_star(self):
        CourseReview.objects.create(course=self.course, student=self.student, rating=5, body="Одна очень высокая оценка.")
        reviewers = []
        for index in range(10):
            reviewer = User.objects.create_user(
                username=f"rating_reviewer_{index}",
                password="StrongPass123!",
                role=User.Role.STUDENT,
            )
            Enrollment.objects.create(student=reviewer, course=self.other_course)
            reviewers.append(reviewer)
        for index, reviewer in enumerate(reviewers):
            CourseReview.objects.create(
                course=self.other_course,
                student=reviewer,
                rating=5 if index < 5 else 4,
                body="Стабильный хороший курс по оценке слушателя.",
            )

        response = self.client.get("/api/courses/")
        self.assertEqual(response.status_code, 200)
        rows = response.data["results"]
        self.assertEqual(rows[0]["id"], self.other_course.id)
        popular_course_row = next(row for row in rows if row["id"] == self.other_course.id)
        single_review_row = next(row for row in rows if row["id"] == self.course.id)
        self.assertEqual(popular_course_row["rating_average"], 4.5)
        self.assertEqual(popular_course_row["rating_count"], 10)
        self.assertEqual(single_review_row["rating_average"], 5.0)
        self.assertEqual(single_review_row["rating_count"], 1)
        self.assertGreater(popular_course_row["rating_score"], single_review_row["rating_score"])

