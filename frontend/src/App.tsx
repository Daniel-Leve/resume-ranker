import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { RecruiterLayout } from "./components/layout/RecruiterLayout";
import { CandidateLayout } from "./components/layout/CandidateLayout";
import { RecruiterProtectedRoute, CandidateProtectedRoute } from "./components/shared/RouteGuards";

// Candidate Portal Pages
import {
  CandidateLoginPage,
  CandidateSignUpPage,
  CandidateForgotPasswordPage,
} from "./features/candidate-auth";
import { JobMarketplacePage } from "./features/candidate-marketplace/JobMarketplacePage";
import { JobDetailPage } from "./features/candidate-marketplace/JobDetailPage";
import { ApplyPage } from "./features/candidate-applications/ApplyPage";
import { CandidateDashboardPage } from "./features/candidate-dashboard/CandidateDashboardPage";
import { CandidateFeedbackPage } from "./features/candidate-feedback/CandidateFeedbackPage";
import { TrackApplicationPage } from "./features/candidate-applications/TrackApplicationPage";

// Recruiter Portal Pages
import { RecruiterLoginPage } from "./features/auth/RecruiterLoginPage";
import { RecruiterOnboardingPage } from "./features/auth/RecruiterOnboardingPage";
import { RecruiterDashboardPage } from "./features/recruiter-dashboard/RecruiterDashboardPage";
import { JobsListPage } from "./features/jobs/JobsListPage";
import { NewJobPage } from "./features/jobs/NewJobPage";
import { JobWorkspacePage, JobOverviewPage } from "./features/jobs/JobWorkspacePage";
import { RubricStudio } from "./features/rubrics/RubricStudio";
import { CandidatePipelinePage } from "./features/screening/CandidatePipelinePage";
import { ApplicationsManagementPage } from "./features/applications/ApplicationsManagementPage";
import { CandidateDeepDivePage } from "./features/explainability/CandidateDeepDivePage";
import { ReviewQueuePage } from "./features/review-queue/ReviewQueuePage";
import { TeamSettingsPage } from "./features/team/TeamSettingsPage";

export const App: React.FC = () => {
  return (
    <Routes>
      {/* Root redirect to candidate job marketplace */}
      <Route path="/" element={<Navigate to="/jobs" replace />} />

      {/* Standalone Recruiter Auth */}
      <Route path="/recruiter/login" element={<RecruiterLoginPage />} />

      {/* Recruiter Workspace Routes (Protected + Recruiter Layout) */}
      <Route
        path="/recruiter"
        element={
          <RecruiterProtectedRoute>
            <RecruiterLayout />
          </RecruiterProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/recruiter/dashboard" replace />} />
        <Route path="onboarding" element={<RecruiterOnboardingPage />} />
        <Route path="dashboard" element={<RecruiterDashboardPage />} />
        <Route path="jobs" element={<JobsListPage />} />
        <Route path="jobs/new" element={<NewJobPage />} />
        <Route path="jobs/:jobId" element={<JobWorkspacePage />}>
          <Route index element={<JobOverviewPage />} />
          <Route path="applications" element={<ApplicationsManagementPage />} />
          <Route path="rubric" element={<RubricStudio />} />
          <Route path="candidates" element={<CandidatePipelinePage />} />
          <Route path="review-queue" element={<ReviewQueuePage />} />
        </Route>
        <Route path="jobs/:jobId/rubric" element={<RubricStudio />} />
        <Route path="jobs/:jobId/candidates" element={<CandidatePipelinePage />} />
        <Route path="jobs/:jobId/candidates/:candidateId" element={<CandidateDeepDivePage />} />
        <Route path="jobs/:jobId/review-queue" element={<ReviewQueuePage />} />
        <Route path="settings" element={<TeamSettingsPage />} />
      </Route>

      {/* Candidate Portal Routes (Candidate Layout) */}
      <Route element={<CandidateLayout />}>
        {/* Public Browsing & Info */}
        <Route path="/jobs" element={<JobMarketplacePage />} />
        <Route path="/jobs/:jobId" element={<JobDetailPage />} />
        <Route path="/track" element={<TrackApplicationPage />} />

        {/* Candidate Auth */}
        <Route path="/candidate/login" element={<CandidateLoginPage />} />
        <Route path="/candidate/signup" element={<CandidateSignUpPage />} />
        <Route path="/candidate/forgot-password" element={<CandidateForgotPasswordPage />} />

        {/* Protected Candidate Workflows */}
        <Route
          path="/jobs/:jobId/apply"
          element={
            <CandidateProtectedRoute>
              <ApplyPage />
            </CandidateProtectedRoute>
          }
        />
        <Route
          path="/candidate/dashboard"
          element={
            <CandidateProtectedRoute>
              <CandidateDashboardPage />
            </CandidateProtectedRoute>
          }
        />
        <Route
          path="/candidate/feedback/:jobId/:applicationId"
          element={
            <CandidateProtectedRoute>
              <CandidateFeedbackPage />
            </CandidateProtectedRoute>
          }
        />
      </Route>

      {/* Catch-all redirect to /jobs */}
      <Route path="*" element={<Navigate to="/jobs" replace />} />
    </Routes>
  );
};
