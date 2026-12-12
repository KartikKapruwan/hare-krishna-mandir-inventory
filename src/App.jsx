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
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp,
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
  X,
  Check,
} from 'lucide-react';
import { auth, db } from './firebase';

const CATEGORIES = [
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

  // Inventory & Logs State
  const [items, setItems] = useState([]);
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
    author: 'Srila Prabhupada',
    category: 'Books',
    language: 'Hindi',
    price: '',
    stock: '',
    lowStockThreshold: '5',
  });

  // Listen to Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Listen to Live Inventory & Logs when logged in
  useEffect(() => {
    if (!user) return;

    const itemsQuery = query(collection(db, 'items'), orderBy('name', 'asc'));
    const unsubItems = onSnapshot(itemsQuery, (snapshot) => {
      const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setItems(list);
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
      unsubLogs();
    };
  }, [user]);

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

  // Dynamic Category & Low-Stock Summary Stats
  const stats = useMemo(() => {
    const categoryStats = CATEGORIES.map((cat) => {
      const catItems = items.filter((i) => i.category === cat);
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

    const lowStockCount = items.filter(
      (i) => Number(i.stock) <= Number(i.lowStockThreshold ?? 5)
    ).length;

    return { categoryStats, lowStockCount };
  }, [items]);

  // Filtered Items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        item.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.author?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.language?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory =
        selectedCategory === 'All' || item.category === selectedCategory;
      const matchesLowStock =
        !showLowStockOnly ||
        Number(item.stock) <= Number(item.lowStockThreshold ?? 5);

      return matchesSearch && matchesCategory && matchesLowStock;
    });
  }, [items, searchTerm, selectedCategory, showLowStockOnly]);

  // Open Modal for New or Edit
  const openModal = (item = null) => {
    if (item) {
      setEditingItem(item);
      setFormData({
        name: item.name || '',
        author:
          item.author ?? (item.category === 'Books' ? 'Srila Prabhupada' : ''),
        category: item.category || 'Books',
        language: item.language || 'Hindi',
        price: item.price ?? '',
        stock: item.stock ?? '',
        lowStockThreshold: item.lowStockThreshold ?? '5',
      });
    } else {
      setEditingItem(null);
      setFormData({
        name: '',
        author: 'Srila Prabhupada',
        category: 'Books',
        language: 'Hindi',
        price: '',
        stock: '',
        lowStockThreshold: '5',
      });
    }
    setIsModalOpen(true);
  };

  // Save New or Edited Item
  const handleSaveItem = async (e) => {
    e.preventDefault();
    const cleanStock = Math.max(0, Number(formData.stock) || 0);
    const cleanPrice = Math.max(0, Number(formData.price) || 0);
    const cleanThreshold = Math.max(0, Number(formData.lowStockThreshold) || 0);
    const singularCategory =
      formData.category === 'Books' ? 'Book' : formData.category;

    const payload = {
      name: formData.name.trim(),
      author:
        formData.category === 'Books'
          ? formData.author.trim() || 'Srila Prabhupada'
          : '',
      category: formData.category,
      language: formData.category === 'Books' ? formData.language : 'N/A',
      price: cleanPrice,
      stock: cleanStock,
      lowStockThreshold: cleanThreshold,
      updatedAt: serverTimestamp(),
    };

    if (editingItem) {
      const diff = cleanStock - (Number(editingItem.stock) || 0);
      await updateDoc(doc(db, 'items', editingItem.id), payload);
      if (diff !== 0) {
        await addDoc(collection(db, 'stockLogs'), {
          itemId: editingItem.id,
          itemName: payload.name,
          category: payload.category,
          change: diff,
          reason: `${singularCategory} quantity edited`,
          updatedBy: user.email,
          timestamp: serverTimestamp(),
        });
      }
    } else {
      const docRef = await addDoc(collection(db, 'items'), payload);
      if (cleanStock > 0) {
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
    }

    setIsModalOpen(false);
  };

  // Delete Item (Ready for upcoming Edit screen update)
  const handleDeleteItem = async (item) => {
    if (!window.confirm(`Remove "${item.name}" from inventory permanently?`)) {
      return;
    }
    const singularCategory =
      item.category === 'Books' ? 'Book' : item.category || 'Item';

    await deleteDoc(doc(db, 'items', item.id));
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

  // Export CSV Backup
  const handleExportCSV = () => {
    const headers = [
      'Name',
      'Author',
      'Category',
      'Language',
      'Price (INR)',
      'Stock',
      'Low Stock Limit',
    ];
    const rows = items.map((i) => [
      `"${(i.name || '').replace(/"/g, '""')}"`,
      `"${(i.author || '').replace(/"/g, '""')}"`,
      `"${i.category || ''}"`,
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
              <button
                key={catStat.name}
                type="button"
                onClick={() => {
                  setActiveTab('inventory');
                  setSelectedCategory(isActiveFilter ? 'All' : catStat.name);
                }}
                className={`text-left border rounded-xl p-4 transition cursor-pointer ${
                  isActiveFilter
                    ? 'bg-sandalwood border-peacock ring-2 ring-peacock/20'
                    : 'bg-sandalwood/70 border-gold/40 hover:border-saffron'
                }`}
              >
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
                <p className="text-xs text-stone-500 mt-0.5">
                  {catStat.itemCount}{' '}
                  {isBookCat
                    ? catStat.itemCount === 1
                      ? 'title'
                      : 'titles'
                    : catStat.itemCount === 1
                    ? 'item'
                    : 'items'}
                </p>
              </button>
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

          {/* Add Category Card (UI placeholder — functionality coming later) */}
          <button
            type="button"
            onClick={() => {}}
            className="text-left bg-sandalwood/70 border border-dashed border-gold hover:border-saffron rounded-xl p-4 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-peacock/70 text-xs font-semibold uppercase">
              <span>Categories</span>
              <FolderPlus className="w-4 h-4 text-saffron shrink-0" />
            </div>
            <p className="text-lg font-bold text-peacock mt-1.5">
              + Add Category
            </p>
            <p className="text-xs text-stone-500 mt-0.5">
              {CATEGORIES.length} active categories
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
            Inventory ({items.length}/300)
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
                All ({items.length})
              </button>
            </div>

            {/* Empty State */}
            {filteredItems.length === 0 ? (
              <div className="bg-white border border-dashed border-gold rounded-2xl p-10 text-center">
                <BookOpen className="w-10 h-10 text-saffron mx-auto mb-2 opacity-80" />
                <h3 className="text-base font-bold text-peacock">
                  {items.length === 0
                    ? 'No books or items added yet'
                    : 'No matching items found'}
                </h3>
                <p className="text-sm text-stone-500 mt-1 max-w-md mx-auto">
                  {items.length === 0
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
                    item.category === 'Books'
                      ? item.author || 'Srila Prabhupada'
                      : item.author;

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

                        <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-stone-100">
                          <span className="text-xs font-medium text-stone-600">
                            Price:{' '}
                            <span className="font-semibold text-stone-800">
                              ₹{item.price || 0}
                            </span>
                          </span>

                          <button
                            onClick={() => openModal(item)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-peacock hover:text-saffron transition cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit
                          </button>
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
                          <span
                            className={`inline-block font-bold px-2.5 py-0.5 rounded-full text-xs ${
                              log.change > 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {log.change > 0 ? `+${log.change}` : log.change}
                          </span>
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

      {/* ADD / EDIT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-cream border-2 border-gold rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-left">
            <div className="bg-peacock text-white px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-bold text-base text-white">
                {editingItem ? 'Edit Inventory Item' : 'Add New Book or Item'}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-stone-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-peacock uppercase mb-1">
                  Item / Book Name *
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
                      setFormData({ ...formData, category: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:outline-none focus:border-saffron"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {formData.category === 'Books' && (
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
                    placeholder="25"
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
                    placeholder="250"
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
                    placeholder="5"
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
    </div>
  );
}
