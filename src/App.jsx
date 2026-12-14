import React, { useState, useEffect, useMemo } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  reauthenticateWithCredential,
  EmailAuthProvider,
  onAuthStateChanged,
  signOut,
} from 'firebase/auth';
import {
  collection,
  addDoc,
  setDoc,
  updateDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  limit,
  where,
  getDocs,
  runTransaction,
  Timestamp,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  BookOpen,
  Sparkles,
  Plus,
  Search,
  AlertTriangle,
  Download,
  History,
  LogOut,
  Edit3,
  Package,
  FolderPlus,
  Trash2,
  TrendingDown,
  FileSpreadsheet,
  FileText,
  MailCheck,
  ShieldAlert,
  UserCheck,
  Users,
  UserCircle,
  Lock,
  Bell,
  RefreshCw,
  Clock,
  KeyRound,
  ArrowLeft,
  SlidersHorizontal,
  Info,
  X,
  Check,
} from 'lucide-react';
import { auth, db } from './firebase';

const ADMIN_EMAILS = ['admin@harekrishnamandir.com', 'admin@hkm.com'];
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
const SESSION_KEY_PREFIX = 'hkm_session_start_';

const DEFAULT_CATEGORIES = [
  'Books',
  'Tulsi Mala & Japa',
  'Deity & Puja Items',
  'Incense & Attar',
  'Other',
];

const LANGUAGES = [
  'Hindi',
  'English',
  'Sanskrit',
  'Bengali',
  'Gujarati',
  'Marathi',
  'Telugu',
  'Tamil',
  'N/A',
];

