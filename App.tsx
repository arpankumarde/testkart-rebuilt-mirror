import React, { useEffect } from "react";
import { BrowserRouter, Routes, Route, Outlet } from "react-router";
import { GlobalContextProviders } from "./components/_globalContextProviders";
import Page_0 from "./pages/$.tsx";
import PageLayout_0 from "./pages/$.pageLayout.tsx";
import Page_1 from "./pages/blog.tsx";
import PageLayout_1 from "./pages/blog.pageLayout.tsx";
import Page_2 from "./pages/cart.tsx";
import PageLayout_2 from "./pages/cart.pageLayout.tsx";
import Page_3 from "./pages/demo.tsx";
import PageLayout_3 from "./pages/demo.pageLayout.tsx";
import Page_4 from "./pages/help.tsx";
import PageLayout_4 from "./pages/help.pageLayout.tsx";
import Page_5 from "./pages/sell.tsx";
import PageLayout_5 from "./pages/sell.pageLayout.tsx";
import Page_6 from "./pages/about.tsx";
import PageLayout_6 from "./pages/about.pageLayout.tsx";
import Page_7 from "./pages/admin.tsx";
import PageLayout_7 from "./pages/admin.pageLayout.tsx";
import Page_8 from "./pages/exams.tsx";
import PageLayout_8 from "./pages/exams.pageLayout.tsx";
import Page_9 from "./pages/login.tsx";
import PageLayout_9 from "./pages/login.pageLayout.tsx";
import Page_10 from "./pages/teach.tsx";
import PageLayout_10 from "./pages/teach.pageLayout.tsx";
import Page_11 from "./pages/terms.tsx";
import PageLayout_11 from "./pages/terms.pageLayout.tsx";
import Page_12 from "./pages/_index.tsx";
import PageLayout_12 from "./pages/_index.pageLayout.tsx";
import Page_13 from "./pages/course.tsx";
import PageLayout_13 from "./pages/course.pageLayout.tsx";
import Page_14 from "./pages/refund.tsx";
import PageLayout_14 from "./pages/refund.pageLayout.tsx";
import Page_15 from "./pages/search.tsx";
import PageLayout_15 from "./pages/search.pageLayout.tsx";
import Page_16 from "./pages/signup.tsx";
import PageLayout_16 from "./pages/signup.pageLayout.tsx";
import Page_17 from "./pages/bundles.tsx";
import PageLayout_17 from "./pages/bundles.pageLayout.tsx";
import Page_18 from "./pages/careers.tsx";
import PageLayout_18 from "./pages/careers.pageLayout.tsx";
import Page_19 from "./pages/contact.tsx";
import PageLayout_19 from "./pages/contact.pageLayout.tsx";
import Page_20 from "./pages/privacy.tsx";
import PageLayout_20 from "./pages/privacy.pageLayout.tsx";
import Page_21 from "./pages/teachers.tsx";
import PageLayout_21 from "./pages/teachers.pageLayout.tsx";
import Page_22 from "./pages/mock-test.tsx";
import PageLayout_22 from "./pages/mock-test.pageLayout.tsx";
import Page_23 from "./pages/admin.blog.tsx";
import PageLayout_23 from "./pages/admin.blog.pageLayout.tsx";
import Page_24 from "./pages/admin.login.tsx";
import PageLayout_24 from "./pages/admin.login.pageLayout.tsx";
import Page_25 from "./pages/admin.notes.tsx";
import PageLayout_25 from "./pages/admin.notes.pageLayout.tsx";
import Page_26 from "./pages/admin.sales.tsx";
import PageLayout_26 from "./pages/admin.sales.pageLayout.tsx";
import Page_27 from "./pages/study-notes.tsx";
import PageLayout_27 from "./pages/study-notes.pageLayout.tsx";
import Page_28 from "./pages/sell.courses.tsx";
import PageLayout_28 from "./pages/sell.courses.pageLayout.tsx";
import Page_29 from "./pages/student.live.tsx";
import PageLayout_29 from "./pages/student.live.pageLayout.tsx";
import Page_30 from "./pages/student.shop.tsx";
import PageLayout_30 from "./pages/student.shop.pageLayout.tsx";
import Page_31 from "./pages/admin.bundles.tsx";
import PageLayout_31 from "./pages/admin.bundles.pageLayout.tsx";
import Page_32 from "./pages/admin.careers.tsx";
import PageLayout_32 from "./pages/admin.careers.pageLayout.tsx";
import Page_33 from "./pages/admin.content.tsx";
import PageLayout_33 from "./pages/admin.content.pageLayout.tsx";
import Page_34 from "./pages/admin.courses.tsx";
import PageLayout_34 from "./pages/admin.courses.pageLayout.tsx";
import Page_35 from "./pages/admin.finance.tsx";
import PageLayout_35 from "./pages/admin.finance.pageLayout.tsx";
import Page_36 from "./pages/admin.profile.tsx";
import PageLayout_36 from "./pages/admin.profile.pageLayout.tsx";
import Page_37 from "./pages/admin.support.tsx";
import PageLayout_37 from "./pages/admin.support.pageLayout.tsx";
import Page_38 from "./pages/app-turnstile.tsx";
import PageLayout_38 from "./pages/app-turnstile.pageLayout.tsx";
import Page_39 from "./pages/close-account.tsx";
import PageLayout_39 from "./pages/close-account.pageLayout.tsx";
import Page_40 from "./pages/student.tests.tsx";
import PageLayout_40 from "./pages/student.tests.pageLayout.tsx";
import Page_41 from "./pages/teacher.login.tsx";
import PageLayout_41 from "./pages/teacher.login.pageLayout.tsx";
import Page_42 from "./pages/teacher.trash.tsx";
import PageLayout_42 from "./pages/teacher.trash.pageLayout.tsx";
import Page_43 from "./pages/verify-mobile.tsx";
import PageLayout_43 from "./pages/verify-mobile.pageLayout.tsx";
import Page_44 from "./pages/admin.ai-usage.tsx";
import PageLayout_44 from "./pages/admin.ai-usage.pageLayout.tsx";
import Page_45 from "./pages/admin.api-docs.tsx";
import PageLayout_45 from "./pages/admin.api-docs.pageLayout.tsx";
import Page_46 from "./pages/admin.settings.tsx";
import PageLayout_46 from "./pages/admin.settings.pageLayout.tsx";
import Page_47 from "./pages/admin.students.tsx";
import PageLayout_47 from "./pages/admin.students.pageLayout.tsx";
import Page_48 from "./pages/admin.teachers.tsx";
import PageLayout_48 from "./pages/admin.teachers.pageLayout.tsx";
import Page_49 from "./pages/blog.$blogSlug.tsx";
import PageLayout_49 from "./pages/blog.$blogSlug.pageLayout.tsx";
import Page_50 from "./pages/order.$orderId.tsx";
import PageLayout_50 from "./pages/order.$orderId.pageLayout.tsx";
import Page_51 from "./pages/sell.mock-test.tsx";
import PageLayout_51 from "./pages/sell.mock-test.pageLayout.tsx";
import Page_52 from "./pages/student.orders.tsx";
import PageLayout_52 from "./pages/student.orders.pageLayout.tsx";
import Page_53 from "./pages/student.wallet.tsx";
import PageLayout_53 from "./pages/student.wallet.pageLayout.tsx";
import Page_54 from "./pages/teacher.assets.tsx";
import PageLayout_54 from "./pages/teacher.assets.pageLayout.tsx";
import Page_55 from "./pages/teacher.signup.tsx";
import PageLayout_55 from "./pages/teacher.signup.pageLayout.tsx";
import Page_56 from "./pages/admin.catalogue.tsx";
import PageLayout_56 from "./pages/admin.catalogue.pageLayout.tsx";
import Page_57 from "./pages/admin.dashboard.tsx";
import PageLayout_57 from "./pages/admin.dashboard.pageLayout.tsx";
import Page_58 from "./pages/exams.$examSlug.tsx";
import PageLayout_58 from "./pages/exams.$examSlug.pageLayout.tsx";
import Page_59 from "./pages/student.courses.tsx";
import PageLayout_59 from "./pages/student.courses.pageLayout.tsx";
import Page_60 from "./pages/student.profile.tsx";
import PageLayout_60 from "./pages/student.profile.pageLayout.tsx";
import Page_61 from "./pages/teacher.bundles.tsx";
import PageLayout_61 from "./pages/teacher.bundles.pageLayout.tsx";
import Page_62 from "./pages/teacher.courses.tsx";
import PageLayout_62 from "./pages/teacher.courses.pageLayout.tsx";
import Page_63 from "./pages/teacher.reviews.tsx";
import PageLayout_63 from "./pages/teacher.reviews.pageLayout.tsx";
import Page_64 from "./pages/teacher.support.tsx";
import PageLayout_64 from "./pages/teacher.support.pageLayout.tsx";
import Page_65 from "./pages/admin.blog.e.$id.tsx";
import PageLayout_65 from "./pages/admin.blog.e.$id.pageLayout.tsx";
import Page_66 from "./pages/admin.live-tests.tsx";
import PageLayout_66 from "./pages/admin.live-tests.pageLayout.tsx";
import Page_67 from "./pages/payment.callback.tsx";
import PageLayout_67 from "./pages/payment.callback.pageLayout.tsx";
import Page_68 from "./pages/teacher.earnings.tsx";
import PageLayout_68 from "./pages/teacher.earnings.pageLayout.tsx";
import Page_69 from "./pages/teacher.products.tsx";
import PageLayout_69 from "./pages/teacher.products.pageLayout.tsx";
import Page_70 from "./pages/teacher.settings.tsx";
import PageLayout_70 from "./pages/teacher.settings.pageLayout.tsx";
import Page_71 from "./pages/teacher.students.tsx";
import PageLayout_71 from "./pages/teacher.students.pageLayout.tsx";
import Page_72 from "./pages/admin.test-series.tsx";
import PageLayout_72 from "./pages/admin.test-series.pageLayout.tsx";
import Page_73 from "./pages/ai-quiz-generator.tsx";
import PageLayout_73 from "./pages/ai-quiz-generator.pageLayout.tsx";
import Page_74 from "./pages/courses.$courseId.tsx";
import PageLayout_74 from "./pages/courses.$courseId.pageLayout.tsx";
import Page_75 from "./pages/email.unsubscribe.tsx";
import PageLayout_75 from "./pages/email.unsubscribe.pageLayout.tsx";
import Page_76 from "./pages/help.$articleSlug.tsx";
import PageLayout_76 from "./pages/help.$articleSlug.pageLayout.tsx";
import Page_77 from "./pages/student.dashboard.tsx";
import PageLayout_77 from "./pages/student.dashboard.pageLayout.tsx";
import Page_78 from "./pages/teacher.analytics.tsx";
import PageLayout_78 from "./pages/teacher.analytics.pageLayout.tsx";
import Page_79 from "./pages/teacher.dashboard.tsx";
import PageLayout_79 from "./pages/teacher.dashboard.pageLayout.tsx";
import Page_80 from "./pages/admin.ai-questions.tsx";
import PageLayout_80 from "./pages/admin.ai-questions.pageLayout.tsx";
import Page_81 from "./pages/admin.exam-content.tsx";
import PageLayout_81 from "./pages/admin.exam-content.pageLayout.tsx";
import Page_82 from "./pages/admin.static-pages.tsx";
import PageLayout_82 from "./pages/admin.static-pages.pageLayout.tsx";
import Page_83 from "./pages/admin.transactions.tsx";
import PageLayout_83 from "./pages/admin.transactions.pageLayout.tsx";
import Page_84 from "./pages/course.$courseSlug.tsx";
import PageLayout_84 from "./pages/course.$courseSlug.pageLayout.tsx";
import Page_85 from "./pages/portal.$testItemId.tsx";
import PageLayout_85 from "./pages/portal.$testItemId.pageLayout.tsx";
import Page_86 from "./pages/teacher.live-tests.tsx";
import PageLayout_86 from "./pages/teacher.live-tests.pageLayout.tsx";
import Page_87 from "./pages/teacher.onboarding.tsx";
import PageLayout_87 from "./pages/teacher.onboarding.pageLayout.tsx";
import Page_88 from "./pages/admin.blog.category.tsx";
import PageLayout_88 from "./pages/admin.blog.category.pageLayout.tsx";
import Page_89 from "./pages/admin.blog.comments.tsx";
import PageLayout_89 from "./pages/admin.blog.comments.pageLayout.tsx";
import Page_90 from "./pages/admin.subscriptions.tsx";
import PageLayout_90 from "./pages/admin.subscriptions.pageLayout.tsx";
import Page_91 from "./pages/bundles.$bundleSlug.tsx";
import PageLayout_91 from "./pages/bundles.$bundleSlug.pageLayout.tsx";
import Page_92 from "./pages/careers.$careerSlug.tsx";
import PageLayout_92 from "./pages/careers.$careerSlug.pageLayout.tsx";
import Page_93 from "./pages/expert.$teacherSlug.tsx";
import PageLayout_93 from "./pages/expert.$teacherSlug.pageLayout.tsx";
import Page_94 from "./pages/mock-test.$testSlug.tsx";
import PageLayout_94 from "./pages/mock-test.$testSlug.pageLayout.tsx";
import Page_95 from "./pages/sell.host-live-exam.tsx";
import PageLayout_95 from "./pages/sell.host-live-exam.pageLayout.tsx";
import Page_96 from "./pages/teacher.create-test.tsx";
import PageLayout_96 from "./pages/teacher.create-test.pageLayout.tsx";
import Page_97 from "./pages/teacher.promo-codes.tsx";
import PageLayout_97 from "./pages/teacher.promo-codes.pageLayout.tsx";
import Page_98 from "./pages/teacher.test-series.tsx";
import PageLayout_98 from "./pages/teacher.test-series.pageLayout.tsx";
import Page_99 from "./pages/admin.reset-password.tsx";
import PageLayout_99 from "./pages/admin.reset-password.pageLayout.tsx";
import Page_100 from "./pages/student.certificates.tsx";
import PageLayout_100 from "./pages/student.certificates.pageLayout.tsx";
import Page_101 from "./pages/teacher.edit-profile.tsx";
import PageLayout_101 from "./pages/teacher.edit-profile.pageLayout.tsx";
import Page_102 from "./pages/teacher.subscription.tsx";
import PageLayout_102 from "./pages/teacher.subscription.pageLayout.tsx";
import Page_103 from "./pages/admin.content-reviews.tsx";
import PageLayout_103 from "./pages/admin.content-reviews.pageLayout.tsx";
import Page_104 from "./pages/admin.email-templates.tsx";
import PageLayout_104 from "./pages/admin.email-templates.pageLayout.tsx";
import Page_105 from "./pages/admin.forgot-password.tsx";
import PageLayout_105 from "./pages/admin.forgot-password.pageLayout.tsx";
import Page_106 from "./pages/sell.study-notes-pdfs.tsx";
import PageLayout_106 from "./pages/sell.study-notes-pdfs.pageLayout.tsx";
import Page_107 from "./pages/study-notes.$noteSlug.tsx";
import PageLayout_107 from "./pages/study-notes.$noteSlug.pageLayout.tsx";
import Page_108 from "./pages/teacher.question-bank.tsx";
import PageLayout_108 from "./pages/teacher.question-bank.pageLayout.tsx";
import Page_109 from "./pages/admin.deleted-accounts.tsx";
import PageLayout_109 from "./pages/admin.deleted-accounts.pageLayout.tsx";
import Page_110 from "./pages/ai-mock-test-generator.tsx";
import PageLayout_110 from "./pages/ai-mock-test-generator.pageLayout.tsx";
import Page_111 from "./pages/exams.$examSlug.cutoff.tsx";
import PageLayout_111 from "./pages/exams.$examSlug.cutoff.pageLayout.tsx";
import Page_112 from "./pages/teacher.bundles.create.tsx";
import PageLayout_112 from "./pages/teacher.bundles.create.pageLayout.tsx";
import Page_113 from "./pages/teacher.courses.create.tsx";
import PageLayout_113 from "./pages/teacher.courses.create.pageLayout.tsx";
import Page_114 from "./pages/admin.preview.$type.$id.tsx";
import PageLayout_114 from "./pages/admin.preview.$type.$id.pageLayout.tsx";
import Page_115 from "./pages/admin.teachers.earnings.tsx";
import PageLayout_115 from "./pages/admin.teachers.earnings.pageLayout.tsx";
import Page_116 from "./pages/exams.$examSlug.bundles.tsx";
import PageLayout_116 from "./pages/exams.$examSlug.bundles.pageLayout.tsx";
import Page_117 from "./pages/exams.$examSlug.courses.tsx";
import PageLayout_117 from "./pages/exams.$examSlug.courses.pageLayout.tsx";
import Page_118 from "./pages/live-portal.$liveTestId.tsx";
import PageLayout_118 from "./pages/live-portal.$liveTestId.pageLayout.tsx";
import Page_119 from "./pages/student.shop.$productId.tsx";
import PageLayout_119 from "./pages/student.shop.$productId.pageLayout.tsx";
import Page_120 from "./pages/teacher.products.create.tsx";
import PageLayout_120 from "./pages/teacher.products.create.pageLayout.tsx";
import Page_121 from "./pages/teachers.live-mock-test.tsx";
import PageLayout_121 from "./pages/teachers.live-mock-test.pageLayout.tsx";
import Page_122 from "./pages/admin.teachers.inquiries.tsx";
import PageLayout_122 from "./pages/admin.teachers.inquiries.pageLayout.tsx";
import Page_123 from "./pages/exams.$examSlug.syllabus.tsx";
import PageLayout_123 from "./pages/exams.$examSlug.syllabus.pageLayout.tsx";
import Page_124 from "./pages/teacher.create-live-test.tsx";
import PageLayout_124 from "./pages/teacher.create-live-test.pageLayout.tsx";
import Page_125 from "./pages/admin.contact-submissions.tsx";
import PageLayout_125 from "./pages/admin.contact-submissions.pageLayout.tsx";
import Page_126 from "./pages/exams.$examSlug.$pageSlug.tsx";
import PageLayout_126 from "./pages/exams.$examSlug.$pageSlug.pageLayout.tsx";
import Page_127 from "./pages/student.courses.$courseId.tsx";
import PageLayout_127 from "./pages/student.courses.$courseId.pageLayout.tsx";
import Page_128 from "./pages/teacher.test.$testId.edit.tsx";
import PageLayout_128 from "./pages/teacher.test.$testId.edit.pageLayout.tsx";
import Page_129 from "./pages/admin.exam-content.$examId.tsx";
import PageLayout_129 from "./pages/admin.exam-content.$examId.pageLayout.tsx";
import Page_130 from "./pages/admin.students.withdrawals.tsx";
import PageLayout_130 from "./pages/admin.students.withdrawals.pageLayout.tsx";
import Page_131 from "./pages/admin.teachers.withdrawals.tsx";
import PageLayout_131 from "./pages/admin.teachers.withdrawals.pageLayout.tsx";
import Page_132 from "./pages/compare.graphy-vs-testkart.tsx";
import PageLayout_132 from "./pages/compare.graphy-vs-testkart.pageLayout.tsx";
import Page_133 from "./pages/exams.$examSlug.mock-tests.tsx";
import PageLayout_133 from "./pages/exams.$examSlug.mock-tests.pageLayout.tsx";
import Page_134 from "./pages/portal.$testItemId.results.tsx";
import PageLayout_134 from "./pages/portal.$testItemId.results.pageLayout.tsx";
import Page_135 from "./pages/admin.notes.$productId.edit.tsx";
import PageLayout_135 from "./pages/admin.notes.$productId.edit.pageLayout.tsx";
import Page_136 from "./pages/admin.students.bank-details.tsx";
import PageLayout_136 from "./pages/admin.students.bank-details.pageLayout.tsx";
import Page_137 from "./pages/admin.teachers.bank-details.tsx";
import PageLayout_137 from "./pages/admin.teachers.bank-details.pageLayout.tsx";
import Page_138 from "./pages/certificates.$certificateId.tsx";
import PageLayout_138 from "./pages/certificates.$certificateId.pageLayout.tsx";
import Page_139 from "./pages/exams.$examSlug.eligibility.tsx";
import PageLayout_139 from "./pages/exams.$examSlug.eligibility.pageLayout.tsx";
import Page_140 from "./pages/exams.$examSlug.study-notes.tsx";
import PageLayout_140 from "./pages/exams.$examSlug.study-notes.pageLayout.tsx";
import Page_141 from "./pages/admin.bundles.$bundleId.edit.tsx";
import PageLayout_141 from "./pages/admin.bundles.$bundleId.edit.pageLayout.tsx";
import Page_142 from "./pages/admin.courses.$courseId.edit.tsx";
import PageLayout_142 from "./pages/admin.courses.$courseId.edit.pageLayout.tsx";
import Page_143 from "./pages/compare.learnyst-vs-testkart.tsx";
import PageLayout_143 from "./pages/compare.learnyst-vs-testkart.pageLayout.tsx";
import Page_144 from "./pages/compare.tagmango-vs-testkart.tsx";
import PageLayout_144 from "./pages/compare.tagmango-vs-testkart.pageLayout.tsx";
import Page_145 from "./pages/exams.$examSlug.exam-pattern.tsx";
import PageLayout_145 from "./pages/exams.$examSlug.exam-pattern.pageLayout.tsx";
import Page_146 from "./pages/student.shop.$productId.read.tsx";
import PageLayout_146 from "./pages/student.shop.$productId.read.pageLayout.tsx";
import Page_147 from "./pages/teacher.students.performance.tsx";
import PageLayout_147 from "./pages/teacher.students.performance.pageLayout.tsx";
import Page_148 from "./pages/teachers.sell-online-courses.tsx";
import PageLayout_148 from "./pages/teachers.sell-online-courses.pageLayout.tsx";
import Page_149 from "./pages/compare.classplus-vs-testkart.tsx";
import PageLayout_149 from "./pages/compare.classplus-vs-testkart.pageLayout.tsx";
import Page_150 from "./pages/student.tests.$enrolledTestId.tsx";
import PageLayout_150 from "./pages/student.tests.$enrolledTestId.pageLayout.tsx";
import Page_151 from "./pages/admin.test-series.$testId.edit.tsx";
import PageLayout_151 from "./pages/admin.test-series.$testId.edit.pageLayout.tsx";
import Page_152 from "./pages/teacher.bundles.$bundleId.edit.tsx";
import PageLayout_152 from "./pages/teacher.bundles.$bundleId.edit.pageLayout.tsx";
import Page_153 from "./pages/teacher.courses.$courseId.edit.tsx";
import PageLayout_153 from "./pages/teacher.courses.$courseId.edit.pageLayout.tsx";
import Page_154 from "./pages/teacher.create-test.basic-info.tsx";
import PageLayout_154 from "./pages/teacher.create-test.basic-info.pageLayout.tsx";
import Page_155 from "./pages/teachers.sell-digital-products.tsx";
import PageLayout_155 from "./pages/teachers.sell-digital-products.pageLayout.tsx";
import Page_156 from "./pages/teacher.products.$productId.edit.tsx";
import PageLayout_156 from "./pages/teacher.products.$productId.edit.pageLayout.tsx";
import Page_157 from "./pages/admin.live-tests.$liveTestId.edit.tsx";
import PageLayout_157 from "./pages/admin.live-tests.$liveTestId.edit.pageLayout.tsx";
import Page_158 from "./pages/teacher.create-test.$testId.review.tsx";
import PageLayout_158 from "./pages/teacher.create-test.$testId.review.pageLayout.tsx";
import Page_159 from "./pages/teacher.live-test.$liveTestId.edit.tsx";
import PageLayout_159 from "./pages/teacher.live-test.$liveTestId.edit.pageLayout.tsx";
import Page_160 from "./pages/teacher.create-test.$testId.test-items.tsx";
import PageLayout_160 from "./pages/teacher.create-test.$testId.test-items.pageLayout.tsx";
import Page_161 from "./pages/ugc-net-swmg-success-with-mukesh-goyal.tsx";
import PageLayout_161 from "./pages/ugc-net-swmg-success-with-mukesh-goyal.pageLayout.tsx";
import Page_162 from "./pages/teacher.live-test.$liveTestId.questions.tsx";
import PageLayout_162 from "./pages/teacher.live-test.$liveTestId.questions.pageLayout.tsx";
import Page_163 from "./pages/student.courses.$courseId.read.$lessonId.tsx";
import PageLayout_163 from "./pages/student.courses.$courseId.read.$lessonId.pageLayout.tsx";
import Page_164 from "./pages/teacher.courses.$courseId.lessons.$lessonId.tsx";
import PageLayout_164 from "./pages/teacher.courses.$courseId.lessons.$lessonId.pageLayout.tsx";
import Page_165 from "./pages/ugc-net-swmg-success-with-mukesh-goyal.reviews.tsx";
import PageLayout_165 from "./pages/ugc-net-swmg-success-with-mukesh-goyal.reviews.pageLayout.tsx";
import Page_166 from "./pages/admin.test-series.$testId.items.$itemId.questions.tsx";
import PageLayout_166 from "./pages/admin.test-series.$testId.items.$itemId.questions.pageLayout.tsx";
import Page_167 from "./pages/teacher.create-test.$testId.test-items.$itemId.preview.tsx";
import PageLayout_167 from "./pages/teacher.create-test.$testId.test-items.$itemId.preview.pageLayout.tsx";
import Page_168 from "./pages/teacher.create-test.$testId.test-items.$itemId.questions.tsx";
import PageLayout_168 from "./pages/teacher.create-test.$testId.test-items.$itemId.questions.pageLayout.tsx";
import Page_169 from "./pages/teacher.create-test.$testId.test-items.$itemId.questions.new.tsx";
import PageLayout_169 from "./pages/teacher.create-test.$testId.test-items.$itemId.questions.new.pageLayout.tsx";
import Page_170 from "./pages/teacher.create-test.$testId.test-items.$itemId.questions.$questionId.edit.tsx";
import PageLayout_170 from "./pages/teacher.create-test.$testId.test-items.$itemId.questions.$questionId.edit.pageLayout.tsx";
import Page_171 from "./pages/admin.content-reviews.bonus-claims.tsx";
import PageLayout_171 from "./pages/admin.content-reviews.bonus-claims.pageLayout.tsx";
import Page_172 from "./pages/teacher.creator-bonus.tsx";
import PageLayout_172 from "./pages/teacher.creator-bonus.pageLayout.tsx";
import Page_173 from "./pages/teacher.posts.tsx";
import PageLayout_173 from "./pages/teacher.posts.pageLayout.tsx";
import Page_174 from "./pages/teacher.organizations.tsx";
import PageLayout_174 from "./pages/teacher.organizations.pageLayout.tsx";
import Page_175 from "./pages/organisation.$orgSlug.tsx";
import PageLayout_175 from "./pages/organisation.$orgSlug.pageLayout.tsx";
import Page_176 from "./pages/school.$orgSlug.tsx";
import PageLayout_176 from "./pages/school.$orgSlug.pageLayout.tsx";
import Page_177 from "./pages/college.$orgSlug.tsx";
import PageLayout_177 from "./pages/college.$orgSlug.pageLayout.tsx";
import Page_178 from "./pages/coaching.$orgSlug.tsx";
import PageLayout_178 from "./pages/coaching.$orgSlug.pageLayout.tsx";
import Page_179 from "./pages/university.$orgSlug.tsx";
import PageLayout_179 from "./pages/university.$orgSlug.pageLayout.tsx";
import Page_180 from "./pages/teacher.organizations.$organizationId.edit.tsx";
import PageLayout_180 from "./pages/teacher.organizations.$organizationId.edit.pageLayout.tsx";
import Page_181 from "./pages/school.$orgSlug.$tab.tsx";
import PageLayout_181 from "./pages/school.$orgSlug.$tab.pageLayout.tsx";
import Page_182 from "./pages/college.$orgSlug.$tab.tsx";
import PageLayout_182 from "./pages/college.$orgSlug.$tab.pageLayout.tsx";
import Page_183 from "./pages/coaching.$orgSlug.$tab.tsx";
import PageLayout_183 from "./pages/coaching.$orgSlug.$tab.pageLayout.tsx";
import Page_184 from "./pages/university.$orgSlug.$tab.tsx";
import PageLayout_184 from "./pages/university.$orgSlug.$tab.pageLayout.tsx";
import Page_185 from "./pages/organisation.$orgSlug.$tab.tsx";
import PageLayout_185 from "./pages/organisation.$orgSlug.$tab.pageLayout.tsx";
import Page_186 from "./pages/admin.organizations.tsx";
import PageLayout_186 from "./pages/admin.organizations.pageLayout.tsx";
import Page_187 from "./pages/admin.organizations.$organizationId.tsx";
import PageLayout_187 from "./pages/admin.organizations.$organizationId.pageLayout.tsx";
import Page_188 from "./pages/live-test.tsx";
import PageLayout_188 from "./pages/live-test.pageLayout.tsx";
import Page_189 from "./pages/live-test.$liveTestSlug.tsx";
import PageLayout_189 from "./pages/live-test.$liveTestSlug.pageLayout.tsx";
import Page_190 from "./pages/mock-test.live.tsx";
import PageLayout_190 from "./pages/mock-test.live.pageLayout.tsx";
import Page_191 from "./pages/admin.current-affairs.tsx";
import PageLayout_191 from "./pages/admin.current-affairs.pageLayout.tsx";
import Page_192 from "./pages/admin.current-affairs.e.$id.tsx";
import PageLayout_192 from "./pages/admin.current-affairs.e.$id.pageLayout.tsx";
import Page_193 from "./pages/admin.current-affairs.preview.$id.tsx";
import PageLayout_193 from "./pages/admin.current-affairs.preview.$id.pageLayout.tsx";
import Page_194 from "./pages/current-affairs.tsx";
import PageLayout_194 from "./pages/current-affairs.pageLayout.tsx";
import Page_195 from "./pages/current-affairs.$digestSlug.tsx";
import PageLayout_195 from "./pages/current-affairs.$digestSlug.pageLayout.tsx";
import Page_196 from "./pages/admin.news.preview.$id.tsx";
import PageLayout_196 from "./pages/admin.news.preview.$id.pageLayout.tsx";
import Page_197 from "./pages/admin.news.tsx";
import PageLayout_197 from "./pages/admin.news.pageLayout.tsx";
import Page_198 from "./pages/admin.news.e.$id.tsx";
import PageLayout_198 from "./pages/admin.news.e.$id.pageLayout.tsx";
import Page_199 from "./pages/current-affairs.daily.tsx";
import PageLayout_199 from "./pages/current-affairs.daily.pageLayout.tsx";
import Page_200 from "./pages/current-affairs.weekly.tsx";
import PageLayout_200 from "./pages/current-affairs.weekly.pageLayout.tsx";
import Page_201 from "./pages/current-affairs.monthly.tsx";
import PageLayout_201 from "./pages/current-affairs.monthly.pageLayout.tsx";
import Page_202 from "./pages/exam-news.tsx";
import PageLayout_202 from "./pages/exam-news.pageLayout.tsx";
import Page_203 from "./pages/exam-news.page.$page.tsx";
import PageLayout_203 from "./pages/exam-news.page.$page.pageLayout.tsx";
import Page_204 from "./pages/exam-news.type.$type.tsx";
import PageLayout_204 from "./pages/exam-news.type.$type.pageLayout.tsx";
import Page_205 from "./pages/exam-news.type.$type.page.$page.tsx";
import PageLayout_205 from "./pages/exam-news.type.$type.page.$page.pageLayout.tsx";
import Page_206 from "./pages/exam-news.$slug.tsx";
import PageLayout_206 from "./pages/exam-news.$slug.pageLayout.tsx";
import Page_207 from "./pages/press.tsx";
import PageLayout_207 from "./pages/press.pageLayout.tsx";
import Page_208 from "./pages/press.$newsSlug.tsx";
import PageLayout_208 from "./pages/press.$newsSlug.pageLayout.tsx";
import Page_209 from "./pages/admin.press.tsx";
import PageLayout_209 from "./pages/admin.press.pageLayout.tsx";
import Page_210 from "./pages/admin.press.e.$id.tsx";
import PageLayout_210 from "./pages/admin.press.e.$id.pageLayout.tsx";
import Page_211 from "./pages/news-and-events.tsx";
import PageLayout_211 from "./pages/news-and-events.pageLayout.tsx";
import Page_212 from "./pages/news-and-events.$newsSlug.tsx";
import PageLayout_212 from "./pages/news-and-events.$newsSlug.pageLayout.tsx";
import Page_213 from "./pages/admin.news-and-events.tsx";
import PageLayout_213 from "./pages/admin.news-and-events.pageLayout.tsx";
import Page_214 from "./pages/admin.news-and-events.e.$id.tsx";
import PageLayout_214 from "./pages/admin.news-and-events.e.$id.pageLayout.tsx";
import Page_215 from "./pages/masterclass.tsx";
import PageLayout_215 from "./pages/masterclass.pageLayout.tsx";
import Page_216 from "./pages/masterclass.$slug.tsx";
import PageLayout_216 from "./pages/masterclass.$slug.pageLayout.tsx";
import Page_217 from "./pages/admin.masterclasses.tsx";
import PageLayout_217 from "./pages/admin.masterclasses.pageLayout.tsx";
import Page_218 from "./pages/admin.content-reviews.exam-bonus.tsx";
import PageLayout_218 from "./pages/admin.content-reviews.exam-bonus.pageLayout.tsx";
import Page_219 from "./pages/current-affairs.$type.$slug.tsx";
import PageLayout_219 from "./pages/current-affairs.$type.$slug.pageLayout.tsx";
import Page_220 from "./pages/mcp.tsx";
import PageLayout_220 from "./pages/mcp.pageLayout.tsx";
import Page_221 from "./pages/glossary.tsx";
import PageLayout_221 from "./pages/glossary.pageLayout.tsx";
import Page_222 from "./pages/glossary.$slug.tsx";
import PageLayout_222 from "./pages/glossary.$slug.pageLayout.tsx";
import Page_223 from "./pages/admin.glossary.tsx";
import PageLayout_223 from "./pages/admin.glossary.pageLayout.tsx";
import Page_224 from "./pages/admin.glossary.preview.$id.tsx";
import PageLayout_224 from "./pages/admin.glossary.preview.$id.pageLayout.tsx";
import Page_225 from "./pages/admin.glossary.e.$id.tsx";
import PageLayout_225 from "./pages/admin.glossary.e.$id.pageLayout.tsx";
import Page_226 from "./pages/student.tests.leaderboards.tsx";
import PageLayout_226 from "./pages/student.tests.leaderboards.pageLayout.tsx";
import Page_227 from "./pages/student.tests.$enrolledTestId.leaderboard.$testItemId.tsx";
import PageLayout_227 from "./pages/student.tests.$enrolledTestId.leaderboard.$testItemId.pageLayout.tsx";
import Page_228 from "./pages/admin.spin-win.tsx";
import PageLayout_228 from "./pages/admin.spin-win.pageLayout.tsx";
import Page_229 from "./pages/admin.spin-win.$campaignId.tsx";
import PageLayout_229 from "./pages/admin.spin-win.$campaignId.pageLayout.tsx";
import Page_230 from "./pages/student.coupons.tsx";
import PageLayout_230 from "./pages/student.coupons.pageLayout.tsx";
import Page_231 from "./pages/govt-exams-calendar.tsx";
import PageLayout_231 from "./pages/govt-exams-calendar.pageLayout.tsx";
import Page_232 from "./pages/admin.govt-exams-calendar.tsx";
import PageLayout_232 from "./pages/admin.govt-exams-calendar.pageLayout.tsx";
import Page_233 from "./pages/admin.govt-exams-calendar.exam.$id.tsx";
import PageLayout_233 from "./pages/admin.govt-exams-calendar.exam.$id.pageLayout.tsx";
import Page_234 from "./pages/admin.govt-exams-calendar.content.tsx";
import PageLayout_234 from "./pages/admin.govt-exams-calendar.content.pageLayout.tsx";
import Page_235 from "./pages/admin.govt-exams-calendar.preview-frame.tsx";
import PageLayout_235 from "./pages/admin.govt-exams-calendar.preview-frame.pageLayout.tsx";
import Page_236 from "./pages/admin.govt-exams-calendar.preview.tsx";
import PageLayout_236 from "./pages/admin.govt-exams-calendar.preview.pageLayout.tsx";
import Page_237 from "./pages/app.tsx";
import PageLayout_237 from "./pages/app.pageLayout.tsx";
import Page_238 from "./pages/content-guidelines.tsx";
import PageLayout_238 from "./pages/content-guidelines.pageLayout.tsx";
import Page_239 from "./pages/account-suspension.tsx";
import PageLayout_239 from "./pages/account-suspension.pageLayout.tsx";
import Page_240 from "./pages/login-link.tsx";
import PageLayout_240 from "./pages/login-link.pageLayout.tsx";
import Page_241 from "./pages/admin.autopilot.tsx";
import PageLayout_241 from "./pages/admin.autopilot.pageLayout.tsx";
import Page_242 from "./pages/admin.tcoins.tsx";
import PageLayout_242 from "./pages/admin.tcoins.pageLayout.tsx";
import Page_243 from "./pages/pay.$token.tsx";
import PageLayout_243 from "./pages/pay.$token.pageLayout.tsx";
import Page_244 from "./pages/pay-status.tsx";
import PageLayout_244 from "./pages/pay-status.pageLayout.tsx";
import Page_245 from "./pages/admin.live-lessons.tsx";
import PageLayout_245 from "./pages/admin.live-lessons.pageLayout.tsx";
import Page_246 from "./pages/teacher.mentorship.tsx";
import PageLayout_246 from "./pages/teacher.mentorship.pageLayout.tsx";
import Page_247 from "./pages/teacher.mentorship.bookings.tsx";
import PageLayout_247 from "./pages/teacher.mentorship.bookings.pageLayout.tsx";
import Page_248 from "./pages/live-teaching.tsx";
import PageLayout_248 from "./pages/live-teaching.pageLayout.tsx";
import Page_249 from "./pages/live-teaching.group.$id.tsx";
import PageLayout_249 from "./pages/live-teaching.group.$id.pageLayout.tsx";
import Page_250 from "./pages/student.live-teaching.tsx";
import PageLayout_250 from "./pages/student.live-teaching.pageLayout.tsx";
import Page_251 from "./pages/mentorship.classroom.booking.$id.tsx";
import PageLayout_251 from "./pages/mentorship.classroom.booking.$id.pageLayout.tsx";
import Page_252 from "./pages/mentorship.classroom.group.$id.tsx";
import PageLayout_252 from "./pages/mentorship.classroom.group.$id.pageLayout.tsx";
import Page_253 from "./pages/mock-test.live.$liveTestSlug.tsx";
import PageLayout_253 from "./pages/mock-test.live.$liveTestSlug.pageLayout.tsx";
import Page_254 from "./pages/course.live.tsx";
import PageLayout_254 from "./pages/course.live.pageLayout.tsx";
import Page_255 from "./pages/course.live.$id.tsx";
import PageLayout_255 from "./pages/course.live.$id.pageLayout.tsx";
import Page_256 from "./pages/expert.tsx";
import PageLayout_256 from "./pages/expert.pageLayout.tsx";
import Page_257 from "./pages/admin.teachers.live-teaching.tsx";
import PageLayout_257 from "./pages/admin.teachers.live-teaching.pageLayout.tsx";
import Page_258 from "./pages/live-teaching.book.$teacherSlug.tsx";
import PageLayout_258 from "./pages/live-teaching.book.$teacherSlug.pageLayout.tsx";
import Page_259 from "./pages/admin.content-reports.tsx";
import PageLayout_259 from "./pages/admin.content-reports.pageLayout.tsx";
import Page_260 from "./pages/teacher.live-courses.tsx";
import PageLayout_260 from "./pages/teacher.live-courses.pageLayout.tsx";
import Page_261 from "./pages/teacher.live-courses.$id.tsx";
import PageLayout_261 from "./pages/teacher.live-courses.$id.pageLayout.tsx";
import Page_262 from "./pages/live-courses.$slug.tsx";
import PageLayout_262 from "./pages/live-courses.$slug.pageLayout.tsx";
import Page_263 from "./pages/student.live-courses.tsx";
import PageLayout_263 from "./pages/student.live-courses.pageLayout.tsx";
import Page_264 from "./pages/student.live-courses.$id.tsx";
import PageLayout_264 from "./pages/student.live-courses.$id.pageLayout.tsx";
import Page_265 from "./pages/admin.live-courses.tsx";
import PageLayout_265 from "./pages/admin.live-courses.pageLayout.tsx";
import Page_266 from "./pages/admin.live-courses.$id.tsx";
import PageLayout_266 from "./pages/admin.live-courses.$id.pageLayout.tsx";
import Page_267 from "./pages/admin.price-history.tsx";
import PageLayout_267 from "./pages/admin.price-history.pageLayout.tsx";
import Page_268 from "./pages/sell.bundles.tsx";
import PageLayout_268 from "./pages/sell.bundles.pageLayout.tsx";
import Page_269 from "./pages/admin.help.tsx";
import PageLayout_269 from "./pages/admin.help.pageLayout.tsx";
import Page_270 from "./pages/student.affiliate.tsx";
import PageLayout_270 from "./pages/student.affiliate.pageLayout.tsx";
import Page_271 from "./pages/admin.affiliates.tsx";
import PageLayout_271 from "./pages/admin.affiliates.pageLayout.tsx";
import Page_272 from "./pages/teacher.affiliate.tsx";
import PageLayout_272 from "./pages/teacher.affiliate.pageLayout.tsx";
import Page_273 from "./pages/affiliate-partner-program.tsx";
import PageLayout_273 from "./pages/affiliate-partner-program.pageLayout.tsx";
import Page_274 from "./pages/affiliate-policy.tsx";
import PageLayout_274 from "./pages/affiliate-policy.pageLayout.tsx";
import Page_275 from "./pages/admin.exam-spotlights.tsx";
import PageLayout_275 from "./pages/admin.exam-spotlights.pageLayout.tsx";

