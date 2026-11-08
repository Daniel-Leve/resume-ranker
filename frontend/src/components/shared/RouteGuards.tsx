import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/features/auth/AuthContext";

export const RecruiterProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isRecruiterAuth } = useAuth();
  const location = useLocation();

  if (!isRecruiterAuth) {
    return <Navigate to="/recruiter/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export const CandidateProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isCandidateAuth } = useAuth();
  const location = useLocation();

  if (!isCandidateAuth) {
    return <Navigate to="/candidate/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};