const getLocalDateInputString = (dateObj = new Date()) => {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const escapeXml = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const escapeHtml = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const formatFullName = (first, middle, last) =>
  [first, middle, last]
    .map((part) => (part || '').trim())
    .filter(Boolean)
    .join(' ');

const validateStrongPassword = (pwd) => ({
  minLength: pwd.length >= 6,
  uppercase: /[A-Z]/.test(pwd),
  lowercase: /[a-z]/.test(pwd),
  number: /[0-9]/.test(pwd),
  special: /[^A-Za-z0-9]/.test(pwd),
});

const isPasswordValid = (checks) =>
  checks.minLength &&
  checks.uppercase &&
  checks.lowercase &&
  checks.number &&
  checks.special;

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [emailVerified, setEmailVerified] = useState(false);

  // Auth Form State (Sign In vs Sign Up vs Forgot Password)
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup' | 'forgot'
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [resetSuccessMessage, setResetSuccessMessage] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Email Action Link Password Reset State (?mode=resetPassword&oobCode=...)
  const [oobCode, setOobCode] = useState('');
  const [oobEmail, setOobEmail] = useState('');
  const [oobNewPassword, setOobNewPassword] = useState('');
  const [oobConfirmPassword, setOobConfirmPassword] = useState('');
  const [oobError, setOobError] = useState('');
  const [oobSuccess, setOobSuccess] = useState('');
  const [oobLoading, setOobLoading] = useState(false);

  // Profile Modal State (Logged-In Users & Admins)
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isProfileUnlocked, setIsProfileUnlocked] = useState(false);
  const [profileGatePassword, setProfileGatePassword] = useState('');
  const [profileGateError, setProfileGateError] = useState('');
  const [isVerifyingProfilePwd, setIsVerifyingProfilePwd] = useState(false);

  const [profileFirstName, setProfileFirstName] = useState('');
  const [profileMiddleName, setProfileMiddleName] = useState('');
  const [profileLastName, setProfileLastName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileFieldErrors, setProfileFieldErrors] = useState({});
  const [profileModalError, setProfileModalError] = useState('');
  const [profileModalSuccess, setProfileModalSuccess] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSendingResetFromProfile, setIsSendingResetFromProfile] =
    useState(false);

  // Verification & User Profile / Role State
  const [verificationMessage, setVerificationMessage] = useState('');
  const [checkingVerification, setCheckingVerification] = useState(false);
  const [userProfile, setUserProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [allUsers, setAllUsers] = useState([]);
  const [isUsersModalOpen, setIsUsersModalOpen] = useState(false);
  const [isGrantAllConfirmOpen, setIsGrantAllConfirmOpen] = useState(false);
  const [isGrantingAll, setIsGrantingAll] = useState(false);

  // Inventory, Categories & Logs State
  const [items, setItems] = useState([]);
  const [customCategoryDocs, setCustomCategoryDocs] = useState([]);
  const [logs, setLogs] = useState([]);
  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory' | 'logs'

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedSubCategories, setSelectedSubCategories] = useState([]);
  const [isSubCatFilterOpen, setIsSubCatFilterOpen] = useState(false);
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);

  // Add / Edit Item Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [isSavingItem, setIsSavingItem] = useState(false);
  const [itemModalError, setItemModalError] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    author: 'Srila Prabhupada',
    category: 'Books',
    subCategory: '',
    language: 'Hindi',
    price: 0,
    stock: 0,
    lowStockThreshold: 0,
  });

  // Update Sales Modal State
  const [salesItem, setSalesItem] = useState(null);
  const [salesCount, setSalesCount] = useState('');
  const [salesError, setSalesError] = useState('');
  const [isSavingSales, setIsSavingSales] = useState(false);

  // Main Add / Edit Category Popup State
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategoryName, setEditingCategoryName] = useState(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [subCategories, setSubCategories] = useState([]);
  const [categoryError, setCategoryError] = useState('');

  // Nested Sub-Category Popup State
  const [isSubCatModalOpen, setIsSubCatModalOpen] = useState(false);
  const [draftSubCats, setDraftSubCats] = useState([
    { name: '', details: '', originalName: '' },
  ]);

  // Custom Delete Confirmation & Info Modals
  const [categoryToDelete, setCategoryToDelete] = useState(null);
  const [infoCategoryName, setInfoCategoryName] = useState(null);
  const [itemToDelete, setItemToDelete] = useState(null);

  // Download Activity Excel Modal State
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return getLocalDateInputString(d);
  });
  const [dateTo, setDateTo] = useState(() => getLocalDateInputString());
  const [downloadError, setDownloadError] = useState('');
  const [isDownloadingLogs, setIsDownloadingLogs] = useState(false);

  // Export Stock Modal State
  const [isExportStockModalOpen, setIsExportStockModalOpen] = useState(false);
  const [exportCategory, setExportCategory] = useState('All');
  const [exportSubCategory, setExportSubCategory] = useState('All');
  const [exportFormat, setExportFormat] = useState('excel');
  const [exportError, setExportError] = useState('');

  const isPrimaryAdmin = ADMIN_EMAILS.includes(
    (user?.email || '').trim().toLowerCase()
  );
  const isAdmin =
    isPrimaryAdmin ||
    (userProfile?.role === 'admin' && userProfile?.status === 'approved');
  const isApprovedUser =
    isAdmin || (emailVerified && userProfile?.status === 'approved');

  // Live reference to the currently selected salesItem (reflects real-time updates)
  const liveSalesItem = useMemo(() => {
    if (!salesItem) return null;
    return items.find((i) => i.id === salesItem.id) || salesItem;
  }, [items, salesItem]);

  // Password rule checks (matching Firebase Console password policy)
  const passwordChecks = useMemo(
    () => validateStrongPassword(password),
    [password]
  );
  const oobPasswordChecks = useMemo(
    () => validateStrongPassword(oobNewPassword),
    [oobNewPassword]
  );

  // Detect Firebase Password Reset Action Link (?mode=resetPassword&oobCode=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const code = params.get('oobCode');

    if (mode === 'resetPassword' && code) {
      setOobCode(code);
      setOobLoading(true);
      verifyPasswordResetCode(auth, code)
        .then((verifiedEmail) => {
          setOobEmail(verifiedEmail);
        })
        .catch(() => {
          setOobError(
            'This password reset link is invalid or has already expired. Please request a new reset link.'
          );
        })
        .finally(() => {
          setOobLoading(false);
        });
    }
  }, []);

  // Listen to Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setEmailVerified(Boolean(currentUser?.emailVerified));
      if (!currentUser) {
        setUserProfile(null);
        setProfileLoading(false);
      } else {
        setProfileLoading(true);
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Auto-Logout Non-Admin Users After 3 Days (72 Hours)
  useEffect(() => {
    if (!user || profileLoading || isAdmin) return;

    const storageKey = `${SESSION_KEY_PREFIX}${user.uid}`;
    let sessionStart = Number(localStorage.getItem(storageKey));

    if (!sessionStart || Number.isNaN(sessionStart)) {
      const firebaseSignInMs = user.metadata?.lastSignInTime
        ? new Date(user.metadata.lastSignInTime).getTime()
        : Date.now();
      sessionStart = Number.isNaN(firebaseSignInMs)
        ? Date.now()
        : firebaseSignInMs;
      localStorage.setItem(storageKey, String(sessionStart));
    }

    const forceExpireLogout = () => {
      localStorage.removeItem(storageKey);
      setFirstName('');
      setMiddleName('');
      setLastName('');
      setPhoneNumber('');
      setEmail('');
      setPassword('');
      setAuthMode('login');
      setAuthError(
        'Your 3-day session has expired for security. Please sign in again.'
      );
      signOut(auth);
    };

    const elapsed = Date.now() - sessionStart;
    if (elapsed >= THREE_DAYS_MS) {
      forceExpireLogout();
      return;
    }

    const remainingMs = THREE_DAYS_MS - elapsed;
    const expiryTimer = setTimeout(forceExpireLogout, remainingMs);
    const periodicCheck = setInterval(() => {
      const currentStart =
        Number(localStorage.getItem(storageKey)) || sessionStart;
      if (Date.now() - currentStart >= THREE_DAYS_MS) {
        forceExpireLogout();
      }
    }, 60 * 1000);

    return () => {
      clearTimeout(expiryTimer);
      clearInterval(periodicCheck);
    };
  }, [user, profileLoading, isAdmin]);

  // Listen to Current User's Firestore Profile (`users/{uid}`)
  useEffect(() => {
    if (!user) return;

    const userDocRef = doc(db, 'users', user.uid);
    const unsubProfile = onSnapshot(
      userDocRef,
      async (snap) => {
        if (snap.exists()) {
          setUserProfile({ id: snap.id, ...snap.data() });
          setProfileLoading(false);
        } else {
          const fallbackName =
            user.displayName ||
            (isPrimaryAdmin
              ? 'Mandir Admin'
              : user.email?.split('@')[0] || 'User');
          const nameParts = fallbackName.trim().split(/\s+/);
          const initialProfile = {
            firstName: nameParts[0] || '',
            middleName:
              nameParts.length > 2 ? nameParts.slice(1, -1).join(' ') : '',
            lastName:
              nameParts.length > 1 ? nameParts[nameParts.length - 1] : '',
            phone: '',
            name: fallbackName,
            email: user.email || '',
            role: isPrimaryAdmin ? 'admin' : 'user',
            status: isPrimaryAdmin ? 'approved' : 'unrequested',
            emailVerified: Boolean(user.emailVerified),
            createdAt: serverTimestamp(),
          };
          try {
            await setDoc(userDocRef, initialProfile);
          } catch (err) {
            setUserProfile(initialProfile);
            setProfileLoading(false);
          }
        }
      },
      () => {
        setProfileLoading(false);
      }
    );

    return () => unsubProfile();
  }, [user, isPrimaryAdmin]);

  // Admin Listener for All Registered Users / Access Requests
  useEffect(() => {
    if (!user || !isAdmin) {
      setAllUsers([]);
      return;
    }

    const usersQuery = query(
      collection(db, 'users'),
      orderBy('createdAt', 'desc')
    );
    const unsubAllUsers = onSnapshot(usersQuery, (snapshot) => {
      const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setAllUsers(list);
    });

    return () => unsubAllUsers();
  }, [user, isAdmin]);

  // Listen to Live Inventory, Categories & Logs ONLY once approved
  useEffect(() => {
    if (!user || !isApprovedUser) return;

    const itemsQuery = query(collection(db, 'items'), orderBy('name', 'asc'));
    const unsubItems = onSnapshot(itemsQuery, (snapshot) => {
      const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setItems(list);
    });

    const categoriesQuery = query(
      collection(db, 'categories'),
      orderBy('createdAt', 'asc')
    );
    const unsubCategories = onSnapshot(categoriesQuery, (snapshot) => {
      const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setCustomCategoryDocs(list);
    });

    let unsubLogs = () => {};
    if (isAdmin) {
      const logsQuery = query(
        collection(db, 'stockLogs'),
        orderBy('timestamp', 'desc'),
        limit(50)
      );
      unsubLogs = onSnapshot(logsQuery, (snapshot) => {
        const list = snapshot.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => {
            const timeA = a.timestamp?.toMillis
              ? a.timestamp.toMillis()
              : Date.now();
            const timeB = b.timestamp?.toMillis
              ? b.timestamp.toMillis()
              : Date.now();
            return timeB - timeA;
          });
        setLogs(list);
      });
    }

    return () => {
      unsubItems();
      unsubCategories();
      unsubLogs();
    };
  }, [user, isApprovedUser, isAdmin]);

  // Ensure non-admins stay on Inventory tab
  useEffect(() => {
    if (!isAdmin && activeTab !== 'inventory') {
      setActiveTab('inventory');
    }
  }, [isAdmin, activeTab]);

  // Pending Access Requests for Admin Alert
  const pendingUsers = useMemo(
    () =>
      allUsers.filter(
        (u) =>
          !ADMIN_EMAILS.includes((u.email || '').trim().toLowerCase()) &&
          u.status === 'pending'
      ),
    [allUsers]
  );

  // Email -> Full Name (First + Middle + Last) lookup map
  const userNameByEmail = useMemo(() => {
    const map = new Map();
    const registerUser = (u) => {
      const key = (u?.email || '').trim().toLowerCase();
      if (!key) return;
      const full =
        formatFullName(u.firstName, u.middleName, u.lastName) ||
        (u.name || '').trim();
      if (full) {
        map.set(key, full);
      }
    };

    allUsers.forEach(registerUser);
    if (userProfile) registerUser(userProfile);
    return map;
  }, [allUsers, userProfile]);

  const formatUserWithEmail = (rawEmail) => {
    const cleanEmail = (rawEmail || '').trim();
    if (!cleanEmail) return 'Admin';
    const key = cleanEmail.toLowerCase();
    const resolvedName =
      userNameByEmail.get(key) ||
      (ADMIN_EMAILS.includes(key) ? 'Admin' : cleanEmail.split('@')[0]);
    return `${resolvedName} (${cleanEmail})`;
  };

  // Set of soft-deleted or renamed-away category names (lowercase)
  const deletedCategorySet = useMemo(() => {
    const set = new Set();
    const activeNames = new Set();

    customCategoryDocs.forEach((docData) => {
      if (!docData.isDeleted && docData.name) {
        activeNames.add(docData.name.trim().toLowerCase());
      }
    });

    customCategoryDocs.forEach((docData) => {
      if (docData.isDeleted && docData.name) {
        const key = docData.name.trim().toLowerCase();
        if (!activeNames.has(key)) {
          set.add(key);
        }
      }
    });

    return set;
  }, [customCategoryDocs]);

  // Visible (non-deleted) inventory items
  const visibleItems = useMemo(() => {
    return items.filter(
      (item) =>
        !item.isDeleted &&
        !item.isHiddenByCategory &&
        !deletedCategorySet.has((item.category || '').trim().toLowerCase())
    );
  }, [items, deletedCategorySet]);

  // Combined Dynamic Categories List + Sub-Category Lookup Map (excluding soft-deleted)
  const { categories, subCategoriesByCategory } = useMemo(() => {
    const seen = new Set();
    const merged = [];
    const subMap = {};

    const addUnique = (cat) => {
      const clean = cat?.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (deletedCategorySet.has(key)) return;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(clean);
      }
    };

    DEFAULT_CATEGORIES.forEach(addUnique);

    customCategoryDocs.forEach((docData) => {
      if (docData.isDeleted) return;
      const clean = docData?.name?.trim();
      if (!clean) return;
      addUnique(clean);
      if (
        Array.isArray(docData.subCategories) &&
        docData.subCategories.length > 0
      ) {
        subMap[clean] = docData.subCategories;
      }
    });

    visibleItems.forEach((item) => addUnique(item.category));

    return { categories: merged, subCategoriesByCategory: subMap };
  }, [customCategoryDocs, visibleItems, deletedCategorySet]);

  // Available sub-categories (or languages for Books) for the Inventory Filter dropdown
  const filterableSubCategories = useMemo(() => {
    const getEffectiveSub = (item) =>
      item.category === 'Books'
        ? item.language && item.language !== 'N/A'
          ? item.language
          : ''
        : (item.subCategory || '').trim();

    if (selectedCategory === 'All') {
      const allSubs = new Set();
      Object.values(subCategoriesByCategory).forEach((list) => {
        list.forEach((sc) => {
          if (sc.name?.trim()) allSubs.add(sc.name.trim());
        });
      });
      visibleItems.forEach((item) => {
        const sub = getEffectiveSub(item);
        if (sub) allSubs.add(sub);
      });
      return Array.from(allSubs);
    }

    if (selectedCategory === 'Books') {
      const fromItems = visibleItems
        .filter((i) => i.category === 'Books')
        .map(getEffectiveSub)
        .filter(Boolean);
      return Array.from(
        new Set([...LANGUAGES.filter((l) => l !== 'N/A'), ...fromItems])
      );
    }

    const configured = (subCategoriesByCategory[selectedCategory] || [])
      .map((sc) => sc.name?.trim())
      .filter(Boolean);
    const fromItems = visibleItems
      .filter((i) => i.category === selectedCategory)
      .map(getEffectiveSub)
      .filter(Boolean);
    return Array.from(new Set([...configured, ...fromItems]));
  }, [selectedCategory, subCategoriesByCategory, visibleItems]);

  // Filtered Items
  const filteredItems = useMemo(() => {
    return visibleItems.filter((item) => {
      const matchesSearch =
        item.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.author?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.subCategory?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.language?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory =
        selectedCategory === 'All' || item.category === selectedCategory;
      const effectiveSub =
        item.category === 'Books'
          ? item.language && item.language !== 'N/A'
            ? item.language
            : ''
          : (item.subCategory || '').trim();
      const matchesSubCategory =
        selectedSubCategories.length === 0 ||
        selectedSubCategories.some(
          (sel) => sel.toLowerCase() === effectiveSub.toLowerCase()
        );
      const matchesLowStock =
        !showLowStockOnly ||
        Number(item.stock) <= Number(item.lowStockThreshold ?? 5);

      return (
        matchesSearch &&
        matchesCategory &&
        matchesSubCategory &&
        matchesLowStock
      );
    });
  }, [
    visibleItems,
    searchTerm,
    selectedCategory,
    selectedSubCategories,
    showLowStockOnly,
  ]);

  // Handle Sign In, Sign Up, or Password Reset with Mandatory Validation First
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setFieldErrors({});
    setResetSuccessMessage('');
    setVerificationMessage('');

    const trimmedFirst = firstName.trim();
    const trimmedMiddle = middleName.trim();
    const trimmedLast = lastName.trim();
    const trimmedPhone = phoneNumber.trim();
    const trimmedEmail = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const errors = {};

    if (authMode === 'forgot') {
      if (!trimmedEmail) {
        errors.email = true;
        setFieldErrors(errors);
        setAuthError('Please enter your Email Address.');
        return;
      }
      if (!emailRegex.test(trimmedEmail)) {
        errors.email = true;
        setFieldErrors(errors);
        setAuthError('Please enter a valid email address.');
        return;
      }

      setAuthSubmitting(true);
      try {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setResetSuccessMessage(
          `Password reset link sent to ${trimmedEmail}. Please check your inbox (and Spam/Junk folder) to set a new password.`
        );
      } catch (err) {
        if (err.code === 'auth/user-not-found') {
          setAuthError('No account found with this email address.');
        } else if (err.code === 'auth/invalid-email') {
          setAuthError('Please enter a valid email address.');
        } else {
          setAuthError(err.message || 'Unable to send reset link.');
        }
      } finally {
        setAuthSubmitting(false);
      }
      return;
    }

    if (authMode === 'login') {
      if (!trimmedEmail) errors.email = true;
      if (!password) errors.password = true;

      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        if (errors.email && errors.password) {
          setAuthError('Please enter your Email Address and Password.');
        } else if (errors.email) {
          setAuthError('Please enter your Email Address.');
        } else {
          setAuthError('Please enter your Password.');
        }
        return;
      }

      if (!emailRegex.test(trimmedEmail)) {
        setFieldErrors({ email: true });
        setAuthError('Please enter a valid email address.');
        return;
      }

      setAuthSubmitting(true);
      try {
        const cred = await signInWithEmailAndPassword(
          auth,
          trimmedEmail,
          password
        );
        localStorage.setItem(
          `${SESSION_KEY_PREFIX}${cred.user.uid}`,
          String(Date.now())
        );
        setEmailVerified(Boolean(cred.user.emailVerified));
      } catch (err) {
        if (
          err.code === 'auth/invalid-credential' ||
          err.code === 'auth/user-not-found' ||
          err.code === 'auth/wrong-password'
        ) {
          setAuthError(
            'Invalid email or password. If you are a new user, please switch to the "Sign Up" tab to register first.'
          );
        } else if (err.code === 'auth/invalid-email') {
          setAuthError('Please enter a valid email address.');
        } else if (err.code === 'auth/too-many-requests') {
          setAuthError(
            'Too many failed attempts. Please wait a few minutes or reset your password.'
          );
        } else {
          setAuthError(err.message || 'Sign in failed. Please try again.');
        }
      } finally {
        setAuthSubmitting(false);
      }
      return;
    }

    // authMode === 'signup'
    if (!trimmedFirst) errors.firstName = true;
    if (!trimmedLast) errors.lastName = true;
    if (!trimmedEmail) errors.email = true;
    if (!password) errors.password = true;

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const missing = [];
      if (errors.firstName) missing.push('First Name');
      if (errors.lastName) missing.push('Last Name');
      if (errors.email) missing.push('Email Address');
      if (errors.password) missing.push('Password');
      setAuthError(`Please enter ${missing.join(', ')}.`);
      return;
    }

    if (trimmedPhone && trimmedPhone.replace(/\D/g, '').length < 7) {
      setFieldErrors({ phoneNumber: true });
      setAuthError('Please enter a valid phone number.');
      return;
    }

    if (!emailRegex.test(trimmedEmail)) {
      setFieldErrors({ email: true });
      setAuthError('Please enter a valid email address.');
      return;
    }

    if (!isPasswordValid(passwordChecks)) {
      setFieldErrors({ password: true });
      setAuthError(
        'Password must be at least 6 characters and include an uppercase letter, a lowercase letter, a number, and a special character.'
      );
      return;
    }

    const combinedName = formatFullName(
      trimmedFirst,
      trimmedMiddle,
      trimmedLast
    );

    setAuthSubmitting(true);
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        trimmedEmail,
        password
      );
      localStorage.setItem(
        `${SESSION_KEY_PREFIX}${cred.user.uid}`,
        String(Date.now())
      );
      await updateProfile(cred.user, { displayName: combinedName });
      await setDoc(doc(db, 'users', cred.user.uid), {
        firstName: trimmedFirst,
        middleName: trimmedMiddle,
        lastName: trimmedLast,
        phone: trimmedPhone,
        name: combinedName,
        email: trimmedEmail,
        role: 'user',
        status: 'unrequested',
        emailVerified: false,
        createdAt: serverTimestamp(),
      });
      await sendEmailVerification(cred.user);
      setEmailVerified(false);
      setVerificationMessage(
        `Registration successful! A verification link has been sent to ${trimmedEmail}. Please verify your email address to continue.`
      );
    } catch (err) {
      if (err.code === 'auth/email-already-in-use') {
        setFieldErrors({ email: true });
        setAuthError(
          'This email is already registered. Please switch to the "Sign In" tab.'
        );
      } else if (err.code === 'auth/invalid-email') {
        setFieldErrors({ email: true });
        setAuthError('Please enter a valid email address.');
      } else if (err.code === 'auth/weak-password') {
        setFieldErrors({ password: true });
        setAuthError('Password is too weak. Please meet all password rules.');
      } else {
        setAuthError(err.message || 'Registration failed. Please try again.');
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  // Complete Password Reset from Email Link (?mode=resetPassword&oobCode=...)
  const handleConfirmOobReset = async (e) => {
    e.preventDefault();
    setOobError('');
    setOobSuccess('');

    if (!oobNewPassword || !oobConfirmPassword) {
      setOobError('Please enter and confirm your new password.');
      return;
    }

    if (!isPasswordValid(oobPasswordChecks)) {
      setOobError(
        'Password must be at least 6 characters and include an uppercase letter, a lowercase letter, a number, and a special character.'
      );
      return;
    }

    if (oobNewPassword !== oobConfirmPassword) {
      setOobError('New password and confirm password do not match.');
      return;
    }

    setOobLoading(true);
    try {
      await confirmPasswordReset(auth, oobCode, oobNewPassword);
      setOobSuccess(
        'Your password has been reset successfully! You can now sign in with your new password.'
      );
      setOobNewPassword('');
      setOobConfirmPassword('');
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (err) {
      setOobError(
        err.message ||
          'Failed to reset password. Please request a fresh reset link.'
      );
    } finally {
      setOobLoading(false);
    }
  };

  // Open Profile Modal (Requires password verification first for non-admin users)
  const openProfileModal = () => {
    const existingName =
      userProfile?.name ||
      user?.displayName ||
      (isPrimaryAdmin ? 'Mandir Admin' : '');
    const parts = existingName.trim().split(/\s+/).filter(Boolean);

    setProfileFirstName(userProfile?.firstName ?? parts[0] ?? '');
    setProfileMiddleName(
      userProfile?.middleName ??
        (parts.length > 2 ? parts.slice(1, -1).join(' ') : '')
    );
    setProfileLastName(
      userProfile?.lastName ?? (parts.length > 1 ? parts[parts.length - 1] : '')
    );
    setProfilePhone(userProfile?.phone ?? '');
    setProfileFieldErrors({});
    setProfileModalError('');
    setProfileModalSuccess('');
    setProfileGatePassword('');
    setProfileGateError('');
    setIsProfileUnlocked(isAdmin);
    setIsProfileModalOpen(true);
  };

  // Verify Password Before Allowing Non-Admin User to View/Edit Profile
  const handleVerifyProfilePassword = async (e) => {
    e.preventDefault();
    if (!user?.email || isVerifyingProfilePwd) return;

    setProfileGateError('');
    if (!profileGatePassword) {
      setProfileGateError('Please enter your password to continue.');
      return;
    }

    setIsVerifyingProfilePwd(true);
    try {
      const credential = EmailAuthProvider.credential(
        user.email,
        profileGatePassword
      );
      await reauthenticateWithCredential(user, credential);
      setProfileGatePassword('');
      setIsProfileUnlocked(true);
    } catch (err) {
      if (
        err.code === 'auth/wrong-password' ||
        err.code === 'auth/invalid-credential'
      ) {
        setProfileGateError('Incorrect password. Please try again.');
      } else if (err.code === 'auth/too-many-requests') {
        setProfileGateError(
          'Too many failed attempts. Please wait a few minutes and try again.'
        );
      } else {
        setProfileGateError(
          err.message || 'Unable to verify password. Please try again.'
        );
      }
    } finally {
      setIsVerifyingProfilePwd(false);
    }
  };

  // Save Updated Profile Fields (First Name, Middle Name, Last Name, Phone Number)
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!user || isSavingProfile) return;

    setProfileFieldErrors({});
    setProfileModalError('');
    setProfileModalSuccess('');

    const trimmedFirst = profileFirstName.trim();
    const trimmedMiddle = profileMiddleName.trim();
    const trimmedLast = profileLastName.trim();
    const trimmedPhone = profilePhone.trim();

    const errors = {};
    if (!trimmedFirst) errors.firstName = true;
    if (!trimmedLast) errors.lastName = true;

    if (Object.keys(errors).length > 0) {
      setProfileFieldErrors(errors);
      const missing = [];
      if (errors.firstName) missing.push('First Name');
      if (errors.lastName) missing.push('Last Name');
      setProfileModalError(`Please enter ${missing.join(' and ')}.`);
      return;
    }

    if (trimmedPhone && trimmedPhone.replace(/\D/g, '').length < 7) {
      setProfileFieldErrors({ phoneNumber: true });
      setProfileModalError('Please enter a valid phone number.');
      return;
    }

    const combinedName = formatFullName(
      trimmedFirst,
      trimmedMiddle,
      trimmedLast
    );

    setIsSavingProfile(true);
    try {
      await updateProfile(user, { displayName: combinedName });
      await setDoc(
        doc(db, 'users', user.uid),
        {
          firstName: trimmedFirst,
          middleName: trimmedMiddle,
          lastName: trimmedLast,
          phone: trimmedPhone,
          name: combinedName,
          email: user.email || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setProfileModalSuccess('Profile updated successfully!');
    } catch (err) {
      setProfileModalError(
        err.message || 'Failed to update profile. Please try again.'
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Send Password Reset Link from Profile Modal
  const handleSendResetLinkFromProfile = async () => {
    if (!user?.email || isSendingResetFromProfile) return;
    setProfileModalError('');
    setProfileModalSuccess('');
    setIsSendingResetFromProfile(true);
    try {
      await sendPasswordResetEmail(auth, user.email);
      setProfileModalSuccess(
        `Password reset link sent to ${user.email}. Please check your inbox (and Spam/Junk folder) to set a new password.`
      );
    } catch (err) {
      setProfileModalError(
        err.message || 'Unable to send password reset link. Please try again.'
      );
    } finally {
      setIsSendingResetFromProfile(false);
    }
  };

  // Check if user clicked the verification link in their inbox
  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    setCheckingVerification(true);
    setVerificationMessage('');
    try {
      await auth.currentUser.reload();
      const verified = Boolean(auth.currentUser.emailVerified);
      setEmailVerified(verified);
      if (verified) {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          emailVerified: true,
        });
      } else {
        setVerificationMessage(
          'Your email is not verified yet. Please open the link sent to your inbox (check Spam/Junk too), then click "I\'ve Verified My Email" again.'
        );
      }
    } catch (err) {
      setVerificationMessage(err.message);
    } finally {
      setCheckingVerification(false);
    }
  };

  // Resend verification link
  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      setVerificationMessage(
        `A fresh verification email has been sent to ${auth.currentUser.email}.`
      );
    } catch (err) {
      setVerificationMessage(err.message);
    }
  };

  // User sends access request to Admin
  const handleRequestAccess = async () => {
    if (!user) return;
    await updateDoc(doc(db, 'users', user.uid), {
      status: 'pending',
      emailVerified: true,
      requestedAt: serverTimestamp(),
    });
  };

  // Admin approves or rejects/revokes a user
  const handleUpdateUserStatus = async (targetUser, newStatus) => {
    await updateDoc(doc(db, 'users', targetUser.id), {
      status: newStatus,
      reviewedBy: user.email,
      reviewedAt: serverTimestamp(),
    });
  };

  // Admin approves all currently pending users (excluding declined/rejected users)
  const handleGrantAccessToAllPending = async () => {
    if (!user || isGrantingAll || pendingUsers.length === 0) return;

    setIsGrantingAll(true);
    try {
      const batch = writeBatch(db);
      pendingUsers.forEach((targetUser) => {
        batch.update(doc(db, 'users', targetUser.id), {
          status: 'approved',
          reviewedBy: user.email,
          reviewedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      setIsGrantAllConfirmOpen(false);
    } finally {
      setIsGrantingAll(false);
    }
  };

  const handleLogout = () => {
    if (user?.uid) {
      localStorage.removeItem(`${SESSION_KEY_PREFIX}${user.uid}`);
    }
    setFirstName('');
    setMiddleName('');
    setLastName('');
    setPhoneNumber('');
    setEmail('');
    setPassword('');
    setAuthMode('login');
    setVerificationMessage('');
    setResetSuccessMessage('');
    setAuthError('');
    setFieldErrors({});
    signOut(auth);
  };

  // Format a stockLog entry cleanly for UI & Excel export
  const formatActivityAction = (log) => {
    const matchedItem = items.find((i) => i.id === log.itemId);
    const rawCategory = log.category || matchedItem?.category || 'Book';
    const catLabel = rawCategory === 'Books' ? 'Book' : rawCategory;

    let actionText = log.reason || 'Updated';
    if (log.reason === 'Initial Stock Added') {
      actionText = `${catLabel} added`;
    } else if (log.reason === 'Admin Edit') {
      actionText = `${catLabel} quantity edited`;
    } else if (log.reason === 'Item Deleted') {
      actionText = `${catLabel} deleted`;
    }

    const changeSuffix =
      typeof log.change === 'number' && log.change !== 0
        ? ` (${log.change > 0 ? `+${log.change}` : log.change})`
        : '';

    return {
      actionText,
      fullWhatUpdated: `${
        log.itemName ? `${log.itemName} — ` : ''
      }${actionText}${changeSuffix}`,
    };
  };

  // Open Download Activity Modal
  const openDownloadModal = () => {
    const today = new Date();
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(today.getDate() - 30);
    setDateFrom(getLocalDateInputString(thirtyDaysAgo));
    setDateTo(getLocalDateInputString(today));
    setDownloadError('');
    setIsDownloadModalOpen(true);
  };

  // Download Filtered Recent Activity as an Excel (.xls) File with Name + Email Columns
  const handleDownloadActivityExcel = async (e) => {
    e.preventDefault();
    setDownloadError('');

    if (!dateFrom || !dateTo) {
      setDownloadError('Please select both Date From and Date To.');
      return;
    }

    if (dateFrom > dateTo) {
      setDownloadError('"Date From" cannot be after "Date To".');
      return;
    }

    setIsDownloadingLogs(true);
    try {
      const [fromY, fromM, fromD] = dateFrom.split('-').map(Number);
      const [toY, toM, toD] = dateTo.split('-').map(Number);

      const startDate = new Date(fromY, fromM - 1, fromD, 0, 0, 0, 0);
      const endDate = new Date(toY, toM - 1, toD, 23, 59, 59, 999);

      const rangeQuery = query(
        collection(db, 'stockLogs'),
        where('timestamp', '>=', Timestamp.fromDate(startDate)),
        where('timestamp', '<=', Timestamp.fromDate(endDate)),
        orderBy('timestamp', 'desc')
      );

      const snapshot = await getDocs(rangeQuery);
      const matchingLogs = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }));

      if (matchingLogs.length === 0) {
        setDownloadError(
          `No activity records found between ${dateFrom} and ${dateTo}.`
        );
        setIsDownloadingLogs(false);
        return;
      }

      const xmlRows = matchingLogs
        .map((log) => {
          const { fullWhatUpdated } = formatActivityAction(log);
          const rawEmail = (log.updatedBy || '').trim();
          const emailKey = rawEmail.toLowerCase();
          const resolvedName =
            userNameByEmail.get(emailKey) ||
            (ADMIN_EMAILS.includes(emailKey)
              ? 'Admin'
              : rawEmail
              ? rawEmail.split('@')[0]
              : 'Admin');

          const whenUpdated = log.timestamp?.toDate
            ? log.timestamp.toDate().toLocaleString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              })
            : '';

          return `
            <Row>
              <Cell><Data ss:Type="String">${escapeXml(
                resolvedName
              )}</Data></Cell>
              <Cell><Data ss:Type="String">${escapeXml(
                rawEmail || '—'
              )}</Data></Cell>
              <Cell><Data ss:Type="String">${escapeXml(
                fullWhatUpdated
              )}</Data></Cell>
              <Cell><Data ss:Type="String">${escapeXml(
                whenUpdated
              )}</Data></Cell>
            </Row>`;
        })
        .join('');

      const excelXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#1E3A5F" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Recent Activity">
  <Table>
   <Column ss:Width="180"/>
   <Column ss:Width="220"/>
   <Column ss:Width="380"/>
   <Column ss:Width="160"/>
   <Row>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Updated By</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Email</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Details</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Updated On</Data></Cell>
   </Row>${xmlRows}
  </Table>
 </Worksheet>
</Workbook>`;

      const blob = new Blob([excelXml], {
        type: 'application/vnd.ms-excel;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Hare_Krishna_Mandir_Activity_${dateFrom}_to_${dateTo}.xls`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setIsDownloadModalOpen(false);
    } catch (err) {
      setDownloadError(err.message || 'Failed to download activity logs.');
    } finally {
      setIsDownloadingLogs(false);
    }
  };

  // Sub-category / Language options for the Export Stock modal
  const exportSubCategoryOptions = useMemo(() => {
    if (exportCategory === 'All') return [];
    if (exportCategory === 'Books') {
      const fromItems = visibleItems
        .filter(
          (i) => i.category === 'Books' && i.language && i.language !== 'N/A'
        )
        .map((i) => i.language);
      return Array.from(
        new Set([...LANGUAGES.filter((l) => l !== 'N/A'), ...fromItems])
      );
    }
    const configured = (subCategoriesByCategory[exportCategory] || []).map(
      (sc) => sc.name
    );
    const fromItems = visibleItems
      .filter((i) => i.category === exportCategory && i.subCategory)
      .map((i) => i.subCategory);
    return Array.from(new Set([...configured, ...fromItems]));
  }, [exportCategory, subCategoriesByCategory, visibleItems]);

  // Open Export Stock Modal
  const openExportStockModal = () => {
    setExportCategory('All');
    setExportSubCategory('All');
    setExportFormat('excel');
    setExportError('');
    setIsExportStockModalOpen(true);
  };

  // Export Stock in Excel (.xls) or PDF (Print-to-PDF) sorted category-wise & descending by date added
  const handleExportStock = (e) => {
    e.preventDefault();
    setExportError('');

    const getEffectiveSubCat = (item) =>
      item.category === 'Books'
        ? item.language && item.language !== 'N/A'
          ? item.language
          : ''
        : item.subCategory || '';

    const filtered = visibleItems.filter((item) => {
      if (exportCategory !== 'All' && item.category !== exportCategory) {
        return false;
      }
      if (exportCategory !== 'All' && exportSubCategory !== 'All') {
        const effSub = getEffectiveSubCat(item);
        if (effSub.toLowerCase() !== exportSubCategory.toLowerCase()) {
          return false;
        }
      }
      return true;
    });

    if (filtered.length === 0) {
      setExportError('No stock items match the selected filter.');
      return;
    }

    const getCreatedMillis = (item) => {
      if (item.createdAt?.toMillis) return item.createdAt.toMillis();
      if (item.updatedAt?.toMillis) return item.updatedAt.toMillis();
      return 0;
    };

    const sorted = [...filtered].sort((a, b) => {
      const idxA = categories.indexOf(a.category);
      const idxB = categories.indexOf(b.category);
      const orderA = idxA === -1 ? 999 : idxA;
      const orderB = idxB === -1 ? 999 : idxB;
      if (orderA !== orderB) return orderA - orderB;

      const catCmp = (a.category || '').localeCompare(b.category || '');
      if (catCmp !== 0) return catCmp;

      const dateDiff = getCreatedMillis(b) - getCreatedMillis(a);
      if (dateDiff !== 0) return dateDiff;

      return (a.name || '').localeCompare(b.name || '');
    });

    const formatAddedDate = (item) => {
      const ts = item.createdAt || item.updatedAt;
      if (!ts?.toDate) return '—';
      return ts.toDate().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    };

    const todaySlug = getLocalDateInputString();
    const catSlug =
      exportCategory === 'All'
        ? 'All_Categories'
        : exportCategory.replace(/[^a-zA-Z0-9]+/g, '_');

    if (exportFormat === 'excel') {
      const xmlRows = sorted
        .map((item) => {
          const subCatVal = getEffectiveSubCat(item) || '—';
          const authorVal =
            item.category === 'Books' && item.author ? item.author : '—';

          return `
            <Row>
              <Cell><Data ss:Type="String">${escapeXml(
                item.category || ''
              )}</Data></Cell>
              <Cell><Data ss:Type="String">${escapeXml(subCatVal)}</Data></Cell>
              <Cell><Data ss:Type="String">${escapeXml(
                item.name || ''
              )}</Data></Cell>
              <Cell><Data ss:Type="String">${escapeXml(authorVal)}</Data></Cell>
              <Cell><Data ss:Type="Number">${
                Number(item.price) || 0
              }</Data></Cell>
              <Cell><Data ss:Type="Number">${
                Number(item.stock) || 0
              }</Data></Cell>
              <Cell><Data ss:Type="Number">${
                Number(item.lowStockThreshold) || 0
              }</Data></Cell>
              <Cell><Data ss:Type="String">${escapeXml(
                formatAddedDate(item)
              )}</Data></Cell>
            </Row>`;
        })
        .join('');

      const excelXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#1E3A5F" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Inventory Stock">
  <Table>
   <Column ss:Width="150"/>
   <Column ss:Width="140"/>
   <Column ss:Width="240"/>
   <Column ss:Width="160"/>
   <Column ss:Width="85"/>
   <Column ss:Width="75"/>
   <Column ss:Width="85"/>
   <Column ss:Width="110"/>
   <Row>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Category</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Sub-Category</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Item Name</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Author</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Price (INR)</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Stock</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Low Alert</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Date Added</Data></Cell>
   </Row>${xmlRows}
  </Table>
 </Worksheet>
</Workbook>`;

      const blob = new Blob([excelXml], {
        type: 'application/vnd.ms-excel;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Hare_Krishna_Mandir_Stock_${catSlug}_${todaySlug}.xls`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setIsExportStockModalOpen(false);
    } else {
      const printWindow = window.open('', '_blank', 'width=960,height=720');
      if (!printWindow) {
        setExportError('Pop-up blocked. Please allow pop-ups to generate PDF.');
        return;
      }

      const subtitle =
        exportCategory === 'All'
          ? 'All Categories'
          : exportSubCategory === 'All'
          ? `Category: ${exportCategory}`
          : `Category: ${exportCategory} • Sub-Category: ${exportSubCategory}`;

      const htmlRows = sorted
        .map((item) => {
          const subCatVal = getEffectiveSubCat(item) || '—';
          const authorVal =
            item.category === 'Books' && item.author ? item.author : '—';

          return `
            <tr>
              <td>${escapeHtml(item.category || '')}</td>
              <td>${escapeHtml(subCatVal)}</td>
              <td><strong>${escapeHtml(item.name || '')}</strong></td>
              <td>${escapeHtml(authorVal)}</td>
              <td class="num">₹${Number(item.price) || 0}</td>
              <td class="num"><strong>${Number(item.stock) || 0}</strong></td>
              <td class="num">${Number(item.lowStockThreshold) || 0}</td>
              <td>${escapeHtml(formatAddedDate(item))}</td>
            </tr>`;
        })
        .join('');

      printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>Hare Krishna Mandir — Stock Report (${todaySlug})</title>
  <style>
    body { font-family: Arial, sans-serif; color: #1c1917; padding: 24px; }
    .header { border-bottom: 3px solid #E65100; padding-bottom: 12px; margin-bottom: 18px; }
    .header h1 { margin: 0; color: #1E3A5F; font-size: 20px; }
    .header p { margin: 4px 0 0; color: #57534e; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th { background: #1E3A5F; color: #ffffff; text-align: left; padding: 8px 10px; }
    td { border-bottom: 1px solid #e7e5e4; padding: 7px 10px; }
    tr:nth-child(even) td { background: #fafaf9; }
    .num { text-align: right; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="header">
    <h1>Hare Krishna Mandir — Inventory Stock Report</h1>
    <p>${escapeHtml(subtitle)} • Total Items: ${
        sorted.length
      } • Generated on ${escapeHtml(new Date().toLocaleString('en-IN'))}</p>
  </div>
  <table>
    <thead>
      <tr>
        <th>Category</th>
        <th>Sub-Category</th>
        <th>Item Name</th>
        <th>Author</th>
        <th class="num">Price (₹)</th>
        <th class="num">Stock</th>
        <th class="num">Low Alert</th>
        <th>Date Added</th>
      </tr>
    </thead>
    <tbody>${htmlRows}</tbody>
  </table>
  <script>
    window.onload = function () {
      window.focus();
      window.print();
    };
  </script>
</body>
</html>`);
      printWindow.document.close();
      setIsExportStockModalOpen(false);
    }
  };

  // Open Main Category Popup (for New or Edit)
  const openCategoryModal = (categoryToEdit = null) => {
    setCategoryError('');
    if (categoryToEdit) {
      setEditingCategoryName(categoryToEdit);
      setNewCategoryName(categoryToEdit);
      const existingSubs = subCategoriesByCategory[categoryToEdit] || [];
      setSubCategories(
        existingSubs.map((sc) => ({
          name: sc.name || '',
          details: sc.details || '',
          originalName: sc.name || '',
        }))
      );
    } else {
      setEditingCategoryName(null);
      setNewCategoryName('');
      setSubCategories([]);
    }
    setIsCategoryModalOpen(true);
  };

  // Open Nested Sub-Category Popup
  const openSubCatModal = () => {
    setDraftSubCats(
      subCategories.length > 0
        ? subCategories.map((sc) => ({
            name: sc.name || '',
            details: sc.details || '',
            originalName: sc.originalName ?? sc.name ?? '',
          }))
        : [{ name: '', details: '', originalName: '' }]
    );
    setIsSubCatModalOpen(true);
  };

  const handleAddSubCatRow = () => {
    setDraftSubCats((prev) => [
      ...prev,
      { name: '', details: '', originalName: '' },
    ]);
  };

  const handleRemoveSubCatRow = (index) => {
    setDraftSubCats((prev) =>
      prev.length === 1
        ? [{ name: '', details: '', originalName: '' }]
        : prev.filter((_, idx) => idx !== index)
    );
  };

  const handleDraftSubCatChange = (index, field, value) => {
    setDraftSubCats((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  };

  const handleSaveSubCategories = (e) => {
    e.preventDefault();
    const cleaned = draftSubCats
      .map((sc) => ({
        name: sc.name.trim(),
        details: sc.details.trim(),
        originalName: sc.originalName || '',
      }))
      .filter((sc) => sc.name !== '');

    setSubCategories(cleaned);
    setIsSubCatModalOpen(false);
  };

  // Save New or Edited Category + Sub-Categories to Firestore & cascade updates to items
  const handleSaveCategory = async (e) => {
    e.preventDefault();
    setCategoryError('');
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;

    const alreadyExists = categories.some(
      (c) =>
        c.toLowerCase() === trimmed.toLowerCase() &&
        c.toLowerCase() !== (editingCategoryName || '').toLowerCase()
    );
    if (alreadyExists) {
      setCategoryError(`"${trimmed}" already exists in categories.`);
      return;
    }

    const firestoreSubCats = subCategories.map((sc) => ({
      name: sc.name,
      details: sc.details || '',
    }));

    if (editingCategoryName) {
      const existingDoc = customCategoryDocs.find(
        (d) =>
          !d.isDeleted &&
          d.name?.toLowerCase() === editingCategoryName.toLowerCase()
      );

      if (existingDoc) {
        await updateDoc(doc(db, 'categories', existingDoc.id), {
          name: trimmed,
          subCategories: firestoreSubCats,
          updatedBy: user.email,
          updatedAt: serverTimestamp(),
        });
      } else {
        const isDefault = DEFAULT_CATEGORIES.some(
          (dc) => dc.toLowerCase() === editingCategoryName.toLowerCase()
        );
        if (
          isDefault &&
          trimmed.toLowerCase() !== editingCategoryName.toLowerCase()
        ) {
          await addDoc(collection(db, 'categories'), {
            name: editingCategoryName,
            subCategories: [],
            isDeleted: true,
            renamedTo: trimmed,
            deletedBy: user.email,
            createdAt: serverTimestamp(),
            deletedAt: serverTimestamp(),
          });
        }

        await addDoc(collection(db, 'categories'), {
          name: trimmed,
          subCategories: firestoreSubCats,
          isDeleted: false,
          createdBy: user.email,
          createdAt: serverTimestamp(),
        });
      }

      const subRenameMap = new Map();
      const activeSubNamesLower = new Set(
        subCategories.map((sc) => sc.name.toLowerCase())
      );

      subCategories.forEach((sc) => {
        if (
          sc.originalName &&
          sc.originalName.toLowerCase() !== sc.name.toLowerCase()
        ) {
          subRenameMap.set(sc.originalName.toLowerCase(), sc.name);
        }
      });

      const prevSubList = subCategoriesByCategory[editingCategoryName] || [];
      const deletedSubNamesLower = new Set();
      prevSubList.forEach((oldSc) => {
        const oldKey = (oldSc.name || '').toLowerCase();
        if (
          oldKey &&
          !subRenameMap.has(oldKey) &&
          !activeSubNamesLower.has(oldKey)
        ) {
          deletedSubNamesLower.add(oldKey);
        }
      });

      const affectedItems = items.filter(
        (i) =>
          (i.category || '').toLowerCase() === editingCategoryName.toLowerCase()
      );

      if (affectedItems.length > 0) {
        const batch = writeBatch(db);
        let hasBatchUpdates = false;

        affectedItems.forEach((item) => {
          const itemUpdates = {};
          if (item.category !== trimmed) {
            itemUpdates.category = trimmed;
          }

          const currentSub = (item.subCategory || '').trim();
          const currentSubLower = currentSub.toLowerCase();
          if (currentSubLower) {
            if (subRenameMap.has(currentSubLower)) {
              itemUpdates.subCategory = subRenameMap.get(currentSubLower);
            } else if (deletedSubNamesLower.has(currentSubLower)) {
              itemUpdates.subCategory = '';
            }
          }

          if (Object.keys(itemUpdates).length > 0) {
            batch.update(doc(db, 'items', item.id), itemUpdates);
            hasBatchUpdates = true;
          }
        });

        if (hasBatchUpdates) {
          await batch.commit();
        }
      }

      if (selectedCategory === editingCategoryName) {
        setSelectedCategory(trimmed);
      }

      const prevSubs = prevSubList
        .map((s) => `${s.name}${s.details ? ` (${s.details})` : ''}`)
        .join(', ');
      const nextSubs = firestoreSubCats
        .map((s) => `${s.name}${s.details ? ` (${s.details})` : ''}`)
        .join(', ');

      const catChanges = [];
      if (trimmed !== editingCategoryName) {
        catChanges.push(`Name ("${editingCategoryName}" → "${trimmed}")`);
      }
      if (prevSubs !== nextSubs) {
        catChanges.push(
          `Sub-Categories ("${prevSubs || 'None'}" → "${nextSubs || 'None'}")`
        );
      }

      if (catChanges.length > 0) {
        await addDoc(collection(db, 'stockLogs'), {
          itemId: '',
          itemName: trimmed,
          category: trimmed,
          change: 0,
          reason: `Category edited: ${catChanges.join(', ')}`,
          updatedBy: user.email,
          timestamp: serverTimestamp(),
        });
      }
    } else {
      await addDoc(collection(db, 'categories'), {
        name: trimmed,
        subCategories: firestoreSubCats,
        isDeleted: false,
        createdBy: user.email,
        createdAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'stockLogs'), {
        itemId: '',
        itemName:
          firestoreSubCats.length > 0
            ? `${trimmed} (${firestoreSubCats.map((s) => s.name).join(', ')})`
            : trimmed,
        category: trimmed,
        change: 0,
        reason: 'Category added',
        updatedBy: user.email,
        timestamp: serverTimestamp(),
      });
    }

    setEditingCategoryName(null);
    setNewCategoryName('');
    setSubCategories([]);
    setIsCategoryModalOpen(false);
  };

  // Soft-Delete Category + Sub-Categories
  const confirmDeleteCategory = async () => {
    if (!categoryToDelete) return;
    const categoryName = categoryToDelete;
    setCategoryToDelete(null);

    const existingDoc = customCategoryDocs.find(
      (d) =>
        !d.isDeleted && d.name?.toLowerCase() === categoryName.toLowerCase()
    );

    if (existingDoc) {
      await updateDoc(doc(db, 'categories', existingDoc.id), {
        isDeleted: true,
        deletedBy: user.email,
        deletedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'categories'), {
        name: categoryName,
        subCategories: [],
        isDeleted: true,
        deletedBy: user.email,
        createdAt: serverTimestamp(),
        deletedAt: serverTimestamp(),
      });
    }

    const affectedItems = items.filter(
      (i) => (i.category || '').toLowerCase() === categoryName.toLowerCase()
    );
    if (affectedItems.length > 0) {
      const batch = writeBatch(db);
      affectedItems.forEach((item) => {
        batch.update(doc(db, 'items', item.id), {
          isHiddenByCategory: true,
          hiddenAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }

    if (selectedCategory === categoryName) {
      setSelectedCategory('All');
      setSelectedSubCategories([]);
    }

    await addDoc(collection(db, 'stockLogs'), {
      itemId: '',
      itemName: categoryName,
      category: categoryName,
      change: 0,
      reason: 'Category deleted',
      updatedBy: user.email,
      timestamp: serverTimestamp(),
    });
  };

  // Dynamic Category & Low-Stock Summary Stats
  const stats = useMemo(() => {
    const categoryStats = categories.map((cat) => {
      const catItems = visibleItems.filter((i) => i.category === cat);
      const totalStock = catItems.reduce(
        (sum, i) => sum + (Number(i.stock) || 0),
        0
      );
      return {
        name: cat,
        totalStock,
        itemCount: catItems.length,
      };
    });

    const lowStockCount = visibleItems.filter(
      (i) => Number(i.stock) <= Number(i.lowStockThreshold ?? 5)
    ).length;

    return { categoryStats, lowStockCount };
  }, [visibleItems, categories]);

  // Open Modal for New or Edit Item
  const openModal = (item = null) => {
    setItemModalError('');
    const defaultCat = categories.includes('Books')
      ? 'Books'
      : categories[0] || 'Books';

    if (item) {
      setEditingItem(item);
      setFormData({
        name: item.name || '',
        author: item.author || '',
        category: item.category || defaultCat,
        subCategory: item.subCategory || '',
        language: item.language || 'Hindi',
        price: item.price ?? 0,
        stock: item.stock ?? 0,
        lowStockThreshold: item.lowStockThreshold ?? 0,
      });
    } else {
      setEditingItem(null);
      setFormData({
        name: '',
        author: defaultCat === 'Books' ? 'Srila Prabhupada' : '',
        category: defaultCat,
        subCategory: '',
        language: 'Hindi',
        price: 0,
        stock: 0,
        lowStockThreshold: 0,
      });
    }
    setIsModalOpen(true);
  };

  // Save New or Edited Item (transactional edit prevents concurrent stock race conditions)
  const handleSaveItem = async (e) => {
    e.preventDefault();
    if (isSavingItem) return;
    setItemModalError('');

    const hasSubCategories = availableSubCategories.length > 0;
    const missingFields = [];

    if (!formData.category) missingFields.push('Category');
    if (formData.category === 'Books') {
      if (!formData.language) missingFields.push('Language');
    } else if (hasSubCategories && !formData.subCategory) {
      missingFields.push('Sub-Category');
    }
    if (!formData.name.trim()) missingFields.push('Item Name');
    if (formData.category === 'Books' && !formData.author.trim()) {
      missingFields.push('Author');
    }
    if (formData.stock === '' || Number(formData.stock) < 0) {
      missingFields.push('Stock Qty');
    }
    if (formData.price === '' || Number(formData.price) < 0) {
      missingFields.push('Price');
    }
    if (
      formData.lowStockThreshold === '' ||
      Number(formData.lowStockThreshold) < 0
    ) {
      missingFields.push('Low Alert');
    }

    if (missingFields.length > 0) {
      setItemModalError(
        `Please fill in all mandatory fields: ${missingFields.join(', ')}.`
      );
      return;
    }

    const cleanStock = Math.max(0, Number(formData.stock) || 0);
    const cleanPrice = Math.max(0, Number(formData.price) || 0);
    const cleanThreshold = Math.max(0, Number(formData.lowStockThreshold) || 0);
    const singularCategory =
      formData.category === 'Books' ? 'Book' : formData.category;

    const payload = {
      name: formData.name.trim(),
      author: formData.category === 'Books' ? formData.author.trim() : '',
      category: formData.category,
      subCategory:
        formData.category === 'Books' ? '' : formData.subCategory || '',
      language: formData.category === 'Books' ? formData.language : 'N/A',
      price: cleanPrice,
      stock: cleanStock,
      lowStockThreshold: cleanThreshold,
      isHiddenByCategory: false,
      isDeleted: false,
      updatedAt: serverTimestamp(),
    };

    setIsSavingItem(true);
    try {
      if (editingItem) {
        const itemRef = doc(db, 'items', editingItem.id);
        const logRef = doc(collection(db, 'stockLogs'));

        await runTransaction(db, async (transaction) => {
          const freshSnap = await transaction.get(itemRef);
          if (!freshSnap.exists() || freshSnap.data().isDeleted) {
            throw new Error('This item was deleted while you were editing it.');
          }

          const latestData = freshSnap.data();
          const latestStock = Number(latestData.stock) || 0;
          const diff = cleanStock - latestStock;

          const changes = [];
          if ((latestData.name || '').trim() !== payload.name) {
            changes.push(
              `Name ("${latestData.name || 'Empty'}" → "${payload.name}")`
            );
          }
          if ((latestData.author || '').trim() !== payload.author) {
            changes.push(
              `Author ("${latestData.author || 'Empty'}" → "${
                payload.author || 'Empty'
              }")`
            );
          }
          if ((latestData.category || '') !== payload.category) {
            changes.push(
              `Category ("${latestData.category || 'None'}" → "${
                payload.category
              }")`
            );
          }
          if ((latestData.subCategory || '') !== payload.subCategory) {
            changes.push(
              `Sub-Category ("${latestData.subCategory || 'None'}" → "${
                payload.subCategory || 'None'
              }")`
            );
          }
          if ((latestData.language || 'N/A') !== payload.language) {
            changes.push(
              `Language ("${latestData.language || 'N/A'}" → "${
                payload.language
              }")`
            );
          }
          if ((Number(latestData.price) || 0) !== payload.price) {
            changes.push(
              `Price (₹${Number(latestData.price) || 0} → ₹${payload.price})`
            );
          }
          if (diff !== 0) {
            changes.push(`Stock (${latestStock} → ${payload.stock})`);
          }
          if (
            (Number(latestData.lowStockThreshold) || 0) !==
            payload.lowStockThreshold
          ) {
            changes.push(
              `Low Alert (${Number(latestData.lowStockThreshold) || 0} → ${
                payload.lowStockThreshold
              })`
            );
          }

          transaction.update(itemRef, payload);

          if (changes.length > 0) {
            transaction.set(logRef, {
              itemId: editingItem.id,
              itemName: payload.name,
              category: payload.category,
              change: diff,
              reason: `${singularCategory} edited: ${changes.join(', ')}`,
              updatedBy: user.email,
              timestamp: serverTimestamp(),
            });
          }
        });
      } else {
        const docRef = await addDoc(collection(db, 'items'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        await addDoc(collection(db, 'stockLogs'), {
          itemId: docRef.id,
          itemName: payload.name,
          category: payload.category,
          change: cleanStock,
          reason: `${singularCategory} added`,
          updatedBy: user.email,
          timestamp: serverTimestamp(),
        });
      }

      setIsModalOpen(false);
    } catch (err) {
      setItemModalError(
        err.message || 'Failed to save item. Please try again.'
      );
    } finally {
      setIsSavingItem(false);
    }
  };

  // Open Update Sales Modal
  const openSalesModal = (item) => {
    setSalesItem(item);
    setSalesCount('');
    setSalesError('');
  };

  // Record Sales & Deduct From Stock Atomically via Firestore Transaction
  const handleSaveSales = async (e) => {
    e.preventDefault();
    if (!liveSalesItem || isSavingSales) return;

    const soldQty = Math.floor(Number(salesCount));
    if (!soldQty || soldQty <= 0) {
      setSalesError('Please enter a valid number of sales (at least 1).');
      return;
    }

    setSalesError('');
    setIsSavingSales(true);
    try {
      const itemRef = doc(db, 'items', liveSalesItem.id);
      const logRef = doc(collection(db, 'stockLogs'));
      const singularCategory =
        liveSalesItem.category === 'Books'
          ? 'Book'
          : liveSalesItem.category || 'Item';

      await runTransaction(db, async (transaction) => {
        const freshSnap = await transaction.get(itemRef);
        if (!freshSnap.exists() || freshSnap.data().isDeleted) {
          throw new Error('This item no longer exists in inventory.');
        }

        const latestData = freshSnap.data();
        const latestStock = Number(latestData.stock) || 0;

        if (soldQty > latestStock) {
          throw new Error(
            `Cannot deduct ${soldQty} — another user just updated stock, and only ${latestStock} remain.`
          );
        }

        const updatedStock = latestStock - soldQty;

        transaction.update(itemRef, {
          stock: updatedStock,
          updatedAt: serverTimestamp(),
        });

        transaction.set(logRef, {
          itemId: liveSalesItem.id,
          itemName: latestData.name || liveSalesItem.name,
          category: latestData.category || liveSalesItem.category || 'Other',
          change: -soldQty,
          reason: `${singularCategory} sales updated`,
          updatedBy: user.email,
          timestamp: serverTimestamp(),
        });
      });

      setSalesItem(null);
      setSalesCount('');
      setSalesError('');
    } catch (err) {
      setSalesError(err.message || 'Failed to update sales. Please try again.');
    } finally {
      setIsSavingSales(false);
    }
  };

  // Soft-Delete Stock Item
  const confirmDeleteItem = async () => {
    if (!itemToDelete) return;
    const item = itemToDelete;
    setItemToDelete(null);

    const singularCategory =
      item.category === 'Books' ? 'Book' : item.category || 'Item';

    await updateDoc(doc(db, 'items', item.id), {
      isDeleted: true,
      deletedBy: user.email,
      deletedAt: serverTimestamp(),
    });

    await addDoc(collection(db, 'stockLogs'), {
      itemId: item.id,
      itemName: item.name,
      category: item.category || 'Other',
      change: -(Number(item.stock) || 0),
      reason: `${singularCategory} deleted`,
      updatedBy: user.email,
      timestamp: serverTimestamp(),
    });
  };

  if (authLoading || (user && profileLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream text-peacock font-medium">
        Hare Krishna... Loading Mandir Seva Portal
      </div>
    );
  }

  // SCREEN 0: IN-APP PASSWORD RESET HANDLER (FROM EMAIL LINK)
  if (oobCode) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sandalwood px-4 py-8">
        <div className="w-full max-w-md bg-cream border-2 border-gold/60 rounded-2xl shadow-xl overflow-hidden text-left">
          <div className="bg-peacock text-white px-6 py-6 text-center border-b-4 border-saffron">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-saffron/20 border border-gold text-gold mb-2">
              <KeyRound className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-white">Set New Password</h1>
            <p className="text-xs text-stone-300 mt-1">
              {oobEmail ? `Account: ${oobEmail}` : 'Hare Krishna Mandir'}
            </p>
          </div>

          <form
            onSubmit={handleConfirmOobReset}
            autoComplete="off"
            noValidate
            className="p-6 space-y-4"
          >
            {oobError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                {oobError}
              </div>
            )}

            {oobSuccess ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 text-sm leading-relaxed">
                  {oobSuccess}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOobCode('');
                    setOobSuccess('');
                    setAuthMode('login');
                  }}
                  className="w-full py-2.5 rounded-lg bg-saffron hover:bg-saffronDark text-white font-semibold shadow transition cursor-pointer"
                >
                  Continue to Sign In
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-sm font-semibold text-peacock mb-1">
                    New Password *
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={oobNewPassword}
                    onChange={(e) => setOobNewPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-saffron"
                    placeholder="Create strong password"
                  />

                  <div className="mt-2 grid grid-cols-2 gap-1 text-[11px]">
                    <span
                      className={
                        oobPasswordChecks.minLength
                          ? 'text-emerald-700 font-semibold'
                          : 'text-stone-500'
                      }
                    >
                      {oobPasswordChecks.minLength ? '✓' : '•'} Min. 6
                      characters
                    </span>
                    <span
                      className={
                        oobPasswordChecks.uppercase
                          ? 'text-emerald-700 font-semibold'
                          : 'text-stone-500'
                      }
                    >
                      {oobPasswordChecks.uppercase ? '✓' : '•'} 1 uppercase
                      letter
                    </span>
                    <span
                      className={
                        oobPasswordChecks.lowercase
                          ? 'text-emerald-700 font-semibold'
                          : 'text-stone-500'
                      }
                    >
                      {oobPasswordChecks.lowercase ? '✓' : '•'} 1 lowercase
                      letter
                    </span>
                    <span
                      className={
                        oobPasswordChecks.number
                          ? 'text-emerald-700 font-semibold'
                          : 'text-stone-500'
                      }
                    >
                      {oobPasswordChecks.number ? '✓' : '•'} 1 number
                    </span>
                    <span
                      className={
                        oobPasswordChecks.special
                          ? 'text-emerald-700 font-semibold'
                          : 'text-stone-500'
                      }
                    >
                      {oobPasswordChecks.special ? '✓' : '•'} 1 special
                      character
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-peacock mb-1">
                    Confirm New Password *
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={oobConfirmPassword}
                    onChange={(e) => setOobConfirmPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-saffron"
                    placeholder="Re-enter new password"
                  />
                </div>

                <button
                  type="submit"
                  disabled={oobLoading}
                  className="w-full py-3 rounded-lg bg-saffron hover:bg-saffronDark disabled:opacity-60 text-white font-semibold shadow transition cursor-pointer"
                >
                  {oobLoading ? 'Updating...' : 'Save New Password'}
                </button>

                <div className="pt-2 border-t border-stone-200 flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      window.history.replaceState(
                        {},
                        document.title,
                        window.location.pathname
                      );
                      setOobCode('');
                      setOobError('');
                      setAuthMode('login');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-peacock hover:text-saffron transition cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Sign In
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      </div>
    );
  }

  // SCREEN 1: SIGN IN / SIGN UP / FORGOT PASSWORD
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sandalwood px-4 py-8">
        <div className="w-full max-w-md bg-cream border-2 border-gold/50 rounded-2xl shadow-xl overflow-hidden text-left">
          <div className="bg-peacock text-white px-6 py-7 text-center border-b-4 border-saffron">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-saffron/20 border border-gold text-gold mb-3">
              {authMode === 'forgot' ? (
                <KeyRound className="w-6 h-6" />
              ) : (
                <Sparkles className="w-6 h-6" />
              )}
            </div>
            <p className="text-xs uppercase tracking-widest text-gold font-semibold">
              Hare Krishna • Book & Item Seva
            </p>
            <h1 className="text-2xl font-bold mt-1 text-white">
              {authMode === 'forgot' ? 'Reset Password' : 'Hare Krishna Mandir'}
            </h1>
            <p className="text-sm text-stone-300 mt-1">
              {authMode === 'forgot'
                ? 'Enter your email to receive a password reset link'
                : 'Inventory Portal'}
            </p>
          </div>

          {/* Sign In / Sign Up Switcher (hidden on Forgot Password view) */}
          {authMode !== 'forgot' && (
            <div className="grid grid-cols-2 border-b border-stone-200 bg-sandalwood/50">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setFirstName('');
                  setMiddleName('');
                  setLastName('');
                  setPhoneNumber('');
                  setEmail('');
                  setPassword('');
                  setAuthError('');
                  setFieldErrors({});
                  setResetSuccessMessage('');
                }}
                className={`py-3 text-sm font-bold transition cursor-pointer ${
                  authMode === 'login'
                    ? 'bg-cream text-peacock border-b-2 border-saffron'
                    : 'text-stone-500 hover:text-peacock'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setFirstName('');
                  setMiddleName('');
                  setLastName('');
                  setPhoneNumber('');
                  setEmail('');
                  setPassword('');
                  setAuthError('');
                  setFieldErrors({});
                  setResetSuccessMessage('');
                }}
                className={`py-3 text-sm font-bold transition cursor-pointer ${
                  authMode === 'signup'
                    ? 'bg-cream text-peacock border-b-2 border-saffron'
                    : 'text-stone-500 hover:text-peacock'
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          <form
            key={authMode}
            onSubmit={handleAuthSubmit}
            autoComplete="off"
            noValidate
            className="p-6 space-y-4"
          >
            {authError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                {authError}
              </div>
            )}

            {resetSuccessMessage && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 text-sm leading-relaxed">
                {resetSuccessMessage}
              </div>
            )}

            {authMode === 'signup' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-semibold text-peacock mb-1">
                      First Name *
                    </label>
                    <input
                      type="text"
                      name="hkm_first_name"
                      autoComplete="off"
                      value={firstName}
                      onChange={(e) => {
                        setFirstName(e.target.value);
                        if (fieldErrors.firstName) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            firstName: false,
                          }));
                        }
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-lg border bg-white focus:outline-none focus:border-saffron ${
                        fieldErrors.firstName
                          ? 'border-red-400'
                          : 'border-stone-300'
                      }`}
                      placeholder="First name"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-peacock mb-1">
                      Middle Name
                    </label>
                    <input
                      type="text"
                      name="hkm_middle_name"
                      autoComplete="off"
                      value={middleName}
                      onChange={(e) => setMiddleName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-saffron"
                      placeholder="Middle name (optional)"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-semibold text-peacock mb-1">
                      Last Name *
                    </label>
                    <input
                      type="text"
                      name="hkm_last_name"
                      autoComplete="off"
                      value={lastName}
                      onChange={(e) => {
                        setLastName(e.target.value);
                        if (fieldErrors.lastName) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            lastName: false,
                          }));
                        }
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-lg border bg-white focus:outline-none focus:border-saffron ${
                        fieldErrors.lastName
                          ? 'border-red-400'
                          : 'border-stone-300'
                      }`}
                      placeholder="Last name"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-peacock mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      name="hkm_phone_number"
                      autoComplete="off"
                      value={phoneNumber}
                      onChange={(e) => {
                        setPhoneNumber(e.target.value);
                        if (fieldErrors.phoneNumber) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            phoneNumber: false,
                          }));
                        }
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-lg border bg-white focus:outline-none focus:border-saffron ${
                        fieldErrors.phoneNumber
                          ? 'border-red-400'
                          : 'border-stone-300'
                      }`}
                      placeholder="e.g. +91 9876543210"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-sm font-semibold text-peacock mb-1">
                Email Address *
              </label>
              <input
                type="email"
                name={`hkm_email_${authMode}`}
                autoComplete="off"
                readOnly
                onFocus={(e) => e.target.removeAttribute('readonly')}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: false }));
                  }
                }}
                className={`w-full px-3.5 py-2.5 rounded-lg border bg-white focus:outline-none focus:border-saffron ${
                  fieldErrors.email ? 'border-red-400' : 'border-stone-300'
                }`}
                placeholder="you@example.com"
              />
            </div>

            {authMode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-semibold text-peacock">
                    Password *
                  </label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('forgot');
                        setPassword('');
                        setAuthError('');
                        setFieldErrors({});
                        setResetSuccessMessage('');
                      }}
                      className="text-xs font-semibold text-saffron hover:text-saffronDark transition cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>

                <input
                  type="password"
                  name={`hkm_pass_${authMode}`}
                  autoComplete="new-password"
                  readOnly
                  onFocus={(e) => e.target.removeAttribute('readonly')}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: false }));
                    }
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-lg border bg-white focus:outline-none focus:border-saffron ${
                    fieldErrors.password ? 'border-red-400' : 'border-stone-300'
                  }`}
                  placeholder={
                    authMode === 'signup'
                      ? 'Create strong password'
                      : 'Enter password'
                  }
                />

                {authMode === 'signup' && (
                  <div className="mt-2 grid grid-cols-2 gap-1 text-[11px]">
                    <span
                      className={
                        passwordChecks.minLength
                          ? 'text-emerald-700 font-semibold'
                          : 'text-stone-500'
                      }
                    >
                      {passwordChecks.minLength ? '✓' : '•'} Min. 6 characters
                    </span>
                    <span
                      className={
                        passwordChecks.uppercase
                          ? 'text-emerald-700 font-semibold'
                          : 'text-stone-500'
                      }
                    >
                      {passwordChecks.uppercase ? '✓' : '•'} 1 uppercase letter
                    </span>
                    <span
                      className={
                        passwordChecks.lowercase
                          ? 'text-emerald-700 font-semibold'
                          : 'text-stone-500'
                      }
                    >
                      {passwordChecks.lowercase ? '✓' : '•'} 1 lowercase letter
                    </span>
                    <span
                      className={
                        passwordChecks.number
                          ? 'text-emerald-700 font-semibold'
                          : 'text-stone-500'
                      }
                    >
                      {passwordChecks.number ? '✓' : '•'} 1 number
                    </span>
                    <span
                      className={
                        passwordChecks.special
                          ? 'text-emerald-700 font-semibold'
                          : 'text-stone-500'
                      }
                    >
                      {passwordChecks.special ? '✓' : '•'} 1 special character
                    </span>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-3 rounded-lg bg-saffron hover:bg-saffronDark disabled:opacity-60 text-white font-semibold shadow transition cursor-pointer"
            >
              {authSubmitting
                ? 'Please wait...'
                : authMode === 'forgot'
                ? 'Send Password Reset Link'
                : authMode === 'login'
                ? 'Sign In to Inventory'
                : 'Create Account'}
            </button>

            {authMode === 'forgot' && (
              <div className="pt-2 border-t border-stone-200 flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setPassword('');
                    setAuthError('');
                    setFieldErrors({});
                    setResetSuccessMessage('');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-peacock hover:text-saffron transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Sign In
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    );
  }

  // SCREEN 2: EMAIL VERIFICATION REQUIRED
  if (!isPrimaryAdmin && !emailVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sandalwood px-4 py-8">
        <div className="w-full max-w-md bg-cream border-2 border-gold/60 rounded-2xl shadow-xl overflow-hidden text-center">
          <div className="bg-peacock text-white px-6 py-6 border-b-4 border-saffron">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-saffron/20 border border-gold text-gold mb-2">
              <MailCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-white">
              Verify Your Email Address
            </h1>
            <p className="text-xs text-stone-300 mt-1">
              Hare Krishna Mandir • Account Verification
            </p>
          </div>

          <div className="p-6 space-y-4">
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-sm leading-relaxed">
              {verificationMessage || (
                <>
                  Your email address{' '}
                  <span className="font-bold">{user.email}</span> is not
                  verified yet. Please click the verification link sent to your
                  inbox to continue.
                </>
              )}
            </div>

            <button
              type="button"
              onClick={handleCheckVerification}
              disabled={checkingVerification}
              className="w-full py-2.5 px-4 rounded-lg bg-saffron hover:bg-saffronDark disabled:opacity-60 text-white text-sm font-semibold shadow inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 ${
                  checkingVerification ? 'animate-spin' : ''
                }`}
              />
              <span>
                {checkingVerification
                  ? 'Checking...'
                  : "I've Verified My Email"}
              </span>
            </button>

            <div className="flex items-center justify-between pt-2 border-t border-stone-200 text-xs">
              <button
                type="button"
                onClick={handleResendVerification}
                className="font-semibold text-peacock hover:text-saffron transition cursor-pointer"
              >
                Resend Verification Email
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 font-semibold text-stone-500 hover:text-red-600 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // SCREEN 3: NO PERMISSION / REQUEST ACCESS FROM ADMIN
  if (!isApprovedUser) {
    const status = userProfile?.status || 'unrequested';

    return (
      <div className="min-h-screen flex items-center justify-center bg-sandalwood px-4 py-8">
        <div className="w-full max-w-md bg-cream border-2 border-gold/60 rounded-2xl shadow-xl overflow-hidden text-center">
          <div className="bg-peacock text-white px-6 py-6 border-b-4 border-saffron">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-saffron/20 border border-gold text-gold mb-2">
              {status === 'pending' ? (
                <Clock className="w-6 h-6" />
              ) : (
                <ShieldAlert className="w-6 h-6" />
              )}
            </div>
            <h1 className="text-xl font-bold text-white">
              Hare Krishna Mandir
            </h1>
            <p className="text-xs text-stone-300 mt-1">
              Signed in as {user.email}
            </p>
          </div>

          <div className="p-6 space-y-4">
            {status === 'pending' ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-sm leading-relaxed">
                <p className="font-bold">Access Request Sent</p>
                <p className="mt-1">
                  Your request has been sent to the Admin. This page will unlock
                  automatically as soon as your access is approved.
                </p>
              </div>
            ) : status === 'rejected' ? (
              <>
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm leading-relaxed">
                  <p className="font-bold">Access Request Declined</p>
                  <p className="mt-1">
                    You currently don't have permission to access this website.
                    You may send a new access request to the Admin below.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleRequestAccess}
                  className="w-full py-2.5 px-4 rounded-lg bg-saffron hover:bg-saffronDark text-white text-sm font-semibold shadow inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Request Access Again</span>
                </button>
              </>
            ) : (
              <>
                <div className="p-4 rounded-xl bg-white border border-gold/50 text-stone-700 text-sm leading-relaxed">
                  You currently don't have permission to access this website.
                </div>

                <button
                  type="button"
                  onClick={handleRequestAccess}
                  className="w-full py-2.5 px-4 rounded-lg bg-saffron hover:bg-saffronDark text-white text-sm font-semibold shadow inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Request Access from Admin</span>
                </button>
              </>
            )}

            <div className="pt-2 border-t border-stone-200 flex justify-center">
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-red-600 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const availableSubCategories =
    subCategoriesByCategory[formData.category] || [];

  const displayGreetingName = isAdmin
    ? userProfile?.firstName || 'Admin'
    : userProfile?.name ||
      user?.displayName ||
      user?.email?.split('@')[0] ||
      'Devotee';

  // SCREEN 4: APPROVED DASHBOARD (ADMIN vs NORMAL USER)
  return (
    <div className="min-h-screen bg-cream pb-16 text-left">
      {/* Top Devotional Header (Responsive, Zero-Overlap Layout) */}
      <header className="bg-peacock text-white border-b-4 border-saffron shadow-md">
        <div className="max-w-6xl mx-auto px-4 py-3.5 space-y-3">
          {/* Primary Header Row */}
          <div className="flex items-center justify-between gap-3">
            {/* Left: Mandir Branding */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-saffron flex items-center justify-center text-white font-bold shadow shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="flex flex-col justify-center min-w-0">
                <p className="m-0 text-[10px] sm:text-[11px] uppercase tracking-widest text-gold font-semibold leading-none truncate">
                  Hare Krishna • Inventory Seva
                </p>
                <h1 className="m-0 mt-1.5 text-base sm:text-xl font-bold leading-none text-white truncate">
                  Hare Krishna Mandir
                </h1>
              </div>
            </div>

            {/* Center (Desktop): Clean Devotional Greeting */}
            <div className="hidden md:block text-center px-2">
              <p className="m-0 text-sm lg:text-base font-medium text-stone-100 tracking-wide whitespace-nowrap">
                Hare Krishna,{' '}
                <span className="font-bold text-gold">
                  {displayGreetingName}
                </span>
              </p>
            </div>

            {/* Right: Account Actions (Profile & Sign Out) */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openProfileModal}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-stone-200 hover:text-white text-xs sm:text-sm font-medium whitespace-nowrap transition cursor-pointer"
                title="Profile"
              >
                <UserCircle className="w-4 h-4 text-gold shrink-0" />
                <span className="hidden sm:inline">Profile</span>
              </button>

              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-white/10 hover:bg-red-500/20 border border-white/15 hover:border-red-400/40 text-stone-200 hover:text-white text-xs sm:text-sm font-medium whitespace-nowrap transition cursor-pointer"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4 text-gold shrink-0" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>

          {/* Mobile Greeting Row */}
          <div className="md:hidden text-center border-t border-white/10 pt-2">
            <p className="m-0 text-sm font-medium text-stone-100 tracking-wide">
              Hare Krishna,{' '}
              <span className="font-bold text-gold">{displayGreetingName}</span>
            </p>
          </div>

          {/* Admin Toolbar Row (Clean, Non-Overlapping on All Screen Sizes) */}
          {isAdmin && (
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 border-t border-white/10 pt-2.5">
              <button
                type="button"
                onClick={() => setIsUsersModalOpen(true)}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition cursor-pointer ${
                  pendingUsers.length > 0
                    ? 'bg-amber-500/20 border border-gold text-gold hover:bg-amber-500/30'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
                title="Manage User Access Requests"
              >
                <Users className="w-4 h-4 text-gold shrink-0" />
                <span>Users</span>
                {pendingUsers.length > 0 && (
                  <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-saffron text-white">
                    {pendingUsers.length}
                  </span>
                )}
              </button>

              <button
                onClick={openExportStockModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs sm:text-sm font-medium whitespace-nowrap transition cursor-pointer"
                title="Export Stock as Excel or PDF"
              >
                <Download className="w-4 h-4 text-gold shrink-0" />
                <span>Export Stock</span>
              </button>

              <button
                onClick={() => openModal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-saffron hover:bg-saffronDark text-white text-xs sm:text-sm font-semibold whitespace-nowrap shadow transition cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Add Item</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
        {/* Admin Alert Banner for Pending User Access Requests */}
        {isAdmin && pendingUsers.length > 0 && (
          <div className="bg-amber-50 border-2 border-amber-400 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-amber-100 border border-amber-400 flex items-center justify-center text-amber-800 shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-amber-950">
                  {pendingUsers.length} Pending Access{' '}
                  {pendingUsers.length === 1 ? 'Request' : 'Requests'}
                </p>
                <p className="text-xs text-amber-800">
                  {pendingUsers.map((u) => u.name || u.email).join(', ')}{' '}
                  {pendingUsers.length === 1 ? 'is' : 'are'} waiting for
                  approval to view the inventory.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsUsersModalOpen(true)}
              className="px-3.5 py-1.5 rounded-lg bg-saffron hover:bg-saffronDark text-white text-xs font-semibold shadow transition cursor-pointer"
            >
              Review & Approve
            </button>
          </div>
        )}

        {/* Dynamic Category Summary Cards + Alerts + Add Category */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {stats.categoryStats.map((catStat) => {
            const isActiveFilter = selectedCategory === catStat.name;
            const isBookCat = catStat.name === 'Books';
            return (
              <div
                key={catStat.name}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setActiveTab('inventory');
                  setSelectedCategory(isActiveFilter ? 'All' : catStat.name);
                  setSelectedSubCategories([]);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveTab('inventory');
                    setSelectedCategory(isActiveFilter ? 'All' : catStat.name);
                    setSelectedSubCategories([]);
                  }
                }}
                className={`text-left border rounded-xl p-4 transition cursor-pointer flex flex-col justify-between ${
                  isActiveFilter
                    ? 'bg-sandalwood border-peacock ring-2 ring-peacock/20'
                    : 'bg-sandalwood/70 border-gold/40 hover:border-saffron'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-peacock/70 text-xs font-semibold uppercase">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{catStat.name}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInfoCategoryName(catStat.name);
                        }}
                        className="text-peacock/60 hover:text-saffron transition cursor-pointer shrink-0"
                        title={`View ${catStat.name} sub-categories`}
                        aria-label={`View ${catStat.name} sub-categories`}
                      >
                        <Info className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {isBookCat ? (
                      <BookOpen className="w-4 h-4 text-saffron shrink-0" />
                    ) : (
                      <Package className="w-4 h-4 text-saffron shrink-0" />
                    )}
                  </div>
                  <p className="text-2xl font-bold text-peacock mt-1">
                    {catStat.totalStock}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 mt-1.5">
                  <p className="text-xs text-stone-500">
                    {catStat.itemCount}{' '}
                    {isBookCat
                      ? catStat.itemCount === 1
                        ? 'title'
                        : 'titles'
                      : catStat.itemCount === 1
                      ? 'item'
                      : 'items'}
                  </p>

                  {isAdmin && (
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openCategoryModal(catStat.name);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-peacock/80 hover:text-saffron transition cursor-pointer"
                        title={`Edit ${catStat.name}`}
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCategoryToDelete(catStat.name);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600/80 hover:text-red-700 transition cursor-pointer"
                        title={`Delete ${catStat.name}`}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setActiveTab('inventory');
              setShowLowStockOnly(!showLowStockOnly);
            }}
            className={`text-left border rounded-xl p-4 transition cursor-pointer ${
              showLowStockOnly
                ? 'bg-amber-100 border-amber-500 ring-2 ring-amber-400/50'
                : 'bg-sandalwood/70 border-gold/40 hover:border-saffron'
            }`}
          >
            <div className="flex items-center justify-between text-amber-800 text-xs font-semibold uppercase">
              <span>Low Stock Alerts</span>
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            </div>
            <p className="text-2xl font-bold text-amber-900 mt-1">
              {stats.lowStockCount}
            </p>
            <p className="text-xs text-amber-700 mt-0.5">
              {showLowStockOnly
                ? 'Showing low stock (tap to reset)'
                : 'Tap to filter'}
            </p>
          </button>

          {/* Add Category Card (Admin Only) */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => openCategoryModal()}
              className="text-left bg-sandalwood/70 border border-dashed border-gold hover:border-saffron rounded-xl p-4 transition cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-lg font-bold text-peacock">+ Add Category</p>
                <FolderPlus className="w-4 h-4 text-saffron shrink-0" />
              </div>
              <p className="text-xs text-stone-500 mt-2">
                {categories.length} active categories
              </p>
            </button>
          )}
        </div>

        {/* Navigation Tabs: Inventory vs Recent Activity (Admin Only) */}
        <div className="flex items-center gap-2 border-b border-stone-200">
          <button
            onClick={() => setActiveTab('inventory')}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
              activeTab === 'inventory'
                ? 'border-saffron text-saffron'
                : 'border-transparent text-stone-500 hover:text-peacock'
            }`}
          >
            Inventory
          </button>

          {isAdmin && (
            <button
              onClick={() => setActiveTab('logs')}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
                activeTab === 'logs'
                  ? 'border-saffron text-saffron'
                  : 'border-transparent text-stone-500 hover:text-peacock'
              }`}
            >
              <History className="w-4 h-4" />
              Recent Activity ({logs.length})
            </button>
          )}
        </div>

        {/* TAB 1: INVENTORY LIST */}
        {activeTab === 'inventory' && (
          <div className="space-y-4">
            {/* Search, All & Sub-Category Multi-Select Filter Bar */}
            <div className="flex items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search book title, author, tulsi mala, or language..."
                  className="w-full pl-10 pr-4 py-2 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-saffron text-sm"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setSelectedSubCategories([]);
                  setShowLowStockOnly(false);
                  setIsSubCatFilterOpen(false);
                }}
                className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  selectedCategory === 'All' &&
                  selectedSubCategories.length === 0 &&
                  !showLowStockOnly
                    ? 'bg-peacock text-white shadow-xs'
                    : 'bg-sandalwood text-peacock border border-gold/50 hover:bg-gold/30'
                }`}
              >
                All ({visibleItems.length})
              </button>

              {/* Sub-Category Multi-Select Filter Button & Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsSubCatFilterOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    selectedSubCategories.length > 0
                      ? 'bg-saffron text-white shadow-xs'
                      : 'bg-sandalwood text-peacock border border-gold/50 hover:bg-gold/30'
                  }`}
                  title="Filter by sub-category"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>Filter</span>
                  {selectedSubCategories.length > 0 && (
                    <span className="inline-flex items-center justify-center px-1.5 py-0.2 rounded-full bg-white text-saffronDark text-[10px] font-bold">
                      {selectedSubCategories.length}
                    </span>
                  )}
                </button>

                {isSubCatFilterOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setIsSubCatFilterOpen(false)}
                    />
                    <div className="absolute right-0 mt-2 w-64 bg-cream border-2 border-gold rounded-xl shadow-xl z-40 overflow-hidden text-left">
                      <div className="bg-peacock text-white px-3.5 py-2.5 flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wide">
                          {selectedCategory === 'Books'
                            ? 'Filter by Language'
                            : 'Filter by Sub-Category'}
                        </span>
                        {selectedSubCategories.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedSubCategories([])}
                            className="text-[11px] font-semibold text-gold hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>

                      <div className="p-2 max-h-60 overflow-y-auto space-y-1">
                        {filterableSubCategories.length === 0 ? (
                          <p className="text-xs text-stone-500 text-center py-4 px-2">
                            No sub-categories available for this selection.
                          </p>
                        ) : (
                          filterableSubCategories.map((sub) => {
                            const isChecked =
                              selectedSubCategories.includes(sub);
                            return (
                              <label
                                key={sub}
                                className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                                  isChecked
                                    ? 'bg-sandalwood text-peacock font-semibold'
                                    : 'text-stone-700 hover:bg-stone-100'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() =>
                                    setSelectedSubCategories((prev) =>
                                      prev.includes(sub)
                                        ? prev.filter((item) => item !== sub)
                                        : [...prev, sub]
                                    )
                                  }
                                  className="rounded border-stone-300 text-saffron focus:ring-saffron cursor-pointer"
                                />
                                <span className="truncate">{sub}</span>
                              </label>
                            );
                          })
                        )}
                      </div>

                      <div className="px-3 py-2 bg-sandalwood/60 border-t border-gold/40 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setIsSubCatFilterOpen(false)}
                          className="px-3 py-1 rounded-md bg-peacock text-white text-xs font-semibold cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Empty State */}
            {filteredItems.length === 0 ? (
              <div className="bg-white border border-dashed border-gold rounded-2xl p-10 text-center">
                <BookOpen className="w-10 h-10 text-saffron mx-auto mb-2 opacity-80" />
                <h3 className="text-base font-bold text-peacock">
                  {visibleItems.length === 0
                    ? 'No books or items added yet'
                    : 'No matching items found'}
                </h3>
                <p className="text-sm text-stone-500 mt-1 max-w-md mx-auto">
                  {visibleItems.length === 0
                    ? isAdmin
                      ? 'Click "Add Item" at the top right to add Bhagavad-gita, Tulsi Malas, or other temple stock.'
                      : 'No stock items have been added by the Admin yet.'
                    : 'Try clearing your search or category filter.'}
                </p>
              </div>
            ) : (
              /* Responsive Item Cards */
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredItems.map((item) => {
                  const isLow =
                    Number(item.stock) <= Number(item.lowStockThreshold ?? 5);
                  const displayAuthor =
                    item.category === 'Books' ? item.author?.trim() || '' : '';

                  return (
                    <div
                      key={item.id}
                      className="bg-white rounded-xl p-4 border border-gold/40 hover:border-gold shadow-xs flex items-center justify-between gap-4 text-left transition hover:shadow-sm"
                    >
                      <div className="min-w-0 flex-1 text-left">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-sandalwood text-peacock">
                            {item.category}
                          </span>
                          {item.subCategory && (
                            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-md bg-stone-100 text-stone-700">
                              {item.subCategory}
                            </span>
                          )}
                          {item.category === 'Books' &&
                            item.language !== 'N/A' && (
                              <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-md bg-saffron/10 text-saffronDark">
                                {item.language}
                              </span>
                            )}
                        </div>

                        <h3 className="font-bold text-stone-900 text-base mt-2 truncate text-left">
                          {item.name}
                        </h3>

                        {displayAuthor && (
                          <p className="text-xs italic text-stone-600 mt-0.5 truncate text-left">
                            by {displayAuthor}
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-stone-100">
                          <span className="text-xs font-medium text-stone-600">
                            Price:{' '}
                            <span className="font-semibold text-stone-800">
                              ₹{item.price || 0}
                            </span>
                          </span>

                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => openSalesModal(item)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition cursor-pointer"
                              title="Record sales and deduct stock"
                            >
                              <TrendingDown className="w-3.5 h-3.5" /> Update
                            </button>

                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openModal(item)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-peacock hover:text-saffron transition cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" /> Edit
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setItemToDelete(item)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-red-600/80 hover:text-red-700 transition cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Delete
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Stock Count Display */}
                      <div className="flex flex-col items-center justify-center bg-sandalwood/70 border border-gold/40 rounded-xl px-4 py-3 shrink-0 min-w-[84px] self-stretch">
                        <span className="text-[10px] uppercase tracking-wider font-bold text-stone-500">
                          In Stock
                        </span>
                        <span
                          className={`text-2xl font-extrabold mt-1 ${
                            isLow ? 'text-amber-700' : 'text-peacock'
                          }`}
                        >
                          {item.stock}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ACTIVITY LOGS (ADMIN ONLY) */}
        {isAdmin && activeTab === 'logs' && (
          <div className="space-y-3 text-left">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs sm:text-sm font-medium text-stone-600">
                Showing last {logs.length} activities
              </p>

              <button
                type="button"
                onClick={openDownloadModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sandalwood hover:bg-gold/30 border border-gold/50 text-peacock text-xs font-semibold transition cursor-pointer"
                title="Download activity logs as Excel"
              >
                <Download className="w-3.5 h-3.5 text-saffron" />
                <span>Download All</span>
              </button>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              {logs.length === 0 ? (
                <p className="p-8 text-center text-sm text-stone-500">
                  No stock updates recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-stone-100">
                  {logs.map((log) => {
                    const { actionText } = formatActivityAction(log);

                    return (
                      <div
                        key={log.id}
                        className="p-3.5 flex items-center justify-between gap-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-stone-800">
                            {log.itemName}
                          </p>
                          <p className="text-xs text-stone-500 mt-0.5">
                            {actionText} by {formatUserWithEmail(log.updatedBy)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          {log.change !== 0 && (
                            <span
                              className={`inline-block font-bold px-2.5 py-0.5 rounded-full text-xs ${
                                log.change > 0
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {log.change > 0 ? `+${log.change}` : log.change}
                            </span>
                          )}
                          <p className="text-[11px] text-stone-400 mt-0.5">
                            {log.timestamp?.toDate
                              ? log.timestamp.toDate().toLocaleString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : 'Just now'}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* PROFILE MODAL (PASSWORD-GATED FOR NON-ADMINS) */}
      {isProfileModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-cream border-2 border-gold rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-left">
            <div className="bg-peacock text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {isProfileUnlocked ? (
                  <UserCircle className="w-5 h-5 text-gold" />
                ) : (
                  <Lock className="w-5 h-5 text-gold" />
                )}
                <h2 className="font-bold text-base text-white">
                  {isProfileUnlocked ? 'My Profile' : 'Verify Password'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsProfileModalOpen(false)}
                className="text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!isProfileUnlocked ? (
              <form
                onSubmit={handleVerifyProfilePassword}
                autoComplete="off"
                noValidate
                className="p-5 space-y-4"
              >
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  For your security, please enter your account password to view
                  or edit your profile details.
                </p>

                {profileGateError && (
                  <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                    {profileGateError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-peacock uppercase mb-1">
                    Password *
                  </label>
                  <input
                    type="password"
                    autoComplete="current-password"
                    autoFocus
                    value={profileGatePassword}
                    onChange={(e) => {
                      setProfileGatePassword(e.target.value);
                      if (profileGateError) setProfileGateError('');
                    }}
                    placeholder="Enter your password"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                  />
                </div>

                <div className="pt-1 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsProfileModalOpen(false)}
                    className="px-3.5 py-2 rounded-lg border border-stone-300 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isVerifyingProfilePwd}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-saffron hover:bg-saffronDark disabled:opacity-60 text-white text-xs font-semibold shadow cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    {isVerifyingProfilePwd ? 'Verifying...' : 'Continue'}
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={handleSaveProfile}
                autoComplete="off"
                noValidate
                className="p-5 space-y-3.5"
              >
                {profileModalError && (
                  <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                    {profileModalError}
                  </div>
                )}

                {profileModalSuccess && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs leading-relaxed flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{profileModalSuccess}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-peacock uppercase mb-1">
                      First Name *
                    </label>
                    <input
                      type="text"
                      value={profileFirstName}
                      onChange={(e) => {
                        setProfileFirstName(e.target.value);
                        if (profileFieldErrors.firstName) {
                          setProfileFieldErrors((prev) => ({
                            ...prev,
                            firstName: false,
                          }));
                        }
                      }}
                      placeholder="First name"
                      className={`w-full px-3 py-2 rounded-lg border bg-white text-sm focus:outline-none focus:border-saffron ${
                        profileFieldErrors.firstName
                          ? 'border-red-400'
                          : 'border-stone-300'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-peacock uppercase mb-1">
                      Middle Name
                    </label>
                    <input
                      type="text"
                      value={profileMiddleName}
                      onChange={(e) => setProfileMiddleName(e.target.value)}
                      placeholder="Middle name (optional)"
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-peacock uppercase mb-1">
                      Last Name *
                    </label>
                    <input
                      type="text"
                      value={profileLastName}
                      onChange={(e) => {
                        setProfileLastName(e.target.value);
                        if (profileFieldErrors.lastName) {
                          setProfileFieldErrors((prev) => ({
                            ...prev,
                            lastName: false,
                          }));
                        }
                      }}
                      placeholder="Last name"
                      className={`w-full px-3 py-2 rounded-lg border bg-white text-sm focus:outline-none focus:border-saffron ${
                        profileFieldErrors.lastName
                          ? 'border-red-400'
                          : 'border-stone-300'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-peacock uppercase mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={profilePhone}
                      onChange={(e) => {
                        setProfilePhone(e.target.value);
                        if (profileFieldErrors.phoneNumber) {
                          setProfileFieldErrors((prev) => ({
                            ...prev,
                            phoneNumber: false,
                          }));
                        }
                      }}
                      placeholder="e.g. +91 9876543210"
                      className={`w-full px-3 py-2 rounded-lg border bg-white text-sm focus:outline-none focus:border-saffron ${
                        profileFieldErrors.phoneNumber
                          ? 'border-red-400'
                          : 'border-stone-300'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-peacock uppercase mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    readOnly
                    value={user?.email || ''}
                    className="w-full px-3 py-2 rounded-lg border border-stone-200 bg-stone-100 text-stone-600 text-sm cursor-not-allowed focus:outline-none"
                  />
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200">
                  <button
                    type="button"
                    disabled={isSendingResetFromProfile || isSavingProfile}
                    onClick={handleSendResetLinkFromProfile}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-saffron hover:text-saffronDark disabled:opacity-60 transition cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>
                      {isSendingResetFromProfile
                        ? 'Sending reset link...'
                        : 'Reset Password'}
                    </span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsProfileModalOpen(false)}
                      className="px-3.5 py-2 rounded-lg border border-stone-300 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingProfile}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-saffron hover:bg-saffronDark disabled:opacity-60 text-white text-xs font-semibold shadow cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {isSavingProfile ? 'Saving...' : 'Save Profile'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MANAGE USERS & ACCESS REQUESTS MODAL (ADMIN ONLY) */}
      {isAdmin &&
        isUsersModalOpen &&
        (() => {
          const visibleRequestUsers = allUsers.filter(
            (u) =>
              !ADMIN_EMAILS.includes((u.email || '').trim().toLowerCase()) &&
              u.status &&
              u.status !== 'unrequested'
          );

          return (
            <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
              <div className="bg-cream border-2 border-gold rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-left">
                <div className="bg-peacock text-white px-5 py-3.5 flex items-center justify-between">
                  <h2 className="font-bold text-base text-white">
                    User Access Requests
                  </h2>
                  <button
                    type="button"
                    onClick={() => setIsUsersModalOpen(false)}
                    className="text-stone-300 hover:text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {pendingUsers.length > 0 && (
                  <div className="px-5 py-3 bg-sandalwood/80 border-b border-gold/40 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-peacock">
                      {pendingUsers.length} pending{' '}
                      {pendingUsers.length === 1 ? 'request' : 'requests'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsGrantAllConfirmOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Approve All Pending ({pendingUsers.length})</span>
                    </button>
                  </div>
                )}

                <div className="p-5 max-h-[75vh] overflow-y-auto space-y-3">
                  {visibleRequestUsers.length === 0 ? (
                    <p className="text-sm text-stone-500 text-center py-6">
                      No access requests from users yet.
                    </p>
                  ) : (
                    visibleRequestUsers.map((u) => (
                      <div
                        key={u.id}
                        className="p-4 rounded-xl bg-white border border-gold/40 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-stone-900 text-sm truncate">
                            {u.name || 'Volunteer'}
                          </p>
                          <p className="text-xs text-stone-500 truncate">
                            {u.email}
                            {u.phone ? ` • ${u.phone}` : ''}
                          </p>
                          <div className="mt-2 flex items-center gap-1.5 text-xs">
                            <span className="text-stone-500 font-medium">
                              Status:
                            </span>
                            {u.status === 'pending' && (
                              <span className="inline-block font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                Pending Approval
                              </span>
                            )}
                            {u.status === 'approved' && (
                              <span className="inline-block font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                Access Granted
                              </span>
                            )}
                            {u.status === 'rejected' && (
                              <span className="inline-block font-semibold px-2.5 py-0.5 rounded-full bg-red-100 text-red-700">
                                Access Declined
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {u.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateUserStatus(u, 'approved')
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Grant Access</span>
                            </button>
                          )}
                          {u.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateUserStatus(u, 'rejected')
                              }
                              className="px-3 py-1.5 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold transition cursor-pointer"
                            >
                              Decline
                            </button>
                          )}
                          {u.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateUserStatus(u, 'rejected')
                              }
                              className="px-3 py-1.5 rounded-lg border border-stone-300 text-stone-600 hover:bg-stone-100 text-xs font-semibold transition cursor-pointer"
                            >
                              Revoke Access
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          );
        })()}

      {/* CONFIRM APPROVE ALL PENDING USERS MODAL (ADMIN ONLY) */}
      {isAdmin && isGrantAllConfirmOpen && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
          <div className="bg-cream border-2 border-gold rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-left">
            <div className="bg-peacock text-white px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-bold text-base text-white">
                Confirm Approve All Pending
              </h2>
              <button
                type="button"
                onClick={() => setIsGrantAllConfirmOpen(false)}
                disabled={isGrantingAll}
                className="text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-stone-700 leading-relaxed">
                Are you sure you want to grant access to all{' '}
                <span className="font-bold text-peacock">
                  {pendingUsers.length} pending{' '}
                  {pendingUsers.length === 1 ? 'user' : 'users'}
                </span>
                ?
              </p>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs leading-relaxed">
                <p className="font-bold">Important Note:</p>
                <p className="mt-1">
                  Users whose access was previously declined will{' '}
                  <span className="font-bold">not</span> be given access. To
                  grant access to declined users, you must manually click{' '}
                  <span className="font-semibold">Grant Access</span> next to
                  their name.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isGrantingAll}
                  onClick={() => setIsGrantAllConfirmOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-sm font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isGrantingAll}
                  onClick={handleGrantAccessToAllPending}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold shadow cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  {isGrantingAll ? 'Granting...' : 'Confirm & Grant Access'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EXPORT STOCK MODAL (EXCEL / PDF - ADMIN ONLY) */}
      {isAdmin && isExportStockModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-cream border-2 border-gold rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-left">
            <div className="bg-peacock text-white px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-bold text-base text-white">
                Export Inventory Stock
              </h2>
              <button
                type="button"
                onClick={() => setIsExportStockModalOpen(false)}
                className="text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExportStock} className="p-5 space-y-4">
              {exportError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                  {exportError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-peacock uppercase mb-1">
                  Category
                </label>
                <select
                  value={exportCategory}
                  onChange={(e) => {
                    setExportCategory(e.target.value);
                    setExportSubCategory('All');
                    setExportError('');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                >
                  <option value="All">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {exportCategory !== 'All' && (
                <div>
                  <label className="block text-xs font-bold text-peacock uppercase mb-1">
                    {exportCategory === 'Books'
                      ? 'Sub-Category (Language)'
                      : 'Sub-Category'}
                  </label>
                  <select
                    value={exportSubCategory}
                    onChange={(e) => {
                      setExportSubCategory(e.target.value);
                      setExportError('');
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                  >
                    <option value="All">
                      {exportCategory === 'Books'
                        ? 'All Languages'
                        : 'All Sub-Categories'}
                    </option>
                    {exportSubCategoryOptions.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-peacock uppercase mb-1.5">
                  File Format
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setExportFormat('excel')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                      exportFormat === 'excel'
                        ? 'bg-peacock text-white border-peacock shadow-xs'
                        : 'bg-white text-stone-700 border-stone-300 hover:border-saffron'
                    }`}
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Excel (.xls)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setExportFormat('pdf')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                      exportFormat === 'pdf'
                        ? 'bg-peacock text-white border-peacock shadow-xs'
                        : 'bg-white text-stone-700 border-stone-300 hover:border-saffron'
                    }`}
                  >
                    <FileText className="w-4 h-4" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsExportStockModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-sm font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-saffron hover:bg-saffronDark text-white text-sm font-semibold shadow cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {exportFormat === 'excel' ? 'Download Excel' : 'Download PDF'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DOWNLOAD ACTIVITY EXCEL MODAL (ADMIN ONLY) */}
      {isAdmin && isDownloadModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-cream border-2 border-gold rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden text-left">
            <div className="bg-peacock text-white px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-bold text-base text-white">
                Download Activity Report
              </h2>
              <button
                type="button"
                onClick={() => setIsDownloadModalOpen(false)}
                className="text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleDownloadActivityExcel}
              className="p-5 space-y-4"
            >
              {downloadError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                  {downloadError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-peacock uppercase mb-1">
                  Date From *
                </label>
                <input
                  type="date"
                  required
                  value={dateFrom}
                  max={dateTo || undefined}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setDownloadError('');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-peacock uppercase mb-1">
                  Date To *
                </label>
                <input
                  type="date"
                  required
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setDownloadError('');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsDownloadModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-sm font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isDownloadingLogs}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-saffron hover:bg-saffronDark disabled:opacity-60 text-white text-sm font-semibold shadow cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {isDownloadingLogs ? 'Downloading...' : 'Download Excel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UPDATE SALES MODAL (TRANSACTION-SAFE + LIVE STOCK) */}
      {liveSalesItem && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-cream border-2 border-gold rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden text-left">
            <div className="bg-peacock text-white px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-bold text-base text-white">Update Sales</h2>
              <button
                type="button"
                onClick={() => setSalesItem(null)}
                className="text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSales} className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-sandalwood/70 border border-gold/40">
                <p className="text-xs font-semibold uppercase text-peacock/70">
                  {liveSalesItem.category}
                </p>
                <p className="font-bold text-stone-900 text-sm mt-0.5">
                  {liveSalesItem.name}
                </p>
                <p className="text-xs text-stone-600 mt-1">
                  Current Stock:{' '}
                  <span className="font-bold text-peacock">
                    {liveSalesItem.stock}
                  </span>
                </p>
              </div>

              {salesError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                  {salesError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-peacock uppercase mb-1">
                  Total Number of Sales *
                </label>
                <input
                  type="number"
                  min="1"
                  max={Number(liveSalesItem.stock) || 0}
                  required
                  autoFocus
                  value={salesCount}
                  onChange={(e) => {
                    setSalesCount(e.target.value);
                    setSalesError('');
                  }}
                  placeholder="Enter units sold..."
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                />
                {Number(salesCount) > 0 &&
                  Number(salesCount) <= Number(liveSalesItem.stock) && (
                    <p className="text-xs text-emerald-700 font-medium mt-1.5">
                      Remaining stock after deduction:{' '}
                      <span className="font-bold">
                        {Number(liveSalesItem.stock) -
                          Math.floor(Number(salesCount))}
                      </span>
                    </p>
                  )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSalesItem(null)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-sm font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSales}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-saffron hover:bg-saffronDark disabled:opacity-60 text-white text-sm font-semibold shadow cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {isSavingSales ? 'Saving...' : 'Confirm Sales'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT ITEM MODAL (ADMIN ONLY) */}
      {isAdmin && isModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-cream border-2 border-gold rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-left">
            <div className="bg-peacock text-white px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-bold text-base text-white">
                {editingItem ? 'Edit Item' : 'Add New Item'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="p-5 space-y-3.5">
              {itemModalError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                  {itemModalError}
                </div>
              )}

              {/* Top Row: Category & Sub-Category / Language */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-peacock uppercase mb-1">
                    Category *
                  </label>
                  <select
                    required
                    value={formData.category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setFormData({
                        ...formData,
                        category: nextCat,
                        subCategory: '',
                        author:
                          nextCat === 'Books'
                            ? formData.author.trim() || 'Srila Prabhupada'
                            : '',
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {formData.category === 'Books' ? (
                  <div>
                    <label className="block text-xs font-bold text-peacock uppercase mb-1">
                      Language *
                    </label>
                    <select
                      required
                      value={formData.language}
                      onChange={(e) =>
                        setFormData({ ...formData, language: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-peacock uppercase mb-1">
                      Sub-Category
                      {availableSubCategories.length > 0 ? ' *' : ''}
                    </label>
                    <select
                      required={availableSubCategories.length > 0}
                      value={formData.subCategory}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          subCategory: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                    >
                      <option value="">
                        {availableSubCategories.length > 0
                          ? 'Select Sub-Category'
                          : 'None'}
                      </option>
                      {availableSubCategories.map((sc) => (
                        <option key={sc.name} value={sc.name}>
                          {sc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-peacock uppercase mb-1">
                  Item Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  placeholder="e.g. Bhagavad-gita As It Is or Tulsi Mala"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                />
              </div>

              {formData.category === 'Books' && (
                <div>
                  <label className="block text-xs font-bold text-peacock uppercase mb-1">
                    Author *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.author}
                    onChange={(e) =>
                      setFormData({ ...formData, author: e.target.value })
                    }
                    placeholder="e.g. Srila Prabhupada"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                  />
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-peacock uppercase mb-1">
                    Stock Qty *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formData.stock}
                    onChange={(e) =>
                      setFormData({ ...formData, stock: e.target.value })
                    }
                    placeholder="e.g. 25"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-peacock uppercase mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formData.price}
                    onChange={(e) =>
                      setFormData({ ...formData, price: e.target.value })
                    }
                    placeholder="e.g. 250"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-peacock uppercase mb-1">
                    Low Alert *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formData.lowStockThreshold}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        lowStockThreshold: e.target.value,
                      })
                    }
                    placeholder="e.g. 5"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-sm font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingItem}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-saffron hover:bg-saffronDark disabled:opacity-60 text-white text-sm font-semibold shadow cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {isSavingItem
                    ? 'Saving...'
                    : editingItem
                    ? 'Save Changes'
                    : 'Add to Inventory'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MAIN ADD / EDIT CATEGORY POPUP (ADMIN ONLY) */}
      {isAdmin && isCategoryModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-cream border-2 border-gold rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-left">
            <div className="bg-peacock text-white px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-bold text-base text-white">
                {editingCategoryName ? 'Edit Category' : 'Add New Category'}
              </h2>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="p-5 space-y-4">
              {categoryError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                  {categoryError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-peacock uppercase mb-1">
                  Category *
                </label>
                <input
                  type="text"
                  required
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="e.g. Deity Dresses or Prasadam"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-peacock uppercase mb-1">
                  Sub-Categories
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={subCategories.map((sc) => sc.name).join(', ')}
                    placeholder="Click + to add sub-categories..."
                    className="flex-1 px-3 py-2 rounded-lg border border-stone-300 bg-stone-100 text-stone-700 text-sm cursor-default focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={openSubCatModal}
                    className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-saffron hover:bg-saffronDark text-white shadow transition cursor-pointer shrink-0"
                    title="Add or Edit Sub-Categories"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
                {subCategories.length > 0 && (
                  <p className="text-[11px] text-stone-500 mt-1">
                    {subCategories.length} sub-categor
                    {subCategories.length === 1 ? 'y' : 'ies'} added
                  </p>
                )}
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-sm font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-saffron hover:bg-saffronDark text-white text-sm font-semibold shadow cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {editingCategoryName ? 'Update Category' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NESTED POPUP: ADD MULTIPLE SUB-CATEGORIES + DETAILS */}
      {isAdmin && isSubCatModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
          <div className="bg-cream border-2 border-gold rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-left">
            <div className="bg-peacock text-white px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-bold text-base text-white">
                {editingCategoryName
                  ? 'Edit Sub-Categories'
                  : 'Add Sub-Categories'}
              </h2>
              <button
                type="button"
                onClick={() => setIsSubCatModalOpen(false)}
                className="text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveSubCategories}
              className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto"
            >
              <div className="space-y-3">
                {draftSubCats.map((row, index) => (
                  <div
                    key={index}
                    className="p-3 rounded-xl bg-white border border-gold/50 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase text-peacock/70">
                        Sub-Category #{index + 1}
                      </span>
                      {draftSubCats.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSubCatRow(index)}
                          className="text-stone-400 hover:text-red-600 transition cursor-pointer"
                          title="Remove sub-category"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-peacock uppercase mb-1">
                        Sub-Category Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={row.name}
                        onChange={(e) =>
                          handleDraftSubCatChange(index, 'name', e.target.value)
                        }
                        placeholder="e.g. Small Size or Pocket Edition"
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-peacock uppercase mb-1">
                        Details
                      </label>
                      <textarea
                        rows={2}
                        value={row.details}
                        onChange={(e) =>
                          handleDraftSubCatChange(
                            index,
                            'details',
                            e.target.value
                          )
                        }
                        placeholder="Optional notes or description for this sub-category..."
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron resize-none"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleAddSubCatRow}
                className="w-full py-2 px-3 rounded-lg border border-dashed border-saffron bg-sandalwood/70 hover:bg-sandalwood text-peacock text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-4 h-4 text-saffron" />
                <span>Add Another Sub-Category</span>
              </button>

              <div className="pt-2 flex justify-end gap-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setIsSubCatModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-sm font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-saffron hover:bg-saffronDark text-white text-sm font-semibold shadow cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CATEGORY SUB-CATEGORIES INFO MODAL */}
      {infoCategoryName &&
        (() => {
          const isBooks = infoCategoryName === 'Books';
          const catItems = visibleItems.filter(
            (i) => i.category === infoCategoryName
          );

          const subList = isBooks
            ? Array.from(
                new Set([
                  ...LANGUAGES.filter((l) => l !== 'N/A'),
                  ...catItems
                    .map((i) => i.language)
                    .filter((l) => l && l !== 'N/A'),
                ])
              ).map((lang) => ({ name: lang, details: '' }))
            : (() => {
                const configured =
                  subCategoriesByCategory[infoCategoryName] || [];
                const seenLower = new Set(
                  configured.map((sc) => (sc.name || '').trim().toLowerCase())
                );
                const extraFromItems = [];
                catItems.forEach((item) => {
                  const sub = (item.subCategory || '').trim();
                  if (sub && !seenLower.has(sub.toLowerCase())) {
                    seenLower.add(sub.toLowerCase());
                    extraFromItems.push({ name: sub, details: '' });
                  }
                });
                return [...configured, ...extraFromItems];
              })();

          return (
            <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
              <div className="bg-cream border-2 border-gold rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-left">
                <div className="bg-peacock text-white px-5 py-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <Info className="w-5 h-5 text-gold shrink-0" />
                    <h2 className="font-bold text-base text-white truncate">
                      {infoCategoryName} —{' '}
                      {isBooks ? 'Languages' : 'Sub-Categories'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInfoCategoryName(null)}
                    className="text-stone-300 hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-5 max-h-[70vh] overflow-y-auto space-y-3">
                  {subList.length === 0 ? (
                    <div className="p-5 rounded-xl bg-white border border-dashed border-gold/60 text-center space-y-2">
                      <p className="text-sm font-medium text-stone-600">
                        No sub-categories have been added for{' '}
                        <span className="font-bold text-peacock">
                          {infoCategoryName}
                        </span>
                        .
                      </p>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = infoCategoryName;
                            setInfoCategoryName(null);
                            openCategoryModal(target);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-saffron hover:bg-saffronDark text-white text-xs font-semibold shadow-xs transition cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Sub-Categories</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    subList.map((sc) => {
                      const matchingItems = catItems.filter((item) => {
                        const val = isBooks ? item.language : item.subCategory;
                        return (
                          (val || '').trim().toLowerCase() ===
                          (sc.name || '').trim().toLowerCase()
                        );
                      });
                      const subStock = matchingItems.reduce(
                        (sum, i) => sum + (Number(i.stock) || 0),
                        0
                      );

                      return (
                        <div
                          key={sc.name}
                          className="p-3.5 rounded-xl bg-white border border-gold/40 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-stone-900 text-sm">
                              {sc.name}
                            </p>
                            {sc.details && (
                              <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                                {sc.details}
                              </p>
                            )}
                          </div>

                          <div className="text-right shrink-0">
                            <span className="inline-block text-xs font-bold px-2.5 py-0.5 rounded-md bg-sandalwood text-peacock">
                              {subStock} in stock
                            </span>
                            <p className="text-[11px] text-stone-500 mt-1">
                              {matchingItems.length}{' '}
                              {isBooks
                                ? matchingItems.length === 1
                                  ? 'title'
                                  : 'titles'
                                : matchingItems.length === 1
                                ? 'item'
                                : 'items'}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="px-5 py-3 bg-sandalwood/60 border-t border-gold/40 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setInfoCategoryName(null)}
                    className="px-4 py-1.5 rounded-lg bg-peacock text-white text-xs font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* DELETE CATEGORY CONFIRMATION MODAL */}
      {isAdmin && categoryToDelete && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-cream border-2 border-gold rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden text-left">
            <div className="bg-peacock text-white px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-bold text-base text-white">
                Delete Category
              </h2>
              <button
                type="button"
                onClick={() => setCategoryToDelete(null)}
                className="text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-stone-700 leading-relaxed">
                Are you sure you want to delete{' '}
                <span className="font-bold text-peacock">
                  "{categoryToDelete}"
                </span>{' '}
                and its sub-categories? All items under this category will also
                be removed from your inventory view.
              </p>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCategoryToDelete(null)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-sm font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteCategory}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold shadow cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE STOCK ITEM CONFIRMATION MODAL */}
      {isAdmin && itemToDelete && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-cream border-2 border-gold rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden text-left">
            <div className="bg-peacock text-white px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-bold text-base text-white">Delete Item</h2>
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-stone-700 leading-relaxed">
                Are you sure you want to delete{' '}
                <span className="font-bold text-peacock">
                  "{itemToDelete.name}"
                </span>{' '}
                from your inventory?
              </p>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setItemToDelete(null)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-sm font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteItem}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold shadow cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