if (!window.requestIdleCallback) {
  window.requestIdleCallback = (cb) => {
    setTimeout(cb, 1);
  };
}

import "./base.css";

const fileNameToRoute = new Map([["./pages/$.tsx","/*"],["./pages/blog.tsx","/blog"],["./pages/cart.tsx","/cart"],["./pages/demo.tsx","/demo"],["./pages/help.tsx","/help"],["./pages/sell.tsx","/sell"],["./pages/about.tsx","/about"],["./pages/admin.tsx","/admin"],["./pages/exams.tsx","/exams"],["./pages/login.tsx","/login"],["./pages/teach.tsx","/teach"],["./pages/terms.tsx","/terms"],["./pages/_index.tsx","/"],["./pages/course.tsx","/course"],["./pages/refund.tsx","/refund"],["./pages/search.tsx","/search"],["./pages/signup.tsx","/signup"],["./pages/bundles.tsx","/bundles"],["./pages/careers.tsx","/careers"],["./pages/contact.tsx","/contact"],["./pages/privacy.tsx","/privacy"],["./pages/teachers.tsx","/teachers"],["./pages/mock-test.tsx","/mock-test"],["./pages/admin.blog.tsx","/admin/blog"],["./pages/admin.login.tsx","/admin/login"],["./pages/admin.notes.tsx","/admin/notes"],["./pages/admin.sales.tsx","/admin/sales"],["./pages/study-notes.tsx","/study-notes"],["./pages/sell.courses.tsx","/sell/courses"],["./pages/student.live.tsx","/student/live"],["./pages/student.shop.tsx","/student/shop"],["./pages/admin.bundles.tsx","/admin/bundles"],["./pages/admin.careers.tsx","/admin/careers"],["./pages/admin.content.tsx","/admin/content"],["./pages/admin.courses.tsx","/admin/courses"],["./pages/admin.finance.tsx","/admin/finance"],["./pages/admin.profile.tsx","/admin/profile"],["./pages/admin.support.tsx","/admin/support"],["./pages/app-turnstile.tsx","/app-turnstile"],["./pages/close-account.tsx","/close-account"],["./pages/student.tests.tsx","/student/tests"],["./pages/teacher.login.tsx","/teacher/login"],["./pages/teacher.trash.tsx","/teacher/trash"],["./pages/verify-mobile.tsx","/verify-mobile"],["./pages/admin.ai-usage.tsx","/admin/ai-usage"],["./pages/admin.api-docs.tsx","/admin/api-docs"],["./pages/admin.settings.tsx","/admin/settings"],["./pages/admin.students.tsx","/admin/students"],["./pages/admin.teachers.tsx","/admin/teachers"],["./pages/blog.$blogSlug.tsx","/blog/:blogSlug"],["./pages/order.$orderId.tsx","/order/:orderId"],["./pages/sell.mock-test.tsx","/sell/mock-test"],["./pages/student.orders.tsx","/student/orders"],["./pages/student.wallet.tsx","/student/wallet"],["./pages/teacher.assets.tsx","/teacher/assets"],["./pages/teacher.signup.tsx","/teacher/signup"],["./pages/admin.catalogue.tsx","/admin/catalogue"],["./pages/admin.dashboard.tsx","/admin/dashboard"],["./pages/exams.$examSlug.tsx","/exams/:examSlug"],["./pages/student.courses.tsx","/student/courses"],["./pages/student.profile.tsx","/student/profile"],["./pages/teacher.bundles.tsx","/teacher/bundles"],["./pages/teacher.courses.tsx","/teacher/courses"],["./pages/teacher.reviews.tsx","/teacher/reviews"],["./pages/teacher.support.tsx","/teacher/support"],["./pages/admin.blog.e.$id.tsx","/admin/blog/e/:id"],["./pages/admin.live-tests.tsx","/admin/live-tests"],["./pages/payment.callback.tsx","/payment/callback"],["./pages/teacher.earnings.tsx","/teacher/earnings"],["./pages/teacher.products.tsx","/teacher/products"],["./pages/teacher.settings.tsx","/teacher/settings"],["./pages/teacher.students.tsx","/teacher/students"],["./pages/admin.test-series.tsx","/admin/test-series"],["./pages/ai-quiz-generator.tsx","/ai-quiz-generator"],["./pages/courses.$courseId.tsx","/courses/:courseId"],["./pages/email.unsubscribe.tsx","/email/unsubscribe"],["./pages/help.$articleSlug.tsx","/help/:articleSlug"],["./pages/student.dashboard.tsx","/student/dashboard"],["./pages/teacher.analytics.tsx","/teacher/analytics"],["./pages/teacher.dashboard.tsx","/teacher/dashboard"],["./pages/admin.ai-questions.tsx","/admin/ai-questions"],["./pages/admin.exam-content.tsx","/admin/exam-content"],["./pages/admin.static-pages.tsx","/admin/static-pages"],["./pages/admin.transactions.tsx","/admin/transactions"],["./pages/course.$courseSlug.tsx","/course/:courseSlug"],["./pages/portal.$testItemId.tsx","/portal/:testItemId"],["./pages/teacher.live-tests.tsx","/teacher/live-tests"],["./pages/teacher.onboarding.tsx","/teacher/onboarding"],["./pages/admin.blog.category.tsx","/admin/blog/category"],["./pages/admin.blog.comments.tsx","/admin/blog/comments"],["./pages/admin.subscriptions.tsx","/admin/subscriptions"],["./pages/bundles.$bundleSlug.tsx","/bundles/:bundleSlug"],["./pages/careers.$careerSlug.tsx","/careers/:careerSlug"],["./pages/expert.$teacherSlug.tsx","/expert/:teacherSlug"],["./pages/mock-test.$testSlug.tsx","/mock-test/:testSlug"],["./pages/sell.host-live-exam.tsx","/sell/host-live-exam"],["./pages/teacher.create-test.tsx","/teacher/create-test"],["./pages/teacher.promo-codes.tsx","/teacher/promo-codes"],["./pages/teacher.test-series.tsx","/teacher/test-series"],["./pages/admin.reset-password.tsx","/admin/reset-password"],["./pages/student.certificates.tsx","/student/certificates"],["./pages/teacher.edit-profile.tsx","/teacher/edit-profile"],["./pages/teacher.subscription.tsx","/teacher/subscription"],["./pages/admin.content-reviews.tsx","/admin/content-reviews"],["./pages/admin.email-templates.tsx","/admin/email-templates"],["./pages/admin.forgot-password.tsx","/admin/forgot-password"],["./pages/sell.study-notes-pdfs.tsx","/sell/study-notes-pdfs"],["./pages/study-notes.$noteSlug.tsx","/study-notes/:noteSlug"],["./pages/teacher.question-bank.tsx","/teacher/question-bank"],["./pages/admin.deleted-accounts.tsx","/admin/deleted-accounts"],["./pages/ai-mock-test-generator.tsx","/ai-mock-test-generator"],["./pages/exams.$examSlug.cutoff.tsx","/exams/:examSlug/cutoff"],["./pages/teacher.bundles.create.tsx","/teacher/bundles/create"],["./pages/teacher.courses.create.tsx","/teacher/courses/create"],["./pages/admin.preview.$type.$id.tsx","/admin/preview/:type/:id"],["./pages/admin.teachers.earnings.tsx","/admin/teachers/earnings"],["./pages/exams.$examSlug.bundles.tsx","/exams/:examSlug/bundles"],["./pages/exams.$examSlug.courses.tsx","/exams/:examSlug/courses"],["./pages/live-portal.$liveTestId.tsx","/live-portal/:liveTestId"],["./pages/student.shop.$productId.tsx","/student/shop/:productId"],["./pages/teacher.products.create.tsx","/teacher/products/create"],["./pages/teachers.live-mock-test.tsx","/teachers/live-mock-test"],["./pages/admin.teachers.inquiries.tsx","/admin/teachers/inquiries"],["./pages/exams.$examSlug.syllabus.tsx","/exams/:examSlug/syllabus"],["./pages/teacher.create-live-test.tsx","/teacher/create-live-test"],["./pages/admin.contact-submissions.tsx","/admin/contact-submissions"],["./pages/exams.$examSlug.$pageSlug.tsx","/exams/:examSlug/:pageSlug"],["./pages/student.courses.$courseId.tsx","/student/courses/:courseId"],["./pages/teacher.test.$testId.edit.tsx","/teacher/test/:testId/edit"],["./pages/admin.exam-content.$examId.tsx","/admin/exam-content/:examId"],["./pages/admin.students.withdrawals.tsx","/admin/students/withdrawals"],["./pages/admin.teachers.withdrawals.tsx","/admin/teachers/withdrawals"],["./pages/compare.graphy-vs-testkart.tsx","/compare/graphy-vs-testkart"],["./pages/exams.$examSlug.mock-tests.tsx","/exams/:examSlug/mock-tests"],["./pages/portal.$testItemId.results.tsx","/portal/:testItemId/results"],["./pages/admin.notes.$productId.edit.tsx","/admin/notes/:productId/edit"],["./pages/admin.students.bank-details.tsx","/admin/students/bank-details"],["./pages/admin.teachers.bank-details.tsx","/admin/teachers/bank-details"],["./pages/certificates.$certificateId.tsx","/certificates/:certificateId"],["./pages/exams.$examSlug.eligibility.tsx","/exams/:examSlug/eligibility"],["./pages/exams.$examSlug.study-notes.tsx","/exams/:examSlug/study-notes"],["./pages/admin.bundles.$bundleId.edit.tsx","/admin/bundles/:bundleId/edit"],["./pages/admin.courses.$courseId.edit.tsx","/admin/courses/:courseId/edit"],["./pages/compare.learnyst-vs-testkart.tsx","/compare/learnyst-vs-testkart"],["./pages/compare.tagmango-vs-testkart.tsx","/compare/tagmango-vs-testkart"],["./pages/exams.$examSlug.exam-pattern.tsx","/exams/:examSlug/exam-pattern"],["./pages/student.shop.$productId.read.tsx","/student/shop/:productId/read"],["./pages/teacher.students.performance.tsx","/teacher/students/performance"],["./pages/teachers.sell-online-courses.tsx","/teachers/sell-online-courses"],["./pages/compare.classplus-vs-testkart.tsx","/compare/classplus-vs-testkart"],["./pages/student.tests.$enrolledTestId.tsx","/student/tests/:enrolledTestId"],["./pages/admin.test-series.$testId.edit.tsx","/admin/test-series/:testId/edit"],["./pages/teacher.bundles.$bundleId.edit.tsx","/teacher/bundles/:bundleId/edit"],["./pages/teacher.courses.$courseId.edit.tsx","/teacher/courses/:courseId/edit"],["./pages/teacher.create-test.basic-info.tsx","/teacher/create-test/basic-info"],["./pages/teachers.sell-digital-products.tsx","/teachers/sell-digital-products"],["./pages/teacher.products.$productId.edit.tsx","/teacher/products/:productId/edit"],["./pages/admin.live-tests.$liveTestId.edit.tsx","/admin/live-tests/:liveTestId/edit"],["./pages/teacher.create-test.$testId.review.tsx","/teacher/create-test/:testId/review"],["./pages/teacher.live-test.$liveTestId.edit.tsx","/teacher/live-test/:liveTestId/edit"],["./pages/teacher.create-test.$testId.test-items.tsx","/teacher/create-test/:testId/test-items"],["./pages/ugc-net-swmg-success-with-mukesh-goyal.tsx","/ugc-net-swmg-success-with-mukesh-goyal"],["./pages/teacher.live-test.$liveTestId.questions.tsx","/teacher/live-test/:liveTestId/questions"],["./pages/student.courses.$courseId.read.$lessonId.tsx","/student/courses/:courseId/read/:lessonId"],["./pages/teacher.courses.$courseId.lessons.$lessonId.tsx","/teacher/courses/:courseId/lessons/:lessonId"],["./pages/ugc-net-swmg-success-with-mukesh-goyal.reviews.tsx","/ugc-net-swmg-success-with-mukesh-goyal/reviews"],["./pages/admin.test-series.$testId.items.$itemId.questions.tsx","/admin/test-series/:testId/items/:itemId/questions"],["./pages/teacher.create-test.$testId.test-items.$itemId.preview.tsx","/teacher/create-test/:testId/test-items/:itemId/preview"],["./pages/teacher.create-test.$testId.test-items.$itemId.questions.tsx","/teacher/create-test/:testId/test-items/:itemId/questions"],["./pages/teacher.create-test.$testId.test-items.$itemId.questions.new.tsx","/teacher/create-test/:testId/test-items/:itemId/questions/new"],["./pages/teacher.create-test.$testId.test-items.$itemId.questions.$questionId.edit.tsx","/teacher/create-test/:testId/test-items/:itemId/questions/:questionId/edit"],["./pages/admin.content-reviews.bonus-claims.tsx","/admin/content-reviews/bonus-claims"],["./pages/teacher.creator-bonus.tsx","/teacher/creator-bonus"],["./pages/teacher.posts.tsx","/teacher/posts"],["./pages/teacher.organizations.tsx","/teacher/organizations"],["./pages/organisation.$orgSlug.tsx","/organisation/:orgSlug"],["./pages/school.$orgSlug.tsx","/school/:orgSlug"],["./pages/college.$orgSlug.tsx","/college/:orgSlug"],["./pages/coaching.$orgSlug.tsx","/coaching/:orgSlug"],["./pages/university.$orgSlug.tsx","/university/:orgSlug"],["./pages/teacher.organizations.$organizationId.edit.tsx","/teacher/organizations/:organizationId/edit"],["./pages/school.$orgSlug.$tab.tsx","/school/:orgSlug/:tab"],["./pages/college.$orgSlug.$tab.tsx","/college/:orgSlug/:tab"],["./pages/coaching.$orgSlug.$tab.tsx","/coaching/:orgSlug/:tab"],["./pages/university.$orgSlug.$tab.tsx","/university/:orgSlug/:tab"],["./pages/organisation.$orgSlug.$tab.tsx","/organisation/:orgSlug/:tab"],["./pages/admin.organizations.tsx","/admin/organizations"],["./pages/admin.organizations.$organizationId.tsx","/admin/organizations/:organizationId"],["./pages/live-test.tsx","/live-test"],["./pages/live-test.$liveTestSlug.tsx","/live-test/:liveTestSlug"],["./pages/mock-test.live.tsx","/mock-test/live"],["./pages/admin.current-affairs.tsx","/admin/current-affairs"],["./pages/admin.current-affairs.e.$id.tsx","/admin/current-affairs/e/:id"],["./pages/admin.current-affairs.preview.$id.tsx","/admin/current-affairs/preview/:id"],["./pages/current-affairs.tsx","/current-affairs"],["./pages/current-affairs.$digestSlug.tsx","/current-affairs/:digestSlug"],["./pages/admin.news.preview.$id.tsx","/admin/news/preview/:id"],["./pages/admin.news.tsx","/admin/news"],["./pages/admin.news.e.$id.tsx","/admin/news/e/:id"],["./pages/current-affairs.daily.tsx","/current-affairs/daily"],["./pages/current-affairs.weekly.tsx","/current-affairs/weekly"],["./pages/current-affairs.monthly.tsx","/current-affairs/monthly"],["./pages/exam-news.tsx","/exam-news"],["./pages/exam-news.page.$page.tsx","/exam-news/page/:page"],["./pages/exam-news.type.$type.tsx","/exam-news/type/:type"],["./pages/exam-news.type.$type.page.$page.tsx","/exam-news/type/:type/page/:page"],["./pages/exam-news.$slug.tsx","/exam-news/:slug"],["./pages/press.tsx","/press"],["./pages/press.$newsSlug.tsx","/press/:newsSlug"],["./pages/admin.press.tsx","/admin/press"],["./pages/admin.press.e.$id.tsx","/admin/press/e/:id"],["./pages/news-and-events.tsx","/news-and-events"],["./pages/news-and-events.$newsSlug.tsx","/news-and-events/:newsSlug"],["./pages/admin.news-and-events.tsx","/admin/news-and-events"],["./pages/admin.news-and-events.e.$id.tsx","/admin/news-and-events/e/:id"],["./pages/masterclass.tsx","/masterclass"],["./pages/masterclass.$slug.tsx","/masterclass/:slug"],["./pages/admin.masterclasses.tsx","/admin/masterclasses"],["./pages/admin.content-reviews.exam-bonus.tsx","/admin/content-reviews/exam-bonus"],["./pages/current-affairs.$type.$slug.tsx","/current-affairs/:type/:slug"],["./pages/mcp.tsx","/mcp"],["./pages/glossary.tsx","/glossary"],["./pages/glossary.$slug.tsx","/glossary/:slug"],["./pages/admin.glossary.tsx","/admin/glossary"],["./pages/admin.glossary.preview.$id.tsx","/admin/glossary/preview/:id"],["./pages/admin.glossary.e.$id.tsx","/admin/glossary/e/:id"],["./pages/student.tests.leaderboards.tsx","/student/tests/leaderboards"],["./pages/student.tests.$enrolledTestId.leaderboard.$testItemId.tsx","/student/tests/:enrolledTestId/leaderboard/:testItemId"],["./pages/admin.spin-win.tsx","/admin/spin-win"],["./pages/admin.spin-win.$campaignId.tsx","/admin/spin-win/:campaignId"],["./pages/student.coupons.tsx","/student/coupons"],["./pages/govt-exams-calendar.tsx","/govt-exams-calendar"],["./pages/admin.govt-exams-calendar.tsx","/admin/govt-exams-calendar"],["./pages/admin.govt-exams-calendar.exam.$id.tsx","/admin/govt-exams-calendar/exam/:id"],["./pages/admin.govt-exams-calendar.content.tsx","/admin/govt-exams-calendar/content"],["./pages/admin.govt-exams-calendar.preview-frame.tsx","/admin/govt-exams-calendar/preview-frame"],["./pages/admin.govt-exams-calendar.preview.tsx","/admin/govt-exams-calendar/preview"],["./pages/app.tsx","/app"],["./pages/content-guidelines.tsx","/content-guidelines"],["./pages/account-suspension.tsx","/account-suspension"],["./pages/login-link.tsx","/login-link"],["./pages/admin.autopilot.tsx","/admin/autopilot"],["./pages/admin.tcoins.tsx","/admin/tcoins"],["./pages/pay.$token.tsx","/pay/:token"],["./pages/pay-status.tsx","/pay-status"],["./pages/admin.live-lessons.tsx","/admin/live-lessons"],["./pages/teacher.mentorship.tsx","/teacher/mentorship"],["./pages/teacher.mentorship.bookings.tsx","/teacher/mentorship/bookings"],["./pages/live-teaching.tsx","/live-teaching"],["./pages/live-teaching.group.$id.tsx","/live-teaching/group/:id"],["./pages/student.live-teaching.tsx","/student/live-teaching"],["./pages/mentorship.classroom.booking.$id.tsx","/mentorship/classroom/booking/:id"],["./pages/mentorship.classroom.group.$id.tsx","/mentorship/classroom/group/:id"],["./pages/mock-test.live.$liveTestSlug.tsx","/mock-test/live/:liveTestSlug"],["./pages/course.live.tsx","/course/live"],["./pages/course.live.$id.tsx","/course/live/:id"],["./pages/expert.tsx","/expert"],["./pages/admin.teachers.live-teaching.tsx","/admin/teachers/live-teaching"],["./pages/live-teaching.book.$teacherSlug.tsx","/live-teaching/book/:teacherSlug"],["./pages/admin.content-reports.tsx","/admin/content-reports"],["./pages/teacher.live-courses.tsx","/teacher/live-courses"],["./pages/teacher.live-courses.$id.tsx","/teacher/live-courses/:id"],["./pages/live-courses.$slug.tsx","/live-courses/:slug"],["./pages/student.live-courses.tsx","/student/live-courses"],["./pages/student.live-courses.$id.tsx","/student/live-courses/:id"],["./pages/admin.live-courses.tsx","/admin/live-courses"],["./pages/admin.live-courses.$id.tsx","/admin/live-courses/:id"],["./pages/admin.price-history.tsx","/admin/price-history"],["./pages/sell.bundles.tsx","/sell/bundles"],["./pages/admin.help.tsx","/admin/help"],["./pages/student.affiliate.tsx","/student/affiliate"],["./pages/admin.affiliates.tsx","/admin/affiliates"],["./pages/teacher.affiliate.tsx","/teacher/affiliate"],["./pages/affiliate-partner-program.tsx","/affiliate-partner-program"],["./pages/affiliate-policy.tsx","/affiliate-policy"],["./pages/admin.exam-spotlights.tsx","/admin/exam-spotlights"]]);
const fileNameToComponent = new Map([
    ["./pages/$.tsx", Page_0],
["./pages/blog.tsx", Page_1],
["./pages/cart.tsx", Page_2],
["./pages/demo.tsx", Page_3],
["./pages/help.tsx", Page_4],
["./pages/sell.tsx", Page_5],
["./pages/about.tsx", Page_6],
["./pages/admin.tsx", Page_7],
["./pages/exams.tsx", Page_8],
["./pages/login.tsx", Page_9],
["./pages/teach.tsx", Page_10],
["./pages/terms.tsx", Page_11],
["./pages/_index.tsx", Page_12],
["./pages/course.tsx", Page_13],
["./pages/refund.tsx", Page_14],
["./pages/search.tsx", Page_15],
["./pages/signup.tsx", Page_16],
["./pages/bundles.tsx", Page_17],
["./pages/careers.tsx", Page_18],
["./pages/contact.tsx", Page_19],
["./pages/privacy.tsx", Page_20],
["./pages/teachers.tsx", Page_21],
["./pages/mock-test.tsx", Page_22],
["./pages/admin.blog.tsx", Page_23],
["./pages/admin.login.tsx", Page_24],
["./pages/admin.notes.tsx", Page_25],
["./pages/admin.sales.tsx", Page_26],
["./pages/study-notes.tsx", Page_27],
["./pages/sell.courses.tsx", Page_28],
["./pages/student.live.tsx", Page_29],
["./pages/student.shop.tsx", Page_30],
["./pages/admin.bundles.tsx", Page_31],
["./pages/admin.careers.tsx", Page_32],
["./pages/admin.content.tsx", Page_33],
["./pages/admin.courses.tsx", Page_34],
["./pages/admin.finance.tsx", Page_35],
["./pages/admin.profile.tsx", Page_36],
["./pages/admin.support.tsx", Page_37],
["./pages/app-turnstile.tsx", Page_38],
["./pages/close-account.tsx", Page_39],
["./pages/student.tests.tsx", Page_40],
["./pages/teacher.login.tsx", Page_41],
["./pages/teacher.trash.tsx", Page_42],
["./pages/verify-mobile.tsx", Page_43],
["./pages/admin.ai-usage.tsx", Page_44],
["./pages/admin.api-docs.tsx", Page_45],
["./pages/admin.settings.tsx", Page_46],
["./pages/admin.students.tsx", Page_47],
["./pages/admin.teachers.tsx", Page_48],
["./pages/blog.$blogSlug.tsx", Page_49],
["./pages/order.$orderId.tsx", Page_50],
["./pages/sell.mock-test.tsx", Page_51],
["./pages/student.orders.tsx", Page_52],
["./pages/student.wallet.tsx", Page_53],
["./pages/teacher.assets.tsx", Page_54],
["./pages/teacher.signup.tsx", Page_55],
["./pages/admin.catalogue.tsx", Page_56],
["./pages/admin.dashboard.tsx", Page_57],
["./pages/exams.$examSlug.tsx", Page_58],
["./pages/student.courses.tsx", Page_59],
["./pages/student.profile.tsx", Page_60],
["./pages/teacher.bundles.tsx", Page_61],
["./pages/teacher.courses.tsx", Page_62],
["./pages/teacher.reviews.tsx", Page_63],
["./pages/teacher.support.tsx", Page_64],
["./pages/admin.blog.e.$id.tsx", Page_65],
["./pages/admin.live-tests.tsx", Page_66],
["./pages/payment.callback.tsx", Page_67],
["./pages/teacher.earnings.tsx", Page_68],
["./pages/teacher.products.tsx", Page_69],
["./pages/teacher.settings.tsx", Page_70],
["./pages/teacher.students.tsx", Page_71],
["./pages/admin.test-series.tsx", Page_72],
["./pages/ai-quiz-generator.tsx", Page_73],
["./pages/courses.$courseId.tsx", Page_74],
["./pages/email.unsubscribe.tsx", Page_75],
["./pages/help.$articleSlug.tsx", Page_76],
["./pages/student.dashboard.tsx", Page_77],
["./pages/teacher.analytics.tsx", Page_78],
["./pages/teacher.dashboard.tsx", Page_79],
["./pages/admin.ai-questions.tsx", Page_80],
["./pages/admin.exam-content.tsx", Page_81],
["./pages/admin.static-pages.tsx", Page_82],
["./pages/admin.transactions.tsx", Page_83],
["./pages/course.$courseSlug.tsx", Page_84],
["./pages/portal.$testItemId.tsx", Page_85],
["./pages/teacher.live-tests.tsx", Page_86],
["./pages/teacher.onboarding.tsx", Page_87],
["./pages/admin.blog.category.tsx", Page_88],
["./pages/admin.blog.comments.tsx", Page_89],
["./pages/admin.subscriptions.tsx", Page_90],
["./pages/bundles.$bundleSlug.tsx", Page_91],
["./pages/careers.$careerSlug.tsx", Page_92],
["./pages/expert.$teacherSlug.tsx", Page_93],
["./pages/mock-test.$testSlug.tsx", Page_94],
["./pages/sell.host-live-exam.tsx", Page_95],
["./pages/teacher.create-test.tsx", Page_96],
["./pages/teacher.promo-codes.tsx", Page_97],
["./pages/teacher.test-series.tsx", Page_98],
["./pages/admin.reset-password.tsx", Page_99],
["./pages/student.certificates.tsx", Page_100],
["./pages/teacher.edit-profile.tsx", Page_101],
["./pages/teacher.subscription.tsx", Page_102],
["./pages/admin.content-reviews.tsx", Page_103],
["./pages/admin.email-templates.tsx", Page_104],
["./pages/admin.forgot-password.tsx", Page_105],
["./pages/sell.study-notes-pdfs.tsx", Page_106],
["./pages/study-notes.$noteSlug.tsx", Page_107],
["./pages/teacher.question-bank.tsx", Page_108],
["./pages/admin.deleted-accounts.tsx", Page_109],
["./pages/ai-mock-test-generator.tsx", Page_110],
["./pages/exams.$examSlug.cutoff.tsx", Page_111],
["./pages/teacher.bundles.create.tsx", Page_112],
["./pages/teacher.courses.create.tsx", Page_113],
["./pages/admin.preview.$type.$id.tsx", Page_114],
["./pages/admin.teachers.earnings.tsx", Page_115],
["./pages/exams.$examSlug.bundles.tsx", Page_116],
["./pages/exams.$examSlug.courses.tsx", Page_117],
["./pages/live-portal.$liveTestId.tsx", Page_118],
["./pages/student.shop.$productId.tsx", Page_119],
["./pages/teacher.products.create.tsx", Page_120],
["./pages/teachers.live-mock-test.tsx", Page_121],
["./pages/admin.teachers.inquiries.tsx", Page_122],
["./pages/exams.$examSlug.syllabus.tsx", Page_123],
["./pages/teacher.create-live-test.tsx", Page_124],
["./pages/admin.contact-submissions.tsx", Page_125],
["./pages/exams.$examSlug.$pageSlug.tsx", Page_126],
["./pages/student.courses.$courseId.tsx", Page_127],
["./pages/teacher.test.$testId.edit.tsx", Page_128],
["./pages/admin.exam-content.$examId.tsx", Page_129],
["./pages/admin.students.withdrawals.tsx", Page_130],
["./pages/admin.teachers.withdrawals.tsx", Page_131],
["./pages/compare.graphy-vs-testkart.tsx", Page_132],
["./pages/exams.$examSlug.mock-tests.tsx", Page_133],
["./pages/portal.$testItemId.results.tsx", Page_134],
["./pages/admin.notes.$productId.edit.tsx", Page_135],
["./pages/admin.students.bank-details.tsx", Page_136],
["./pages/admin.teachers.bank-details.tsx", Page_137],
["./pages/certificates.$certificateId.tsx", Page_138],
["./pages/exams.$examSlug.eligibility.tsx", Page_139],
["./pages/exams.$examSlug.study-notes.tsx", Page_140],
["./pages/admin.bundles.$bundleId.edit.tsx", Page_141],
["./pages/admin.courses.$courseId.edit.tsx", Page_142],
["./pages/compare.learnyst-vs-testkart.tsx", Page_143],
["./pages/compare.tagmango-vs-testkart.tsx", Page_144],
["./pages/exams.$examSlug.exam-pattern.tsx", Page_145],
["./pages/student.shop.$productId.read.tsx", Page_146],
["./pages/teacher.students.performance.tsx", Page_147],
["./pages/teachers.sell-online-courses.tsx", Page_148],
["./pages/compare.classplus-vs-testkart.tsx", Page_149],
["./pages/student.tests.$enrolledTestId.tsx", Page_150],
["./pages/admin.test-series.$testId.edit.tsx", Page_151],
["./pages/teacher.bundles.$bundleId.edit.tsx", Page_152],
["./pages/teacher.courses.$courseId.edit.tsx", Page_153],
["./pages/teacher.create-test.basic-info.tsx", Page_154],
["./pages/teachers.sell-digital-products.tsx", Page_155],
["./pages/teacher.products.$productId.edit.tsx", Page_156],
["./pages/admin.live-tests.$liveTestId.edit.tsx", Page_157],
["./pages/teacher.create-test.$testId.review.tsx", Page_158],
["./pages/teacher.live-test.$liveTestId.edit.tsx", Page_159],
["./pages/teacher.create-test.$testId.test-items.tsx", Page_160],
["./pages/ugc-net-swmg-success-with-mukesh-goyal.tsx", Page_161],
["./pages/teacher.live-test.$liveTestId.questions.tsx", Page_162],
["./pages/student.courses.$courseId.read.$lessonId.tsx", Page_163],
["./pages/teacher.courses.$courseId.lessons.$lessonId.tsx", Page_164],
["./pages/ugc-net-swmg-success-with-mukesh-goyal.reviews.tsx", Page_165],
["./pages/admin.test-series.$testId.items.$itemId.questions.tsx", Page_166],
["./pages/teacher.create-test.$testId.test-items.$itemId.preview.tsx", Page_167],
["./pages/teacher.create-test.$testId.test-items.$itemId.questions.tsx", Page_168],
["./pages/teacher.create-test.$testId.test-items.$itemId.questions.new.tsx", Page_169],
["./pages/teacher.create-test.$testId.test-items.$itemId.questions.$questionId.edit.tsx", Page_170],
["./pages/admin.content-reviews.bonus-claims.tsx", Page_171],
["./pages/teacher.creator-bonus.tsx", Page_172],
["./pages/teacher.posts.tsx", Page_173],
["./pages/teacher.organizations.tsx", Page_174],
["./pages/organisation.$orgSlug.tsx", Page_175],
["./pages/school.$orgSlug.tsx", Page_176],
["./pages/college.$orgSlug.tsx", Page_177],
["./pages/coaching.$orgSlug.tsx", Page_178],
["./pages/university.$orgSlug.tsx", Page_179],
["./pages/teacher.organizations.$organizationId.edit.tsx", Page_180],
["./pages/school.$orgSlug.$tab.tsx", Page_181],
["./pages/college.$orgSlug.$tab.tsx", Page_182],
["./pages/coaching.$orgSlug.$tab.tsx", Page_183],
["./pages/university.$orgSlug.$tab.tsx", Page_184],
["./pages/organisation.$orgSlug.$tab.tsx", Page_185],
["./pages/admin.organizations.tsx", Page_186],
["./pages/admin.organizations.$organizationId.tsx", Page_187],
["./pages/live-test.tsx", Page_188],
["./pages/live-test.$liveTestSlug.tsx", Page_189],
["./pages/mock-test.live.tsx", Page_190],
["./pages/admin.current-affairs.tsx", Page_191],
["./pages/admin.current-affairs.e.$id.tsx", Page_192],
["./pages/admin.current-affairs.preview.$id.tsx", Page_193],
["./pages/current-affairs.tsx", Page_194],
["./pages/current-affairs.$digestSlug.tsx", Page_195],
["./pages/admin.news.preview.$id.tsx", Page_196],
["./pages/admin.news.tsx", Page_197],
["./pages/admin.news.e.$id.tsx", Page_198],
["./pages/current-affairs.daily.tsx", Page_199],
["./pages/current-affairs.weekly.tsx", Page_200],
["./pages/current-affairs.monthly.tsx", Page_201],
["./pages/exam-news.tsx", Page_202],
["./pages/exam-news.page.$page.tsx", Page_203],
["./pages/exam-news.type.$type.tsx", Page_204],
["./pages/exam-news.type.$type.page.$page.tsx", Page_205],
["./pages/exam-news.$slug.tsx", Page_206],
["./pages/press.tsx", Page_207],
["./pages/press.$newsSlug.tsx", Page_208],
["./pages/admin.press.tsx", Page_209],
["./pages/admin.press.e.$id.tsx", Page_210],
["./pages/news-and-events.tsx", Page_211],
["./pages/news-and-events.$newsSlug.tsx", Page_212],
["./pages/admin.news-and-events.tsx", Page_213],
["./pages/admin.news-and-events.e.$id.tsx", Page_214],
["./pages/masterclass.tsx", Page_215],
["./pages/masterclass.$slug.tsx", Page_216],
["./pages/admin.masterclasses.tsx", Page_217],
["./pages/admin.content-reviews.exam-bonus.tsx", Page_218],
["./pages/current-affairs.$type.$slug.tsx", Page_219],
["./pages/mcp.tsx", Page_220],
["./pages/glossary.tsx", Page_221],
["./pages/glossary.$slug.tsx", Page_222],
["./pages/admin.glossary.tsx", Page_223],
["./pages/admin.glossary.preview.$id.tsx", Page_224],
["./pages/admin.glossary.e.$id.tsx", Page_225],
["./pages/student.tests.leaderboards.tsx", Page_226],
["./pages/student.tests.$enrolledTestId.leaderboard.$testItemId.tsx", Page_227],
["./pages/admin.spin-win.tsx", Page_228],
["./pages/admin.spin-win.$campaignId.tsx", Page_229],
["./pages/student.coupons.tsx", Page_230],
["./pages/govt-exams-calendar.tsx", Page_231],
["./pages/admin.govt-exams-calendar.tsx", Page_232],
["./pages/admin.govt-exams-calendar.exam.$id.tsx", Page_233],
["./pages/admin.govt-exams-calendar.content.tsx", Page_234],
["./pages/admin.govt-exams-calendar.preview-frame.tsx", Page_235],
["./pages/admin.govt-exams-calendar.preview.tsx", Page_236],
["./pages/app.tsx", Page_237],
["./pages/content-guidelines.tsx", Page_238],
["./pages/account-suspension.tsx", Page_239],
["./pages/login-link.tsx", Page_240],
["./pages/admin.autopilot.tsx", Page_241],
["./pages/admin.tcoins.tsx", Page_242],
["./pages/pay.$token.tsx", Page_243],
["./pages/pay-status.tsx", Page_244],
["./pages/admin.live-lessons.tsx", Page_245],
["./pages/teacher.mentorship.tsx", Page_246],
["./pages/teacher.mentorship.bookings.tsx", Page_247],
["./pages/live-teaching.tsx", Page_248],
["./pages/live-teaching.group.$id.tsx", Page_249],
["./pages/student.live-teaching.tsx", Page_250],
["./pages/mentorship.classroom.booking.$id.tsx", Page_251],
["./pages/mentorship.classroom.group.$id.tsx", Page_252],
["./pages/mock-test.live.$liveTestSlug.tsx", Page_253],
["./pages/course.live.tsx", Page_254],
["./pages/course.live.$id.tsx", Page_255],
["./pages/expert.tsx", Page_256],
["./pages/admin.teachers.live-teaching.tsx", Page_257],
["./pages/live-teaching.book.$teacherSlug.tsx", Page_258],
["./pages/admin.content-reports.tsx", Page_259],
["./pages/teacher.live-courses.tsx", Page_260],
["./pages/teacher.live-courses.$id.tsx", Page_261],
["./pages/live-courses.$slug.tsx", Page_262],
["./pages/student.live-courses.tsx", Page_263],
["./pages/student.live-courses.$id.tsx", Page_264],
["./pages/admin.live-courses.tsx", Page_265],
["./pages/admin.live-courses.$id.tsx", Page_266],
["./pages/admin.price-history.tsx", Page_267],
["./pages/sell.bundles.tsx", Page_268],
["./pages/admin.help.tsx", Page_269],
["./pages/student.affiliate.tsx", Page_270],
["./pages/admin.affiliates.tsx", Page_271],
["./pages/teacher.affiliate.tsx", Page_272],
["./pages/affiliate-partner-program.tsx", Page_273],
["./pages/affiliate-policy.tsx", Page_274],
["./pages/admin.exam-spotlights.tsx", Page_275],
  ]);

