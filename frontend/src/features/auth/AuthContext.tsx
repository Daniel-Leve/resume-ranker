import React, { createContext, useContext, useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AuthUser,
  getRecruiterUser,
  getCandidateUser,
  getValidToken,
  signInRecruiter,
  signInCandidate,
  signUpCandidate,
  confirmCandidateSignUp,
  signOutRecruiter,
  signOutCandidate,
} from "../../lib/auth/cognito";

interface AuthContextType {
  recruiter: AuthUser | null;
  candidate: AuthUser | null;
  recruiterUser: AuthUser | null;
  candidateUser: AuthUser | null;
  isRecruiterAuth: boolean;
  isCandidateAuth: boolean;
  loginRecruiter: (email: string, pass: string) => Promise<AuthUser>;
  loginCandidate: (email: string, pass: string) => Promise<AuthUser>;
  registerCandidate: (email: string, pass: string, name: string) => Promise<any>;
  verifyCandidateEmail: (email: string, code: string) => Promise<any>;
  logoutRecruiter: () => void;
  logoutCandidate: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [recruiter, setRecruiter] = useState<AuthUser | null>(null);
  const [candidate, setCandidate] = useState<AuthUser | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([getValidToken("recruiter"), getValidToken("candidate")]).then(([rToken, cToken]) => {
      if (!active) return;
      setRecruiter(rToken ? getRecruiterUser() : null);
      setCandidate(cToken ? getCandidateUser() : null);
    });
    return () => { active = false; };
  }, []);

  const loginRecruiter = async (email: string, pass: string): Promise<AuthUser> => {
    const user = await signInRecruiter(email, pass);
    queryClient.clear();
    setRecruiter(user);
    return user;
  };

  const loginCandidate = async (email: string, pass: string): Promise<AuthUser> => {
    const user = await signInCandidate(email, pass);
    queryClient.clear();
    setCandidate(user);
    return user;
  };

  const registerCandidate = async (email: string, pass: string, name: string): Promise<any> => {
    return await signUpCandidate(email, pass, name);
  };

  const verifyCandidateEmail = async (email: string, code: string): Promise<any> => {
    return await confirmCandidateSignUp(email, code);
  };

  const logoutRecruiter = () => {
    signOutRecruiter();
    queryClient.clear();
    setRecruiter(null);
  };

  const logoutCandidate = () => {
    signOutCandidate();
    queryClient.clear();
    setCandidate(null);
  };

  return (
    <AuthContext.Provider
      value={{
        recruiter,
        candidate,
        recruiterUser: recruiter,
        candidateUser: candidate,
        isRecruiterAuth: !!recruiter,
        isCandidateAuth: !!candidate,
        loginRecruiter,
        loginCandidate,
        registerCandidate,
        verifyCandidateEmail,
        logoutRecruiter,
        logoutCandidate,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
