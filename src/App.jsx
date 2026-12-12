import React, { useState, useEffect, useMemo } from 'react';
import {
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
} from 'firebase/auth';
import {
  collection,
  addDoc,
  updateDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  limit,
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
  X,
  Check,
} from 'lucide-react';
import { auth, db } from './firebase';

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
  'N/A',
];

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState('admin@harekrishnamandir.com');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Inventory, Categories & Logs State
  const [items, setItems] = useState([]);
  const [customCategoryDocs, setCustomCategoryDocs] = useState([]);
  const [logs, setLogs] = useState([]);
  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory' | 'logs'

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);

  // Add / Edit Item Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    author: '',
    category: 'Books',
    subCategory: '',
    language: 'Hindi',
    price: '',
    stock: '',
    lowStockThreshold: '',
  });

  // Update Sales Modal State
  const [salesItem, setSalesItem] = useState(null);
  const [salesCount, setSalesCount] = useState('');
  const [salesError, setSalesError] = useState('');

  // Main Add / Edit Category Popup State
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategoryName, setEditingCategoryName] = useState(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  // [{ name: '', details: '', originalName: '' }]
  const [subCategories, setSubCategories] = useState([]);
  const [categoryError, setCategoryError] = useState('');

  // Nested Sub-Category Popup State
  const [isSubCatModalOpen, setIsSubCatModalOpen] = useState(false);
  const [draftSubCats, setDraftSubCats] = useState([
    { name: '', details: '', originalName: '' },
  ]);

  // Custom Delete Confirmation Modals
  const [categoryToDelete, setCategoryToDelete] = useState(null);
  const [itemToDelete, setItemToDelete] = useState(null);

  // Listen to Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Listen to Live Inventory, Categories & Logs when logged in
  useEffect(() => {
    if (!user) return;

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

    const logsQuery = query(
      collection(db, 'stockLogs'),
      orderBy('timestamp', 'desc'),
      limit(50)
    );
    const unsubLogs = onSnapshot(logsQuery, (snapshot) => {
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

    return () => {
      unsubItems();
      unsubCategories();
      unsubLogs();
    };
  }, [user]);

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

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setLoginError(err.code || err.message);
    }
  };

  const handleLogout = () => signOut(auth);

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

  // Add another blank sub-category row inside nested popup
  const handleAddSubCatRow = () => {
    setDraftSubCats((prev) => [
      ...prev,
      { name: '', details: '', originalName: '' },
    ]);
  };

  // Remove a sub-category row inside nested popup
  const handleRemoveSubCatRow = (index) => {
    setDraftSubCats((prev) =>
      prev.length === 1
        ? [{ name: '', details: '', originalName: '' }]
        : prev.filter((_, idx) => idx !== index)
    );
  };

  // Update a field in draft sub-category rows
  const handleDraftSubCatChange = (index, field, value) => {
    setDraftSubCats((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  };

  // Save Sub-Categories from nested popup back to Main Category Popup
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

    // Clean subCategories payload for Firestore (without internal originalName)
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
        // Retire the old default category name so it does not render alongside the renamed one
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

      // Build map of renamed or deleted sub-categories to cascade onto stock items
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

      // Update all stock items belonging to this category if category or sub-category changed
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

  // Soft-Delete Category + Sub-Categories (keeps all records in Firestore, hides from UI)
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
      const matchesLowStock =
        !showLowStockOnly ||
        Number(item.stock) <= Number(item.lowStockThreshold ?? 5);

      return matchesSearch && matchesCategory && matchesLowStock;
    });
  }, [visibleItems, searchTerm, selectedCategory, showLowStockOnly]);

  // Open Modal for New or Edit Item
  const openModal = (item = null) => {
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
        price: item.price ?? '',
        stock: item.stock ?? '',
        lowStockThreshold: item.lowStockThreshold ?? '',
      });
    } else {
      setEditingItem(null);
      setFormData({
        name: '',
        author: '',
        category: defaultCat,
        subCategory: '',
        language: 'Hindi',
        price: '',
        stock: '',
        lowStockThreshold: '',
      });
    }
    setIsModalOpen(true);
  };

  // Save New or Edited Item (logs every single field edit in Recent Activity)
  const handleSaveItem = async (e) => {
    e.preventDefault();
    const cleanStock = Math.max(0, Number(formData.stock) || 0);
    const cleanPrice = Math.max(0, Number(formData.price) || 0);
    const cleanThreshold = Math.max(0, Number(formData.lowStockThreshold) || 0);
    const singularCategory =
      formData.category === 'Books' ? 'Book' : formData.category;

    const payload = {
      name: formData.name.trim(),
      author: formData.category === 'Books' ? formData.author.trim() : '',
      category: formData.category,
      subCategory: formData.subCategory || '',
      language: formData.category === 'Books' ? formData.language : 'N/A',
      price: cleanPrice,
      stock: cleanStock,
      lowStockThreshold: cleanThreshold,
      isHiddenByCategory: false,
      isDeleted: false,
      updatedAt: serverTimestamp(),
    };

    if (editingItem) {
      await updateDoc(doc(db, 'items', editingItem.id), payload);

      const changes = [];
      const diff = cleanStock - (Number(editingItem.stock) || 0);

      if ((editingItem.name || '').trim() !== payload.name) {
        changes.push(
          `Name ("${editingItem.name || 'Empty'}" → "${payload.name}")`
        );
      }
      if ((editingItem.author || '').trim() !== payload.author) {
        changes.push(
          `Author ("${editingItem.author || 'Empty'}" → "${
            payload.author || 'Empty'
          }")`
        );
      }
      if ((editingItem.category || '') !== payload.category) {
        changes.push(
          `Category ("${editingItem.category || 'None'}" → "${
            payload.category
          }")`
        );
      }
      if ((editingItem.subCategory || '') !== payload.subCategory) {
        changes.push(
          `Sub-Category ("${editingItem.subCategory || 'None'}" → "${
            payload.subCategory || 'None'
          }")`
        );
      }
      if ((editingItem.language || 'N/A') !== payload.language) {
        changes.push(
          `Language ("${editingItem.language || 'N/A'}" → "${
            payload.language
          }")`
        );
      }
      if ((Number(editingItem.price) || 0) !== payload.price) {
        changes.push(
          `Price (₹${Number(editingItem.price) || 0} → ₹${payload.price})`
        );
      }
      if (diff !== 0) {
        changes.push(
          `Stock (${Number(editingItem.stock) || 0} → ${payload.stock})`
        );
      }
      if (
        (Number(editingItem.lowStockThreshold) || 0) !==
        payload.lowStockThreshold
      ) {
        changes.push(
          `Low Alert (${Number(editingItem.lowStockThreshold) || 0} → ${
            payload.lowStockThreshold
          })`
        );
      }

      if (changes.length > 0) {
        await addDoc(collection(db, 'stockLogs'), {
          itemId: editingItem.id,
          itemName: payload.name,
          category: payload.category,
          change: diff,
          reason: `${singularCategory} edited: ${changes.join(', ')}`,
          updatedBy: user.email,
          timestamp: serverTimestamp(),
        });
      }
    } else {
      const docRef = await addDoc(collection(db, 'items'), payload);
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
  };

  // Open Update Sales Modal
  const openSalesModal = (item) => {
    setSalesItem(item);
    setSalesCount('');
    setSalesError('');
  };

  // Record Sales & Deduct From Stock
  const handleSaveSales = async (e) => {
    e.preventDefault();
    if (!salesItem) return;

    const soldQty = Math.floor(Number(salesCount));
    const currentStock = Number(salesItem.stock) || 0;

    if (!soldQty || soldQty <= 0) {
      setSalesError('Please enter a valid number of sales (at least 1).');
      return;
    }

    if (soldQty > currentStock) {
      setSalesError(
        `Cannot deduct ${soldQty} — only ${currentStock} currently in stock.`
      );
      return;
    }

    const updatedStock = currentStock - soldQty;
    const singularCategory =
      salesItem.category === 'Books' ? 'Book' : salesItem.category || 'Item';

    await updateDoc(doc(db, 'items', salesItem.id), {
      stock: updatedStock,
      updatedAt: serverTimestamp(),
    });

    await addDoc(collection(db, 'stockLogs'), {
      itemId: salesItem.id,
      itemName: salesItem.name,
      category: salesItem.category || 'Other',
      change: -soldQty,
      reason: `${singularCategory} sales updated`,
      updatedBy: user.email,
      timestamp: serverTimestamp(),
    });

    setSalesItem(null);
    setSalesCount('');
    setSalesError('');
  };

  // Soft-Delete Stock Item (keeps record in Firestore, hides from UI)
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

  // Export CSV Backup (exports active visible items)
  const handleExportCSV = () => {
    const headers = [
      'Name',
      'Author',
      'Category',
      'Sub-Category',
      'Language',
      'Price (INR)',
      'Stock',
      'Low Stock Limit',
    ];
    const rows = visibleItems.map((i) => [
      `"${(i.name || '').replace(/"/g, '""')}"`,
      `"${(i.author || '').replace(/"/g, '""')}"`,
      `"${i.category || ''}"`,
      `"${i.subCategory || ''}"`,
      `"${i.language || 'N/A'}"`,
      i.price ?? 0,
      i.stock ?? 0,
      i.lowStockThreshold ?? 5,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `Hare_Krishna_Mandir_Inventory_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream text-peacock font-medium">
        Hare Krishna... Loading Mandir Seva Portal
      </div>
    );
  }

  // LOGIN SCREEN
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sandalwood px-4">
        <div className="w-full max-w-md bg-cream border-2 border-gold/50 rounded-2xl shadow-xl overflow-hidden">
          <div className="bg-peacock text-white px-6 py-7 text-center border-b-4 border-saffron">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-saffron/20 border border-gold text-gold mb-3">
              <Sparkles className="w-6 h-6" />
            </div>
            <p className="text-xs uppercase tracking-widest text-gold font-semibold">
              Hare Krishna • Book & Item Seva
            </p>
            <h1 className="text-2xl font-bold mt-1 text-white">
              Hare Krishna Mandir
            </h1>
            <p className="text-sm text-stone-300 mt-1">
              Admin Inventory Portal
            </p>
          </div>

          <form onSubmit={handleLogin} className="p-6 space-y-4">
            {loginError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                {loginError}
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-peacock mb-1">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-saffron"
                placeholder="admin@harekrishnamandir.com"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-peacock mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-saffron"
                placeholder="Enter password"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-lg bg-saffron hover:bg-saffronDark text-white font-semibold shadow transition cursor-pointer"
            >
              Sign In to Inventory
            </button>
          </form>
        </div>
      </div>
    );
  }

  const availableSubCategories =
    subCategoriesByCategory[formData.category] || [];

  // ADMIN DASHBOARD
  return (
    <div className="min-h-screen bg-cream pb-16 text-left">
      {/* Top Devotional Header */}
      <header className="bg-peacock text-white border-b-4 border-saffron sticky top-0 z-20 shadow-md">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-saffron flex items-center justify-center text-white font-bold shadow">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-widest text-gold font-semibold">
                Hare Krishna • Inventory Seva
              </p>
              <h1 className="text-lg sm:text-xl font-bold leading-tight text-white">
                Hare Krishna Mandir
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-sm font-medium transition cursor-pointer"
              title="Download Excel/CSV Backup"
            >
              <Download className="w-4 h-4 text-gold" />
              <span className="hidden sm:inline">Backup CSV</span>
            </button>

            <button
              onClick={() => openModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-saffron hover:bg-saffronDark text-white text-sm font-semibold shadow transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Item</span>
            </button>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-stone-300 hover:text-white hover:bg-white/10 text-sm transition cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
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
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveTab('inventory');
                    setSelectedCategory(isActiveFilter ? 'All' : catStat.name);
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
                    <span className="truncate">{catStat.name}</span>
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

          {/* Add Category Card */}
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
        </div>

        {/* Navigation Tabs: Inventory vs Stock History */}
        <div className="flex items-center gap-2 border-b border-stone-200">
          <button
            onClick={() => setActiveTab('inventory')}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
              activeTab === 'inventory'
                ? 'border-saffron text-saffron'
                : 'border-transparent text-stone-500 hover:text-peacock'
            }`}
          >
            Inventory ({visibleItems.length}/300)
          </button>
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
        </div>

        {/* TAB 1: INVENTORY LIST */}
        {activeTab === 'inventory' && (
          <div className="space-y-4">
            {/* Search & Reset Filter Bar */}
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
                  setShowLowStockOnly(false);
                }}
                className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  selectedCategory === 'All' && !showLowStockOnly
                    ? 'bg-peacock text-white shadow-xs'
                    : 'bg-sandalwood text-peacock border border-gold/50 hover:bg-gold/30'
                }`}
              >
                All ({visibleItems.length})
              </button>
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
                    ? 'Click "Add Item" at the top right to add Bhagavad-gita, Tulsi Malas, or other temple stock.'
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

        {/* TAB 2: ACTIVITY LOGS */}
        {activeTab === 'logs' && (
          <div className="space-y-3 text-left">
            {/* Activity Sub-Header Bar */}
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs sm:text-sm font-medium text-stone-600">
                Showing last {logs.length} activities
              </p>

              <button
                type="button"
                onClick={() => {}}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sandalwood hover:bg-gold/30 border border-gold/50 text-peacock text-xs font-semibold transition cursor-pointer"
                title="Download all activity logs (coming soon)"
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
                    const matchedItem = items.find((i) => i.id === log.itemId);
                    const rawCategory =
                      log.category || matchedItem?.category || 'Book';
                    const catLabel =
                      rawCategory === 'Books' ? 'Book' : rawCategory;

                    let actionText = log.reason;
                    if (log.reason === 'Initial Stock Added') {
                      actionText = `${catLabel} added`;
                    } else if (log.reason === 'Admin Edit') {
                      actionText = `${catLabel} quantity edited`;
                    } else if (log.reason === 'Item Deleted') {
                      actionText = `${catLabel} deleted`;
                    }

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
                            {actionText} by Admin ({log.updatedBy})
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

      {/* UPDATE SALES MODAL */}
      {salesItem && (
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
                  {salesItem.category}
                </p>
                <p className="font-bold text-stone-900 text-sm mt-0.5">
                  {salesItem.name}
                </p>
                <p className="text-xs text-stone-600 mt-1">
                  Current Stock:{' '}
                  <span className="font-bold text-peacock">
                    {salesItem.stock}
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
                  max={Number(salesItem.stock) || 0}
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
                  Number(salesCount) <= Number(salesItem.stock) && (
                    <p className="text-xs text-emerald-700 font-medium mt-1.5">
                      Remaining stock after deduction:{' '}
                      <span className="font-bold">
                        {Number(salesItem.stock) -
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-saffron hover:bg-saffronDark text-white text-sm font-semibold shadow cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  Confirm Sales
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT ITEM MODAL */}
      {isModalOpen && (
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
                    Author
                  </label>
                  <input
                    type="text"
                    value={formData.author}
                    onChange={(e) =>
                      setFormData({ ...formData, author: e.target.value })
                    }
                    placeholder="e.g. Srila Prabhupada"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-peacock uppercase mb-1">
                    Category
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        category: e.target.value,
                        subCategory: '',
                      })
                    }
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
                      Language
                    </label>
                    <select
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
                    </label>
                    <select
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
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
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
                    Low Alert
                  </label>
                  <input
                    type="number"
                    min="0"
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-saffron hover:bg-saffronDark text-white text-sm font-semibold shadow cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {editingItem ? 'Save Changes' : 'Add to Inventory'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MAIN ADD / EDIT CATEGORY POPUP */}
      {isCategoryModalOpen && (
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

              {/* Field 1: Category Name */}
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

              {/* Field 2 & 3: Non-editable Sub-Category field + Plus Sign Button */}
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
      {isSubCatModalOpen && (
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

              {/* Plus Button to Add More Sub-Categories */}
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

      {/* DELETE CATEGORY CONFIRMATION MODAL */}
      {categoryToDelete && (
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
      {itemToDelete && (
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