// Tells flootNativeHead (nativeHeadTags.ts) that a page's own render is on
// screen. Beside the page and inside its boundary, so the effect does not run
// while the page is suspended behind a loading fallback.
function PageMounted() {
  useEffect(() => {
    (window as any).__flootHeadPageMounted?.();
  }, []);
  return null;
}

function makePageRoute(filename: string) {
  const Component = fileNameToComponent.get(filename);
  return (
    <>
      <Component />
      <PageMounted />
    </>
  );
}

function toElement({
  trie,
  fileNameToRoute,
  makePageRoute,
}: {
  trie: LayoutTrie;
  fileNameToRoute: Map<string, string>;
  makePageRoute: (filename: string) => React.ReactNode;
}) {
  return [
    ...trie.topLevel.map((filename) => (
      <Route
        key={fileNameToRoute.get(filename)}
        path={fileNameToRoute.get(filename)}
        element={makePageRoute(filename)}
      />
    )),
    ...Array.from(trie.trie.entries()).map(([Component, child], index) => (
      <Route
        key={index}
        element={
          <Component>
            <Outlet />
          </Component>
        }
      >
        {toElement({ trie: child, fileNameToRoute, makePageRoute })}
      </Route>
    )),
  ];
}

type LayoutTrieNode = Map<
  React.ComponentType<{ children: React.ReactNode }>,
  LayoutTrie
