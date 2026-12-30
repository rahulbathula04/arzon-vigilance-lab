import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  PRIMARY_ADMIN_EMAIL,
  testConnection,
} from '../lib/firebase';
import type { ApprovalStatus, DegreeType, RecommendationTag, UserProfile, UserRole } from '../types/pv';

const PORTAL_CHOICE_KEY = 'arzon_pv_selected_portal';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  selectedPortal: UserRole;
  setSelectedPortal: (role: UserRole) => void;
  hasExistingDoc: boolean;
  lockedCategory: UserRole | null;
  isSuperAdmin: boolean;
  isOrgAdmin: boolean;
  isTrainer: boolean;
  isApproved: boolean;
  isPendingApproval: boolean;
  isRejected: boolean;
  needsEmailVerification: boolean;
  authError: string;
  clearAuthError: () => void;
  signingIn: boolean;
  signInWithGoogle: (portalChoice?: UserRole) => Promise<boolean>;
  signInWithEmail: (email: string, password: string, portalChoice: UserRole) => Promise<{ ok: boolean; error?: string }>;
  signUpWithEmail: (email: string, password: string, portalChoice: UserRole) => Promise<{ ok: boolean; error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerificationEmail: () => Promise<{ ok: boolean; error?: string }>;
  checkEmailVerification: () => Promise<{ verified: boolean; error?: string }>;
  refreshProfile: () => Promise<void>;
  completeOnboarding: (data: {
    fullName: string;
    mobileNumber?: string;
    degree: DegreeType;
    collegeName?: string;
    graduationYear?: string;
    city?: string;
    cohort: string;
    targetRole: string;
    departmentTitle?: string;
    requestedRole?: UserRole;
  }) => Promise<void>;
  updateProfileFields: (data: {
    fullName: string;
    mobileNumber?: string;
    degree: DegreeType;
    collegeName?: string;
    graduationYear?: string;
    city?: string;
    cohort: string;
    targetRole: string;
  }) => Promise<void>;
  touchActivity: () => Promise<void>;
  signOut: () => Promise<void>;
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
    return 'Email & Password sign-in is not yet enabled in Firebase Console. Enable it under Authentication → Sign-in method → Email/Password.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please double-check your details or use Forgot password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account already exists for this email address. Switch to Sign In, or click Continue with Google if you originally registered with Google.';
  }
  if (code === 'auth/weak-password') {
    return 'Please choose a stronger password with at least 8 characters.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts right now. Please wait a minute and try again.';
  }
  if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
    return 'Sign-in popup was closed before finishing.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'This email is already registered with a different sign-in method. Please sign in using your original method.';
  }
  return 'Authentication failed right now. Please check your connection and try again.';
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [inSuperAdminRegistry, setInSuperAdminRegistry] = useState(false);
  const [inAdminRegistry, setInAdminRegistry] = useState(false);
  const [selectedPortal, setSelectedPortalState] = useState<UserRole>(() => {
    try {
      return window.localStorage.getItem(PORTAL_CHOICE_KEY) === 'admin' ? 'admin' : 'student';
    } catch {
      return 'student';
    }
  });
  const [hasExistingDoc, setHasExistingDoc] = useState(false);
  const [lockedCategory, setLockedCategory] = useState<UserRole | null>(null);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const lastTouchRef = useRef<number>(0);
  const activePortalAttemptRef = useRef<UserRole | null>(null);

  const clearAuthError = useCallback(() => setAuthError(''), []);

  const setSelectedPortal = useCallback((role: UserRole) => {
    setSelectedPortalState(role);
    try {
      window.localStorage.setItem(PORTAL_CHOICE_KEY, role);
    } catch {
      // ignore storage errors
    }
  }, []);

  const loadOrInitProfile = useCallback(async (u: User): Promise<{ allowed: boolean; error?: string }> => {
    const userPath = `users/${u.uid}`;
    const isPrimarySuperAdmin =
      u.emailVerified && u.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();

    try {
      const [snap, saSnap, adminSnap] = await Promise.all([
        getDoc(doc(db, 'users', u.uid)),
        getDoc(doc(db, 'superAdmins', u.uid)).catch(() => null),
        getDoc(doc(db, 'admins', u.uid)).catch(() => null),
      ]);

      const hasSaDoc = Boolean(saSnap?.exists());
      const hasAdminDoc = Boolean(adminSnap?.exists());
      const isSa = isPrimarySuperAdmin || hasSaDoc;
      const isApprovedAdmin = isSa || hasAdminDoc;

      if (snap.exists()) {
        const d = snap.data();
        const storedRole: UserRole =
          d.role === 'admin' || d.role === 'trainer' ? 'admin' : 'student';
        const effectiveRole: UserRole = isApprovedAdmin ? 'admin' : storedRole;
        const requestedRole: UserRole =
          d.requestedRole === 'admin' || storedRole === 'admin' ? 'admin' : 'student';
        const accountCategory: UserRole = isApprovedAdmin ? 'admin' : requestedRole;

        // Strict one-category lock: block non-Super-Admin accounts from entering the opposite portal
        const attemptedRole = activePortalAttemptRef.current;
        activePortalAttemptRef.current = null;
        if (!isSa && attemptedRole && attemptedRole !== accountCategory) {
          const lockedLabel = accountCategory === 'admin' ? 'Admin' : 'Student';
          const triedLabel = attemptedRole === 'admin' ? 'Admin' : 'Student';
          const errMsg = `This account is already registered as a ${lockedLabel} account and cannot sign in or apply under the ${triedLabel} category. Only the Super Admin (${PRIMARY_ADMIN_EMAIL}) can change an account's category.`;
          setAuthError(errMsg);
          setSelectedPortal(accountCategory);
          setHasExistingDoc(false);
          setLockedCategory(null);
          setProfile(null);
          setInSuperAdminRegistry(false);
          setInAdminRegistry(false);
          await firebaseSignOut(auth);
          return { allowed: false, error: errMsg };
        }

        setInSuperAdminRegistry(hasSaDoc);
        setInAdminRegistry(hasAdminDoc);
        setHasExistingDoc(true);
        setLockedCategory(isSa ? null : accountCategory);
        if (!isSa) {
          setSelectedPortal(accountCategory);
        }

        // Existing accounts created before the approval gate (no approvalStatus field) stay approved cleanly
        const resolvedApproval: ApprovalStatus = isApprovedAdmin
          ? 'approved'
          : (d.approvalStatus as ApprovalStatus) || 'approved';

        const createdAtIso = d.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString();
        const updatedAtIso = d.updatedAt?.toDate?.()?.toISOString?.() || createdAtIso;
        const lastActiveAtIso = d.lastActiveAt?.toDate?.()?.toISOString?.() || updatedAtIso;

        setProfile({
          uid: u.uid,
          fullName: String(d.fullName || u.displayName || 'Pharmacy Learner'),
          email: String(d.email || u.email || ''),
          mobileNumber: d.mobileNumber ? String(d.mobileNumber) : undefined,
          role: effectiveRole,
          requestedRole,
          isSuperAdmin: isSa || Boolean(d.isSuperAdmin),
          approvalStatus: resolvedApproval,
          approvedBy: d.approvedBy ? String(d.approvedBy) : undefined,
          departmentTitle: d.departmentTitle ? String(d.departmentTitle) : undefined,
          degree: (d.degree as DegreeType) || 'B.Pharm',
          collegeName: d.collegeName ? String(d.collegeName) : undefined,
          graduationYear: d.graduationYear ? String(d.graduationYear) : undefined,
          city: d.city ? String(d.city) : undefined,
          cohort: String(d.cohort || 'Hyderabad Cohort 2026'),
          targetRole: String(d.targetRole || 'Drug Safety Associate / PV Associate'),
          onboardingComplete: Boolean(d.onboardingComplete),
          createdAtIso,
          updatedAtIso,
          lastActiveAtIso,
          unlockedWeekOverride:
            typeof d.unlockedWeekOverride === 'number' ? d.unlockedWeekOverride : undefined,
          recommendationTag: (d.recommendationTag as RecommendationTag) || 'none',
          leadershipNote: d.leadershipNote ? String(d.leadershipNote) : undefined,
        });

        if (d.onboardingComplete && u.emailVerified) {
          lastTouchRef.current = Date.now();
          updateDoc(doc(db, 'users', u.uid), {
            lastActiveAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      } else {
        const attemptedRole = activePortalAttemptRef.current;
        activePortalAttemptRef.current = null;
        const initialReq: UserRole = isApprovedAdmin ? 'admin' : (attemptedRole || selectedPortal);
        if (attemptedRole && !isApprovedAdmin) {
          setSelectedPortal(attemptedRole);
        }

        setInSuperAdminRegistry(hasSaDoc);
        setInAdminRegistry(hasAdminDoc);
        setHasExistingDoc(false);
        setLockedCategory(null);
        setProfile({
          uid: u.uid,
          fullName: (u.displayName || 'Pharmacy Learner').slice(0, 120),
          email: (u.email || '').slice(0, 160),
          role: isApprovedAdmin ? 'admin' : 'student',
          requestedRole: initialReq,
          isSuperAdmin: isSa,
          approvalStatus: isApprovedAdmin ? 'approved' : 'pending',
          degree: 'B.Pharm',
          cohort: 'Hyderabad Cohort 2026',
          targetRole: 'Drug Safety Associate / PV Associate',
          onboardingComplete: false,
          createdAtIso: new Date().toISOString(),
          lastActiveAtIso: new Date().toISOString(),
          recommendationTag: 'none',
        });
      }
      return { allowed: true };
    } catch (err) {
      activePortalAttemptRef.current = null;
      handleFirestoreError(err, OperationType.GET, userPath);
    }
  }, [selectedPortal, setSelectedPortal]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      if (u) {
        if (!u.emailVerified) {
          // Hold unverified Email/Password users on the verification gate before any Firestore reads
          setNeedsEmailVerification(true);
          setProfile(null);
          setInSuperAdminRegistry(false);
          setInAdminRegistry(false);
          setHasExistingDoc(false);
          setLockedCategory(null);
          setAuthReady(true);
          return;
        }
        setNeedsEmailVerification(false);
        setAuthError('');
        try {
          await loadOrInitProfile(u);
        } catch (err) {
          console.error(err);
          setAuthError('Could not load your profile. Please refresh and sign in again.');
        }
      } else {
        setNeedsEmailVerification(false);
        setProfile(null);
        setInSuperAdminRegistry(false);
        setInAdminRegistry(false);
        setHasExistingDoc(false);
        setLockedCategory(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [loadOrInitProfile]);

  const refreshProfile = useCallback(async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    await loadOrInitProfile(firebaseUser);
  }, [firebaseUser, loadOrInitProfile]);

  const touchActivity = useCallback(async () => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profile?.onboardingComplete) return;
    const now = Date.now();
    if (now - lastTouchRef.current < 5 * 60 * 1000) return;
    lastTouchRef.current = now;
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => (prev ? { ...prev, lastActiveAtIso: new Date().toISOString() } : prev));
    } catch {
      // Non-fatal heartbeat
    }
  }, [firebaseUser, profile?.onboardingComplete]);

  const signInWithGoogle = useCallback(
    async (portalChoice?: UserRole): Promise<boolean> => {
      activePortalAttemptRef.current = portalChoice || null;
      if (portalChoice) setSelectedPortal(portalChoice);
      setSigningIn(true);
      setAuthError('');
      try {
        const cred = await signInWithPopup(auth, googleProvider);
        if (cred.user.emailVerified && portalChoice) {
          const check = await loadOrInitProfile(cred.user);
          if (!check.allowed) {
            return false;
          }
        }
        return true;
      } catch (err) {
        activePortalAttemptRef.current = null;
        setAuthError(mapFirebaseAuthError(err));
        return false;
      } finally {
        setSigningIn(false);
      }
    },
    [setSelectedPortal, loadOrInitProfile]
  );

  const signInWithEmail = useCallback(
    async (
      email: string,
      password: string,
      portalChoice: UserRole
    ): Promise<{ ok: boolean; error?: string }> => {
      activePortalAttemptRef.current = portalChoice;
      setSelectedPortal(portalChoice);
      setSigningIn(true);
      setAuthError('');
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        if (cred.user.emailVerified) {
          const check = await loadOrInitProfile(cred.user);
          if (!check.allowed) {
            return { ok: false, error: check.error };
          }
        }
        return { ok: true };
      } catch (err) {
        activePortalAttemptRef.current = null;
        const message = mapFirebaseAuthError(err);
        return { ok: false, error: message };
      } finally {
        setSigningIn(false);
      }
    },
    [setSelectedPortal, loadOrInitProfile]
  );

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      portalChoice: UserRole
    ): Promise<{ ok: boolean; error?: string }> => {
      activePortalAttemptRef.current = portalChoice;
      setSelectedPortal(portalChoice);
      setSigningIn(true);
      setAuthError('');
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await sendEmailVerification(cred.user).catch(() => {});
        setNeedsEmailVerification(true);
        return { ok: true };
      } catch (err) {
        activePortalAttemptRef.current = null;
        const message = mapFirebaseAuthError(err);
        return { ok: false, error: message };
      } finally {
        setSigningIn(false);
      }
    },
    [setSelectedPortal]
  );

  const sendPasswordReset = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      const cleanEmail = email.trim();
      if (!cleanEmail) return { ok: false, error: 'Please enter your email address.' };
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        return { ok: true };
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        // Never leak whether an email address is registered
        if (code === 'auth/user-not-found') {
          return { ok: true };
        }
        return { ok: false, error: mapFirebaseAuthError(err) };
      }
    },
    []
  );

  const resendVerificationEmail = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!auth.currentUser) return { ok: false, error: 'Please sign in again first.' };
    try {
      await sendEmailVerification(auth.currentUser);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  }, []);

  const checkEmailVerification = useCallback(async (): Promise<{ verified: boolean; error?: string }> => {
    if (!auth.currentUser) return { verified: false, error: 'Please sign in again first.' };
    try {
      await reload(auth.currentUser);
      if (auth.currentUser.emailVerified) {
        await auth.currentUser.getIdToken(true);
        setFirebaseUser(auth.currentUser);
        setNeedsEmailVerification(false);
        await loadOrInitProfile(auth.currentUser);
        return { verified: true };
      }
      return { verified: false };
    } catch (err) {
      return { verified: false, error: mapFirebaseAuthError(err) };
    }
  }, [loadOrInitProfile]);

  const completeOnboarding = useCallback(
    async (data: {
      fullName: string;
      mobileNumber?: string;
      degree: DegreeType;
      collegeName?: string;
      graduationYear?: string;
      city?: string;
      cohort: string;
      targetRole: string;
      departmentTitle?: string;
      requestedRole?: UserRole;
    }) => {
      if (!firebaseUser) return;
      const userPath = `users/${firebaseUser.uid}`;
      const isPrimarySuperAdmin =
        firebaseUser.emailVerified &&
        firebaseUser.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();
      const isSa = isPrimarySuperAdmin || inSuperAdminRegistry;
      const isApprovedAdmin = isSa || inAdminRegistry;

      const ref = doc(db, 'users', firebaseUser.uid);
      const cleanName = data.fullName.trim().slice(0, 120) || 'Pharmacy Learner';
      const cleanMobile = (data.mobileNumber || '')
        .replace(/[^\d+\s()-]/g, '')
        .trim()
        .slice(0, 20);
      const cleanCollege = (data.collegeName || '').trim().slice(0, 140);
      const cleanGradYear = (data.graduationYear || '').trim().slice(0, 10);
      const cleanCity = (data.city || '').trim().slice(0, 80);
      const cleanCohort = data.cohort.trim().slice(0, 60) || 'Hyderabad Cohort 2026';
      const cleanRole = data.targetRole.trim().slice(0, 100) || 'Drug Safety Associate / PV Associate';
      const cleanDept = (data.departmentTitle || '').trim().slice(0, 100);
      const reqRole: UserRole = isApprovedAdmin
        ? 'admin'
        : data.requestedRole || selectedPortal;

      let createdAtIso = profile?.createdAtIso || new Date().toISOString();
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const existingData = snap.data();
          const existingCategory: UserRole =
            existingData.requestedRole === 'admin' || existingData.role === 'admin' || existingData.role === 'trainer'
              ? 'admin'
              : 'student';
          createdAtIso = existingData.createdAt?.toDate?.()?.toISOString?.() || createdAtIso;
          await updateDoc(ref, {
            fullName: cleanName,
            ...(cleanMobile.length >= 7 ? { mobileNumber: cleanMobile } : {}),
            degree: data.degree,
            ...(cleanCollege ? { collegeName: cleanCollege } : {}),
            ...(cleanGradYear ? { graduationYear: cleanGradYear } : {}),
            ...(cleanCity ? { city: cleanCity } : {}),
            cohort: cleanCohort,
            targetRole: cleanRole,
            ...(cleanDept ? { departmentTitle: cleanDept } : {}),
            onboardingComplete: true,
            lastActiveAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setHasExistingDoc(true);
          setLockedCategory(isSa ? null : existingCategory);
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  fullName: cleanName,
                  mobileNumber: cleanMobile.length >= 7 ? cleanMobile : prev.mobileNumber,
                  degree: data.degree,
                  collegeName: cleanCollege || prev.collegeName,
                  graduationYear: cleanGradYear || prev.graduationYear,
                  city: cleanCity || prev.city,
                  cohort: cleanCohort,
                  targetRole: cleanRole,
                  departmentTitle: cleanDept || prev.departmentTitle,
                  onboardingComplete: true,
                  lastActiveAtIso: new Date().toISOString(),
                }
              : prev
          );
        } else {
          createdAtIso = new Date().toISOString();
          const initialApproval: ApprovalStatus = isApprovedAdmin ? 'approved' : 'pending';
          await setDoc(ref, {
            uid: firebaseUser.uid,
            fullName: cleanName,
            email: (firebaseUser.email || '').slice(0, 160),
            ...(cleanMobile.length >= 7 ? { mobileNumber: cleanMobile } : {}),
            role: isApprovedAdmin ? 'admin' : 'student',
            requestedRole: reqRole,
            isSuperAdmin: isSa,
            approvalStatus: initialApproval,
            ...(cleanDept ? { departmentTitle: cleanDept } : {}),
            degree: data.degree,
            ...(cleanCollege ? { collegeName: cleanCollege } : {}),
            ...(cleanGradYear ? { graduationYear: cleanGradYear } : {}),
            ...(cleanCity ? { city: cleanCity } : {}),
            cohort: cleanCohort,
            targetRole: cleanRole,
            onboardingComplete: true,
            lastActiveAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setHasExistingDoc(true);
          setLockedCategory(isSa ? null : reqRole);
          setSelectedPortal(isSa ? selectedPortal : reqRole);
          setProfile({
            uid: firebaseUser.uid,
            fullName: cleanName,
            email: firebaseUser.email || '',
            mobileNumber: cleanMobile.length >= 7 ? cleanMobile : undefined,
            role: isApprovedAdmin ? 'admin' : 'student',
            requestedRole: reqRole,
            isSuperAdmin: isSa,
            approvalStatus: initialApproval,
            departmentTitle: cleanDept || undefined,
            degree: data.degree,
            collegeName: cleanCollege || undefined,
            graduationYear: cleanGradYear || undefined,
            city: cleanCity || undefined,
            cohort: cleanCohort,
            targetRole: cleanRole,
            onboardingComplete: true,
            createdAtIso,
            lastActiveAtIso: new Date().toISOString(),
            recommendationTag: 'none',
          });
        }
        lastTouchRef.current = Date.now();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, userPath);
      }
    },
    [firebaseUser, profile?.createdAtIso, inSuperAdminRegistry, inAdminRegistry, selectedPortal, setSelectedPortal]
  );

  const updateProfileFields = useCallback(
    async (data: {
      fullName: string;
      mobileNumber?: string;
      degree: DegreeType;
      collegeName?: string;
      graduationYear?: string;
      city?: string;
      cohort: string;
      targetRole: string;
    }) => {
      await completeOnboarding(data);
    },
    [completeOnboarding]
  );

  const signOut = useCallback(async () => {
    setAuthError('');
    await firebaseSignOut(auth);
    setProfile(null);
    setInSuperAdminRegistry(false);
    setInAdminRegistry(false);
    setHasExistingDoc(false);
    setLockedCategory(null);
  }, []);

  const isSuperAdmin =
    Boolean(
      firebaseUser?.emailVerified &&
        firebaseUser.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()
    ) || inSuperAdminRegistry;

  const isOrgAdmin =
    isSuperAdmin ||
    inAdminRegistry ||
    (profile?.role === 'admin' && profile?.approvalStatus === 'approved');

  const isApproved = isOrgAdmin || (profile?.approvalStatus ?? 'approved') === 'approved';
  const isPendingApproval = Boolean(
    profile?.onboardingComplete && !isOrgAdmin && profile?.approvalStatus === 'pending'
  );
  const isRejected = Boolean(
    profile?.onboardingComplete && !isOrgAdmin && profile?.approvalStatus === 'rejected'
  );

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        selectedPortal,
        setSelectedPortal,
        hasExistingDoc,
        lockedCategory,
        isSuperAdmin,
        isOrgAdmin,
        isTrainer: isOrgAdmin,
        isApproved,
        isPendingApproval,
        isRejected,
        needsEmailVerification,
        authError,
        clearAuthError,
        signingIn,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        checkEmailVerification,
        refreshProfile,
        completeOnboarding,
        updateProfileFields,
        touchActivity,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
