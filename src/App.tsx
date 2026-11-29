import React, { useCallback, useEffect, useState } from 'react';
import {
  Home,
  Users,
  ClipboardCheck,
  UserCheck,
  Globe,
  FileSpreadsheet,
  Package,
  LogOut,
  Menu,
  X,
  GraduationCap,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  ADMIN_EMAIL,
  EXTERNAL_PORTALS,
  SCHOOL_CODE,
  SCHOOL_NAME,
  type Announcement,
  type Attendance,
  type HomeroomTeacher,
  type NavSection,
  type Student,
  type StudentDocument,
  type UserRole,
} from './types';
import { LoginGate } from './components/LoginGate';
import { HomeDashboard } from './components/HomeDashboard';
import { StudentsModule } from './components/StudentsModule';
import { HomeroomTeachersModule } from './components/HomeroomTeachersModule';
import { AttendanceModule } from './components/AttendanceModule';
import { ExternalPortalView } from './components/ExternalPortalView';

interface ToastState {
  id: number;
  message: string;
  type: 'success' | 'error';
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [userRole, setUserRole] = useState<UserRole>('user');
  const [assignedClass, setAssignedClass] = useState<string | undefined>(undefined);
  const [roleResolved, setRoleResolved] = useState(false);

  const [activeNav, setActiveNav] = useState<NavSection>('beranda');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [emblemFailed, setEmblemFailed] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Real-time cloud collections
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [homeroomTeachers, setHomeroomTeachers] = useState<HomeroomTeacher[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [studentDocuments, setStudentDocuments] = useState<StudentDocument[]>([]);
  const [attendances, setAttendances] = useState<Attendance[]>([]);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' = 'success') => {
      const id = Date.now();
      setToast({ id, message, type });
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 4200);
    },
    []
  );

  // 1. Auth state listener (Persists automatically after first sign-in)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setUserRole('user');
        setAssignedClass(undefined);
        setRoleResolved(false);
        setAnnouncements([]);
        setHomeroomTeachers([]);
        setStudents([]);
        setStudentDocuments([]);
        setAttendances([]);
      }
    });
    return () => unsub();
  }, []);

  // 2. Role resolution (Admin vs Wali Kelas vs Authenticated Teacher/User)
  useEffect(() => {
    if (!authReady || !user) return;
    const email = (user.email || '').toLowerCase();

    if (email === ADMIN_EMAIL) {
      setUserRole('admin');
      setAssignedClass(undefined);
      setRoleResolved(true);
      return;
    }

    setRoleResolved(false);
    const q = query(
      collection(db, 'homeroomTeachers'),
      where('email', '==', email)
    );

    const unsub = onSnapshot(
      q,
      async (snapshot) => {
        const activeMatch = snapshot.docs.find(
          (d) => d.data().isActive === true
        );
        if (activeMatch) {
          const data = activeMatch.data();
          try {
            await setDoc(doc(db, 'waliAccess', user.uid), {
              teacherId: activeMatch.id,
              email,
              assignedClass: data.assignedClass,
              updatedAt: serverTimestamp(),
            });
            setUserRole('wali_kelas');
            setAssignedClass(String(data.assignedClass));
          } catch (err) {
            handleFirestoreError(
              err,
              OperationType.WRITE,
              `waliAccess/${user.uid}`
            );
          }
        } else {
          setUserRole('user');
          setAssignedClass(undefined);
        }
        setRoleResolved(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'homeroomTeachers');
      }
    );

    return () => unsub();
  }, [authReady, user]);

  // 3. Real-time Announcements subscription
  useEffect(() => {
    if (!authReady || !user || !roleResolved) return;
    const ref =
      userRole === 'admin'
        ? collection(db, 'announcements')
        : query(collection(db, 'announcements'), where('isPublished', '==', true));

    const unsub = onSnapshot(
      ref,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Announcement, 'id'>),
        }));
        list.sort((a, b) => {
          const ta =
            (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          const tb =
            (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          return tb - ta;
        });
        setAnnouncements(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'announcements');
      }
    );

    return () => unsub();
  }, [authReady, user, roleResolved, userRole]);

  // 4. Real-time Homeroom Teachers subscription (Admin only)
  useEffect(() => {
    if (!authReady || !user || !roleResolved || userRole !== 'admin') return;
    const unsub = onSnapshot(
      collection(db, 'homeroomTeachers'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<HomeroomTeacher, 'id'>),
        }));
        list.sort((a, b) => a.assignedClass.localeCompare(b.assignedClass));
        setHomeroomTeachers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'homeroomTeachers');
      }
    );
    return () => unsub();
  }, [authReady, user, roleResolved, userRole]);

  // 5. Real-time Students & StudentDocuments subscription (Admin & Wali Kelas)
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !roleResolved ||
      (userRole !== 'admin' && userRole !== 'wali_kelas')
    ) {
      setStudents([]);
      setStudentDocuments([]);
      return;
    }

    const studentsQuery =
      userRole === 'admin'
        ? collection(db, 'students')
        : query(collection(db, 'students'), where('schoolCode', '==', SCHOOL_CODE));

    const docsQuery =
      userRole === 'admin'
        ? collection(db, 'studentDocuments')
        : query(
            collection(db, 'studentDocuments'),
            where('direction', 'in', ['Masuk', 'Keluar'])
          );

    const unsubStudents = onSnapshot(
      studentsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Student, 'id'>),
        }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setStudents(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'students');
      }
    );

    const unsubDocs = onSnapshot(
      docsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StudentDocument, 'id'>),
        }));
        setStudentDocuments(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'studentDocuments');
      }
    );

    return () => {
      unsubStudents();
      unsubDocs();
    };
  }, [authReady, user, roleResolved, userRole]);

  // 6. Real-time Attendances subscription
  useEffect(() => {
    if (!authReady || !user || !roleResolved) return;

    if (userRole === 'admin') {
      const unsub = onSnapshot(
        collection(db, 'attendances'),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Attendance, 'id'>),
          }));
          list.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
          setAttendances(list);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'attendances');
        }
      );
      return () => unsub();
    }

    // For Wali Kelas & regular users, subscribe safely matching firestore.rules
    let ownRows: Attendance[] = [];
    let muridRows: Attendance[] = [];

    const mergeAndSort = () => {
      const map = new Map<string, Attendance>();
      for (const r of ownRows) map.set(r.id, r);
      for (const r of muridRows) map.set(r.id, r);
      const merged = Array.from(map.values());
      merged.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      setAttendances(merged);
    };

    const unsubOwn = onSnapshot(
      query(collection(db, 'attendances'), where('submittedByUid', '==', user.uid)),
      (snap) => {
        ownRows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Attendance, 'id'>),
        }));
        mergeAndSort();
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'attendances');
      }
    );

    let unsubMurid = () => {};
    if (userRole === 'wali_kelas') {
      unsubMurid = onSnapshot(
        query(collection(db, 'attendances'), where('personType', '==', 'Murid')),
        (snap) => {
          muridRows = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Attendance, 'id'>),
          }));
          mergeAndSort();
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'attendances');
        }
      );
    }

    return () => {
      unsubOwn();
      unsubMurid();
    };
  }, [authReady, user, roleResolved, userRole]);

  const handleLogin = async () => {
    setLoginError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Gagal masuk dengan akun Google. Coba kembali.';
      setLoginError(msg);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveNav('beranda');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-2 border-[#0F2342] border-t-[#C59B27] rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#0F2342]">
            Memuat sesi portal {SCHOOL_NAME}...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginGate onLogin={handleLogin} errorMessage={loginError} />;
  }

  if (!roleResolved) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-2 border-[#0F2342] border-t-[#C59B27] rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#0F2342]">
            Menyiapkan hak akses akun...
          </p>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
  }> = [
    { id: 'beranda', label: 'Beranda', icon: Home, visible: true },
    {
      id: 'siswa',
      label: 'Data Siswa',
      icon: Users,
      visible: userRole === 'admin' || userRole === 'wali_kelas',
    },
    { id: 'presensi', label: 'Presensi', icon: ClipboardCheck, visible: true },
    {
      id: 'wali-kelas',
      label: 'Wali Kelas',
      icon: UserCheck,
      visible: userRole === 'admin',
    },
    {
      id: 'website-sekolah',
      label: 'Website Sekolah',
      icon: Globe,
      visible: true,
    },
    {
      id: 'surat-menyurat',
      label: 'Surat Menyurat',
      icon: FileSpreadsheet,
      visible: true,
    },
    {
      id: 'inventaris',
      label: 'Inventaris Barang',
      icon: Package,
      visible: true,
    },
  ];

  const activeNavLabel =
    navItems.find((n) => n.id === activeNav)?.label ?? 'Beranda';

  const roleBadgeText =
    userRole === 'admin'
      ? 'Admin Sekolah'
      : userRole === 'wali_kelas'
        ? `Wali Kelas ${assignedClass ?? ''}`
        : 'Guru / Staf';

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0F2342] text-white border-r border-[#1B365D]">
        <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#09172E] border border-[#C59B27]/40 overflow-hidden flex items-center justify-center shrink-0">
            {!emblemFailed ? (
              <img
                src="/src/assets/images/school_emblem_crest_1795909648850.jpg"
                alt="Lambang SMA Negeri 3 Torgamba"
                referrerPolicy="no-referrer"
                onError={() => setEmblemFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <GraduationCap className="w-5 h-5 text-[#C59B27]" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">{SCHOOL_NAME}</p>
            <p className="text-[11px] text-[#E5C665] font-mono">
              NPSN {SCHOOL_CODE}
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveNav(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-[#C59B27] text-[#09172E] font-semibold'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
        </nav>

        <div className="p-4 border-t border-white/10 text-xs text-slate-300 space-y-2">
          <div className="truncate font-semibold text-white">
            {user.displayName || user.email}
          </div>
          <div className="text-[11px] text-[#E5C665]">{roleBadgeText}</div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full mt-2 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/20 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Akun
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#09172E]/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#0F2342] text-white flex flex-col h-full z-10">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <span className="text-sm font-bold">{SCHOOL_NAME}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {navItems
                .filter((item) => item.visible)
                .map((item) => {
                  const Icon = item.icon;
                  const isActive = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveNav(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#C59B27] text-[#09172E] font-semibold'
                          : 'text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
            </nav>
            <div className="p-4 border-t border-white/10">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-white/10 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar Akun
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, Account profile on right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-[#0F2342] hover:bg-slate-100 rounded-lg"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 hidden sm:inline">
                Sistem Pendataan Sekolah
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-bold text-[#0F2342] truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0 text-xs">
            <div className="hidden sm:block text-right">
              <p className="font-semibold text-[#0F2342] truncate max-w-[220px]">
                {user.email}
              </p>
              <p className="text-[11px] text-[#A88218] font-medium">
                {roleBadgeText}
              </p>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {activeNav === 'beranda' && (
            <HomeDashboard
              userEmail={user.email || ''}
              userUid={user.uid}
              userRole={userRole}
              assignedClass={assignedClass}
              announcements={announcements}
              students={students}
              attendances={attendances}
              onNavigate={setActiveNav}
              onNotify={showToast}
            />
          )}

          {activeNav === 'siswa' && (
            <StudentsModule
              userUid={user.uid}
              userRole={userRole}
              assignedClass={assignedClass}
              students={students}
              studentDocuments={studentDocuments}
              onNotify={showToast}
            />
          )}

          {activeNav === 'presensi' && (
            <AttendanceModule
              userEmail={user.email || ''}
              userDisplayName={user.displayName || ''}
              userUid={user.uid}
              userRole={userRole}
              attendances={attendances}
              onNotify={showToast}
            />
          )}

          {activeNav === 'wali-kelas' && (
            <HomeroomTeachersModule
              userUid={user.uid}
              isAdmin={userRole === 'admin'}
              teachers={homeroomTeachers}
              onNotify={showToast}
            />
          )}

          {(activeNav === 'website-sekolah' ||
            activeNav === 'surat-menyurat' ||
            activeNav === 'inventaris') && (
            <ExternalPortalView portal={EXTERNAL_PORTALS[activeNav]} />
          )}
        </main>
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl border text-xs font-medium flex items-center gap-2.5 shadow-sm ${
            toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-[#0F2342] border-[#1B365D] text-white'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#E5C665] shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