>;
type LayoutTrie = { topLevel: string[]; trie: LayoutTrieNode };
function buildLayoutTrie(layouts: {
  [fileName: string]: React.ComponentType<{ children: React.ReactNode }>[];
}): LayoutTrie {
  const result: LayoutTrie = { topLevel: [], trie: new Map() };
  Object.entries(layouts).forEach(([fileName, components]) => {
    let cur: LayoutTrie = result;
    for (const component of components) {
      if (!cur.trie.has(component)) {
        cur.trie.set(component, {
          topLevel: [],
          trie: new Map(),
        });
      }
      cur = cur.trie.get(component)!;
    }
    cur.topLevel.push(fileName);
  });
  return result;
}

function NotFound() {
  return (
    <div>
      <h1>Not Found</h1>
      <p>The page you are looking for does not exist.</p>
      <p>Go back to the <a href="/" style={{ color: 'blue' }}>home page</a>.</p>
    </div>
  );
}

import { useLocation, useNavigationType } from "react-router";

export default function ScrollManager() {
  const { pathname, search, hash } = useLocation();
  const navType = useNavigationType(); // "PUSH" | "REPLACE" | "POP"

  useEffect(() => {
    // Back/forward: keep browser-like behavior
    if (navType === "POP") return;

    // Hash links: let the browser scroll to the anchor
    if (hash) return;

    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, search, hash, navType]);

  return null;
}

export function App() {
  return (
    <BrowserRouter useTransitions={false}>
      <ScrollManager />
      <GlobalContextProviders>
        <Routes>
          {toElement({ trie: buildLayoutTrie({
"./pages/$.tsx": PageLayout_0,
"./pages/blog.tsx": PageLayout_1,
"./pages/cart.tsx": PageLayout_2,
"./pages/demo.tsx": PageLayout_3,
"./pages/help.tsx": PageLayout_4,
"./pages/sell.tsx": PageLayout_5,
"./pages/about.tsx": PageLayout_6,
"./pages/admin.tsx": PageLayout_7,
"./pages/exams.tsx": PageLayout_8,
"./pages/login.tsx": PageLayout_9,
"./pages/teach.tsx": PageLayout_10,
"./pages/terms.tsx": PageLayout_11,
"./pages/_index.tsx": PageLayout_12,
"./pages/course.tsx": PageLayout_13,
"./pages/refund.tsx": PageLayout_14,
"./pages/search.tsx": PageLayout_15,
"./pages/signup.tsx": PageLayout_16,
"./pages/bundles.tsx": PageLayout_17,
"./pages/careers.tsx": PageLayout_18,
"./pages/contact.tsx": PageLayout_19,
"./pages/privacy.tsx": PageLayout_20,
"./pages/teachers.tsx": PageLayout_21,
"./pages/mock-test.tsx": PageLayout_22,
"./pages/admin.blog.tsx": PageLayout_23,
"./pages/admin.login.tsx": PageLayout_24,
"./pages/admin.notes.tsx": PageLayout_25,
"./pages/admin.sales.tsx": PageLayout_26,
"./pages/study-notes.tsx": PageLayout_27,
"./pages/sell.courses.tsx": PageLayout_28,
"./pages/student.live.tsx": PageLayout_29,
"./pages/student.shop.tsx": PageLayout_30,
"./pages/admin.bundles.tsx": PageLayout_31,
"./pages/admin.careers.tsx": PageLayout_32,
"./pages/admin.content.tsx": PageLayout_33,
"./pages/admin.courses.tsx": PageLayout_34,
"./pages/admin.finance.tsx": PageLayout_35,
"./pages/admin.profile.tsx": PageLayout_36,
"./pages/admin.support.tsx": PageLayout_37,
"./pages/app-turnstile.tsx": PageLayout_38,
"./pages/close-account.tsx": PageLayout_39,
"./pages/student.tests.tsx": PageLayout_40,
"./pages/teacher.login.tsx": PageLayout_41,
"./pages/teacher.trash.tsx": PageLayout_42,
"./pages/verify-mobile.tsx": PageLayout_43,
"./pages/admin.ai-usage.tsx": PageLayout_44,
"./pages/admin.api-docs.tsx": PageLayout_45,
"./pages/admin.settings.tsx": PageLayout_46,
"./pages/admin.students.tsx": PageLayout_47,
"./pages/admin.teachers.tsx": PageLayout_48,
"./pages/blog.$blogSlug.tsx": PageLayout_49,
"./pages/order.$orderId.tsx": PageLayout_50,
"./pages/sell.mock-test.tsx": PageLayout_51,
"./pages/student.orders.tsx": PageLayout_52,
"./pages/student.wallet.tsx": PageLayout_53,
"./pages/teacher.assets.tsx": PageLayout_54,
"./pages/teacher.signup.tsx": PageLayout_55,
"./pages/admin.catalogue.tsx": PageLayout_56,
"./pages/admin.dashboard.tsx": PageLayout_57,
"./pages/exams.$examSlug.tsx": PageLayout_58,
"./pages/student.courses.tsx": PageLayout_59,
"./pages/student.profile.tsx": PageLayout_60,
"./pages/teacher.bundles.tsx": PageLayout_61,
"./pages/teacher.courses.tsx": PageLayout_62,
"./pages/teacher.reviews.tsx": PageLayout_63,
"./pages/teacher.support.tsx": PageLayout_64,
"./pages/admin.blog.e.$id.tsx": PageLayout_65,
"./pages/admin.live-tests.tsx": PageLayout_66,
"./pages/payment.callback.tsx": PageLayout_67,
"./pages/teacher.earnings.tsx": PageLayout_68,
"./pages/teacher.products.tsx": PageLayout_69,
"./pages/teacher.settings.tsx": PageLayout_70,
"./pages/teacher.students.tsx": PageLayout_71,
"./pages/admin.test-series.tsx": PageLayout_72,
"./pages/ai-quiz-generator.tsx": PageLayout_73,
"./pages/courses.$courseId.tsx": PageLayout_74,
"./pages/email.unsubscribe.tsx": PageLayout_75,
"./pages/help.$articleSlug.tsx": PageLayout_76,
"./pages/student.dashboard.tsx": PageLayout_77,
"./pages/teacher.analytics.tsx": PageLayout_78,
"./pages/teacher.dashboard.tsx": PageLayout_79,
"./pages/admin.ai-questions.tsx": PageLayout_80,
"./pages/admin.exam-content.tsx": PageLayout_81,
"./pages/admin.static-pages.tsx": PageLayout_82,
"./pages/admin.transactions.tsx": PageLayout_83,
"./pages/course.$courseSlug.tsx": PageLayout_84,
"./pages/portal.$testItemId.tsx": PageLayout_85,
"./pages/teacher.live-tests.tsx": PageLayout_86,
"./pages/teacher.onboarding.tsx": PageLayout_87,
"./pages/admin.blog.category.tsx": PageLayout_88,
"./pages/admin.blog.comments.tsx": PageLayout_89,
"./pages/admin.subscriptions.tsx": PageLayout_90,
"./pages/bundles.$bundleSlug.tsx": PageLayout_91,
"./pages/careers.$careerSlug.tsx": PageLayout_92,
"./pages/expert.$teacherSlug.tsx": PageLayout_93,
"./pages/mock-test.$testSlug.tsx": PageLayout_94,
"./pages/sell.host-live-exam.tsx": PageLayout_95,
"./pages/teacher.create-test.tsx": PageLayout_96,
"./pages/teacher.promo-codes.tsx": PageLayout_97,
"./pages/teacher.test-series.tsx": PageLayout_98,
"./pages/admin.reset-password.tsx": PageLayout_99,
"./pages/student.certificates.tsx": PageLayout_100,
"./pages/teacher.edit-profile.tsx": PageLayout_101,
"./pages/teacher.subscription.tsx": PageLayout_102,
"./pages/admin.content-reviews.tsx": PageLayout_103,
"./pages/admin.email-templates.tsx": PageLayout_104,
"./pages/admin.forgot-password.tsx": PageLayout_105,
"./pages/sell.study-notes-pdfs.tsx": PageLayout_106,
"./pages/study-notes.$noteSlug.tsx": PageLayout_107,
"./pages/teacher.question-bank.tsx": PageLayout_108,
"./pages/admin.deleted-accounts.tsx": PageLayout_109,
"./pages/ai-mock-test-generator.tsx": PageLayout_110,
"./pages/exams.$examSlug.cutoff.tsx": PageLayout_111,
"./pages/teacher.bundles.create.tsx": PageLayout_112,
"./pages/teacher.courses.create.tsx": PageLayout_113,
"./pages/admin.preview.$type.$id.tsx": PageLayout_114,
"./pages/admin.teachers.earnings.tsx": PageLayout_115,
"./pages/exams.$examSlug.bundles.tsx": PageLayout_116,
"./pages/exams.$examSlug.courses.tsx": PageLayout_117,
"./pages/live-portal.$liveTestId.tsx": PageLayout_118,
"./pages/student.shop.$productId.tsx": PageLayout_119,
"./pages/teacher.products.create.tsx": PageLayout_120,
"./pages/teachers.live-mock-test.tsx": PageLayout_121,
"./pages/admin.teachers.inquiries.tsx": PageLayout_122,
"./pages/exams.$examSlug.syllabus.tsx": PageLayout_123,
"./pages/teacher.create-live-test.tsx": PageLayout_124,
"./pages/admin.contact-submissions.tsx": PageLayout_125,
"./pages/exams.$examSlug.$pageSlug.tsx": PageLayout_126,
"./pages/student.courses.$courseId.tsx": PageLayout_127,
"./pages/teacher.test.$testId.edit.tsx": PageLayout_128,
"./pages/admin.exam-content.$examId.tsx": PageLayout_129,
"./pages/admin.students.withdrawals.tsx": PageLayout_130,
"./pages/admin.teachers.withdrawals.tsx": PageLayout_131,
"./pages/compare.graphy-vs-testkart.tsx": PageLayout_132,
"./pages/exams.$examSlug.mock-tests.tsx": PageLayout_133,
"./pages/portal.$testItemId.results.tsx": PageLayout_134,
"./pages/admin.notes.$productId.edit.tsx": PageLayout_135,
"./pages/admin.students.bank-details.tsx": PageLayout_136,
"./pages/admin.teachers.bank-details.tsx": PageLayout_137,
"./pages/certificates.$certificateId.tsx": PageLayout_138,
"./pages/exams.$examSlug.eligibility.tsx": PageLayout_139,
"./pages/exams.$examSlug.study-notes.tsx": PageLayout_140,
"./pages/admin.bundles.$bundleId.edit.tsx": PageLayout_141,
"./pages/admin.courses.$courseId.edit.tsx": PageLayout_142,
"./pages/compare.learnyst-vs-testkart.tsx": PageLayout_143,
"./pages/compare.tagmango-vs-testkart.tsx": PageLayout_144,
"./pages/exams.$examSlug.exam-pattern.tsx": PageLayout_145,
"./pages/student.shop.$productId.read.tsx": PageLayout_146,
"./pages/teacher.students.performance.tsx": PageLayout_147,
"./pages/teachers.sell-online-courses.tsx": PageLayout_148,
"./pages/compare.classplus-vs-testkart.tsx": PageLayout_149,
"./pages/student.tests.$enrolledTestId.tsx": PageLayout_150,
"./pages/admin.test-series.$testId.edit.tsx": PageLayout_151,
"./pages/teacher.bundles.$bundleId.edit.tsx": PageLayout_152,
"./pages/teacher.courses.$courseId.edit.tsx": PageLayout_153,
"./pages/teacher.create-test.basic-info.tsx": PageLayout_154,
"./pages/teachers.sell-digital-products.tsx": PageLayout_155,
"./pages/teacher.products.$productId.edit.tsx": PageLayout_156,
"./pages/admin.live-tests.$liveTestId.edit.tsx": PageLayout_157,
"./pages/teacher.create-test.$testId.review.tsx": PageLayout_158,
"./pages/teacher.live-test.$liveTestId.edit.tsx": PageLayout_159,
"./pages/teacher.create-test.$testId.test-items.tsx": PageLayout_160,
"./pages/ugc-net-swmg-success-with-mukesh-goyal.tsx": PageLayout_161,
"./pages/teacher.live-test.$liveTestId.questions.tsx": PageLayout_162,
"./pages/student.courses.$courseId.read.$lessonId.tsx": PageLayout_163,
"./pages/teacher.courses.$courseId.lessons.$lessonId.tsx": PageLayout_164,
"./pages/ugc-net-swmg-success-with-mukesh-goyal.reviews.tsx": PageLayout_165,
"./pages/admin.test-series.$testId.items.$itemId.questions.tsx": PageLayout_166,
"./pages/teacher.create-test.$testId.test-items.$itemId.preview.tsx": PageLayout_167,
"./pages/teacher.create-test.$testId.test-items.$itemId.questions.tsx": PageLayout_168,
"./pages/teacher.create-test.$testId.test-items.$itemId.questions.new.tsx": PageLayout_169,
"./pages/teacher.create-test.$testId.test-items.$itemId.questions.$questionId.edit.tsx": PageLayout_170,
"./pages/admin.content-reviews.bonus-claims.tsx": PageLayout_171,
"./pages/teacher.creator-bonus.tsx": PageLayout_172,
"./pages/teacher.posts.tsx": PageLayout_173,
"./pages/teacher.organizations.tsx": PageLayout_174,
"./pages/organisation.$orgSlug.tsx": PageLayout_175,
"./pages/school.$orgSlug.tsx": PageLayout_176,
"./pages/college.$orgSlug.tsx": PageLayout_177,
"./pages/coaching.$orgSlug.tsx": PageLayout_178,
"./pages/university.$orgSlug.tsx": PageLayout_179,
"./pages/teacher.organizations.$organizationId.edit.tsx": PageLayout_180,
"./pages/school.$orgSlug.$tab.tsx": PageLayout_181,
"./pages/college.$orgSlug.$tab.tsx": PageLayout_182,
"./pages/coaching.$orgSlug.$tab.tsx": PageLayout_183,
"./pages/university.$orgSlug.$tab.tsx": PageLayout_184,
"./pages/organisation.$orgSlug.$tab.tsx": PageLayout_185,
"./pages/admin.organizations.tsx": PageLayout_186,
"./pages/admin.organizations.$organizationId.tsx": PageLayout_187,
"./pages/live-test.tsx": PageLayout_188,
"./pages/live-test.$liveTestSlug.tsx": PageLayout_189,
"./pages/mock-test.live.tsx": PageLayout_190,
"./pages/admin.current-affairs.tsx": PageLayout_191,
"./pages/admin.current-affairs.e.$id.tsx": PageLayout_192,
"./pages/admin.current-affairs.preview.$id.tsx": PageLayout_193,
"./pages/current-affairs.tsx": PageLayout_194,
"./pages/current-affairs.$digestSlug.tsx": PageLayout_195,
"./pages/admin.news.preview.$id.tsx": PageLayout_196,
"./pages/admin.news.tsx": PageLayout_197,
"./pages/admin.news.e.$id.tsx": PageLayout_198,
"./pages/current-affairs.daily.tsx": PageLayout_199,
"./pages/current-affairs.weekly.tsx": PageLayout_200,
"./pages/current-affairs.monthly.tsx": PageLayout_201,
"./pages/exam-news.tsx": PageLayout_202,
"./pages/exam-news.page.$page.tsx": PageLayout_203,
"./pages/exam-news.type.$type.tsx": PageLayout_204,
"./pages/exam-news.type.$type.page.$page.tsx": PageLayout_205,
"./pages/exam-news.$slug.tsx": PageLayout_206,
"./pages/press.tsx": PageLayout_207,
"./pages/press.$newsSlug.tsx": PageLayout_208,
"./pages/admin.press.tsx": PageLayout_209,
"./pages/admin.press.e.$id.tsx": PageLayout_210,
"./pages/news-and-events.tsx": PageLayout_211,
"./pages/news-and-events.$newsSlug.tsx": PageLayout_212,
"./pages/admin.news-and-events.tsx": PageLayout_213,
"./pages/admin.news-and-events.e.$id.tsx": PageLayout_214,
"./pages/masterclass.tsx": PageLayout_215,
"./pages/masterclass.$slug.tsx": PageLayout_216,
"./pages/admin.masterclasses.tsx": PageLayout_217,
"./pages/admin.content-reviews.exam-bonus.tsx": PageLayout_218,
"./pages/current-affairs.$type.$slug.tsx": PageLayout_219,
"./pages/mcp.tsx": PageLayout_220,
"./pages/glossary.tsx": PageLayout_221,
"./pages/glossary.$slug.tsx": PageLayout_222,
"./pages/admin.glossary.tsx": PageLayout_223,
"./pages/admin.glossary.preview.$id.tsx": PageLayout_224,
"./pages/admin.glossary.e.$id.tsx": PageLayout_225,
"./pages/student.tests.leaderboards.tsx": PageLayout_226,
"./pages/student.tests.$enrolledTestId.leaderboard.$testItemId.tsx": PageLayout_227,
"./pages/admin.spin-win.tsx": PageLayout_228,
"./pages/admin.spin-win.$campaignId.tsx": PageLayout_229,
"./pages/student.coupons.tsx": PageLayout_230,
"./pages/govt-exams-calendar.tsx": PageLayout_231,
"./pages/admin.govt-exams-calendar.tsx": PageLayout_232,
"./pages/admin.govt-exams-calendar.exam.$id.tsx": PageLayout_233,
"./pages/admin.govt-exams-calendar.content.tsx": PageLayout_234,
"./pages/admin.govt-exams-calendar.preview-frame.tsx": PageLayout_235,
"./pages/admin.govt-exams-calendar.preview.tsx": PageLayout_236,
"./pages/app.tsx": PageLayout_237,
"./pages/content-guidelines.tsx": PageLayout_238,
"./pages/account-suspension.tsx": PageLayout_239,
"./pages/login-link.tsx": PageLayout_240,
"./pages/admin.autopilot.tsx": PageLayout_241,
"./pages/admin.tcoins.tsx": PageLayout_242,
"./pages/pay.$token.tsx": PageLayout_243,
"./pages/pay-status.tsx": PageLayout_244,
"./pages/admin.live-lessons.tsx": PageLayout_245,
"./pages/teacher.mentorship.tsx": PageLayout_246,
"./pages/teacher.mentorship.bookings.tsx": PageLayout_247,
"./pages/live-teaching.tsx": PageLayout_248,
"./pages/live-teaching.group.$id.tsx": PageLayout_249,
"./pages/student.live-teaching.tsx": PageLayout_250,
"./pages/mentorship.classroom.booking.$id.tsx": PageLayout_251,
"./pages/mentorship.classroom.group.$id.tsx": PageLayout_252,
"./pages/mock-test.live.$liveTestSlug.tsx": PageLayout_253,
"./pages/course.live.tsx": PageLayout_254,
"./pages/course.live.$id.tsx": PageLayout_255,
"./pages/expert.tsx": PageLayout_256,
"./pages/admin.teachers.live-teaching.tsx": PageLayout_257,
"./pages/live-teaching.book.$teacherSlug.tsx": PageLayout_258,
"./pages/admin.content-reports.tsx": PageLayout_259,
"./pages/teacher.live-courses.tsx": PageLayout_260,
"./pages/teacher.live-courses.$id.tsx": PageLayout_261,
"./pages/live-courses.$slug.tsx": PageLayout_262,
"./pages/student.live-courses.tsx": PageLayout_263,
"./pages/student.live-courses.$id.tsx": PageLayout_264,
"./pages/admin.live-courses.tsx": PageLayout_265,
"./pages/admin.live-courses.$id.tsx": PageLayout_266,
"./pages/admin.price-history.tsx": PageLayout_267,
"./pages/sell.bundles.tsx": PageLayout_268,
"./pages/admin.help.tsx": PageLayout_269,
"./pages/student.affiliate.tsx": PageLayout_270,
"./pages/admin.affiliates.tsx": PageLayout_271,
"./pages/teacher.affiliate.tsx": PageLayout_272,
"./pages/affiliate-partner-program.tsx": PageLayout_273,
"./pages/affiliate-policy.tsx": PageLayout_274,
"./pages/admin.exam-spotlights.tsx": PageLayout_275,
}), fileNameToRoute, makePageRoute })} 
          <Route path="*" element={<NotFound />} />
        </Routes>
      </GlobalContextProviders>
    </BrowserRouter>
  );
}
