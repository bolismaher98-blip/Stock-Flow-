/* =========================================
   main.js - الكود المشترك بين كل الصفحات
   1) البيانات (localStorage + Sample Data)  [مؤقت لحد ما نربط باقي الصفحات]
   1.5) الاتصال بالسيرفر (Backend API)
   2) دوال مساعدة
   3) رسم الـ Sidebar والـ Topbar
   ========================================= */

/* ---------- 1) البيانات ---------- */

// أسماء المفاتيح اللي بنحفظ بيها في localStorage
const PRODUCTS_KEY = "stockflow_products";
const TRANSACTIONS_KEY = "stockflow_transactions";

// بيرجّع تاريخ من n يوم فاتوا (عشان نعمل بيانات تجريبية لآخر أسبوع)
function daysAgo(n, hour) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

// بيانات تجريبية للمنتجات
function sampleProducts() {
  return [
    { id: "P-1001", name: "Wireless Mouse",      sku: "WM-001", category: "Electronics", price: 25,  quantity: 120, minStock: 30, maxStock: 300 },
    { id: "P-1002", name: "Mechanical Keyboard", sku: "MK-002", category: "Electronics", price: 85,  quantity: 18,  minStock: 25, maxStock: 150 },
    { id: "P-1003", name: "27 Inch Monitor",     sku: "MN-003", category: "Electronics", price: 220, quantity: 45,  minStock: 15, maxStock: 100 },
    { id: "P-1004", name: "Office Chair",        sku: "OC-004", category: "Furniture",   price: 140, quantity: 12,  minStock: 15, maxStock: 80 },
    { id: "P-1005", name: "Standing Desk",       sku: "SD-005", category: "Furniture",   price: 310, quantity: 30,  minStock: 10, maxStock: 60 },
    { id: "P-1006", name: "A4 Paper Box",        sku: "AP-006", category: "Stationery",  price: 12,  quantity: 400, minStock: 100, maxStock: 800 },
    { id: "P-1007", name: "Ballpoint Pens Pack", sku: "BP-007", category: "Stationery",  price: 5,   quantity: 8,   minStock: 50, maxStock: 500 },
    { id: "P-1008", name: "USB-C Cable",         sku: "UC-008", category: "Accessories", price: 9,   quantity: 260, minStock: 80, maxStock: 600 },
    { id: "P-1009", name: "Laptop Stand",        sku: "LS-009", category: "Accessories", price: 35,  quantity: 70,  minStock: 20, maxStock: 150 },
    { id: "P-1010", name: "HD Webcam",           sku: "WC-010", category: "Electronics", price: 55,  quantity: 22,  minStock: 20, maxStock: 120 },
    { id: "P-1011", name: "Notebook A5",         sku: "NB-011", category: "Stationery",  price: 4,   quantity: 15,  minStock: 40, maxStock: 400 },
    { id: "P-1012", name: "Desk Lamp",           sku: "DL-012", category: "Furniture",   price: 28,  quantity: 64,  minStock: 20, maxStock: 120 }
  ];
}

// بيانات تجريبية للعمليات (in = دخول مخزون، out = خروج مخزون)
function sampleTransactions() {
  return [
    { id: "T-5001", productId: "P-1006", productName: "A4 Paper Box",        type: "in",  quantity: 150, date: daysAgo(0, 11), note: "Supplier delivery" },
    { id: "T-5002", productId: "P-1001", productName: "Wireless Mouse",      type: "out", quantity: 20,  date: daysAgo(0, 9),  note: "Customer order" },
    { id: "T-5003", productId: "P-1002", productName: "Mechanical Keyboard", type: "out", quantity: 12,  date: daysAgo(1, 15), note: "Customer order" },
    { id: "T-5004", productId: "P-1008", productName: "USB-C Cable",         type: "in",  quantity: 100, date: daysAgo(1, 10), note: "Supplier delivery" },
    { id: "T-5005", productId: "P-1004", productName: "Office Chair",        type: "out", quantity: 5,   date: daysAgo(2, 14), note: "Customer order" },
    { id: "T-5006", productId: "P-1003", productName: "27 Inch Monitor",     type: "in",  quantity: 20,  date: daysAgo(3, 12), note: "Supplier delivery" },
    { id: "T-5007", productId: "P-1007", productName: "Ballpoint Pens Pack", type: "out", quantity: 40,  date: daysAgo(3, 9),  note: "Office use" },
    { id: "T-5008", productId: "P-1009", productName: "Laptop Stand",        type: "in",  quantity: 30,  date: daysAgo(4, 16), note: "Supplier delivery" },
    { id: "T-5009", productId: "P-1011", productName: "Notebook A5",         type: "out", quantity: 25,  date: daysAgo(5, 11), note: "Customer order" },
    { id: "T-5010", productId: "P-1005", productName: "Standing Desk",       type: "in",  quantity: 10,  date: daysAgo(5, 10), note: "Supplier delivery" },
    { id: "T-5011", productId: "P-1012", productName: "Desk Lamp",           type: "out", quantity: 8,   date: daysAgo(6, 13), note: "Customer order" },
    { id: "T-5012", productId: "P-1010", productName: "HD Webcam",           type: "in",  quantity: 15,  date: daysAgo(6, 9),  note: "Supplier delivery" }
  ];
}

// دوال القراءة والحفظ (هنستخدمها في كل الصفحات)
function getProducts() {
  return JSON.parse(localStorage.getItem(PRODUCTS_KEY)) || [];
}

function saveProducts(products) {
  localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products));
}

function getTransactions() {
  return JSON.parse(localStorage.getItem(TRANSACTIONS_KEY)) || [];
}

function saveTransactions(transactions) {
  localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(transactions));
}

// أول مرة بس: لو مفيش بيانات محفوظة، نحط البيانات التجريبية
function seedDataIfEmpty() {
  if (localStorage.getItem(PRODUCTS_KEY) === null) {
    saveProducts(sampleProducts());
  }
  if (localStorage.getItem(TRANSACTIONS_KEY) === null) {
    saveTransactions(sampleTransactions());
  }
}

/* ---------- 1.5) الاتصال بالسيرفر (Backend API) ---------- */

const API_BASE = "http://localhost:8080/api";

// دالة عامة: بتبعت الطلب وبترجّع JSON، ولو السيرفر رد بخطأ بترمي Error برسالته
async function apiRequest(path, method = "GET", body = null) {
  const options = { method: method, headers: {} };
  if (body !== null) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(API_BASE + path, options);
  } catch (e) {
    throw new Error("Cannot reach the server. Make sure the backend is running on port 8080.");
  }

  let data = null;
  try { data = await response.json(); } catch (e) { /* رد فاضي */ }

  if (!response.ok) {
    throw new Error((data && data.error) || "Request failed (" + response.status + ")");
  }
  return data;
}

// رسالة خطأ ظاهرة فوق الصفحة (بتتشال لما الاتصال يرجع)
function showServerError(message) {
  let box = document.getElementById("serverError");
  if (!box) {
    box = document.createElement("div");
    box.id = "serverError";
    box.className = "alert alert-danger m-3";
    document.body.prepend(box);
  }
  box.textContent = message;
}

function clearServerError() {
  const box = document.getElementById("serverError");
  if (box) box.remove();
}

// دوال الـ API (كلها بترجّع Promise)
const api = {
  // قراءة
  getStats:        () => apiRequest("/stats"),
  getProducts:     () => apiRequest("/products"),
  getProduct:      (id) => apiRequest("/products/" + encodeURIComponent(id)),
  getLowStock:     () => apiRequest("/products/low-stock"),
  getTransactions: () => apiRequest("/transactions"),
  getHistory:      () => apiRequest("/history"),

  // بحث وترتيب (by = name|price|quantity ، algorithm = quick|merge ، order = asc|desc)
  searchProducts:  (q) => apiRequest("/products/search?q=" + encodeURIComponent(q || "")),
  sortProducts:    (by, algorithm, order, q, category) => {
    const params = new URLSearchParams({
      by: by,
      algorithm: algorithm,
      order: order,
      q: q || "",
      category: category || ""
    });
    return apiRequest("/products/sort?" + params.toString());
  },

  // إضافة / تعديل / حذف
  addProduct:      (product) => apiRequest("/products", "POST", product),
  updateProduct:   (id, product) => apiRequest("/products/" + encodeURIComponent(id), "PUT", product),
  deleteProduct:   (id) => apiRequest("/products/" + encodeURIComponent(id), "DELETE"),

  // تسجيل عملية مخزون (type = in | out)
  addTransaction:  (productId, type, quantity, note) =>
    apiRequest("/transactions", "POST", { productId: productId, type: type, quantity: quantity, note: note || "" }),

  // طابور إعادة التخزين (Queue - FIFO)
  getRestockQueue: () => apiRequest("/restock"),
  requestRestock:  (productId, amount) => apiRequest("/restock", "POST", { productId: productId, amount: amount }),
  processRestock:  () => apiRequest("/restock/process", "POST"),

  // Undo ورجوع للبيانات التجريبية
  undo:            () => apiRequest("/undo", "POST"),
  resetData:       () => apiRequest("/reset", "POST")
};

/* ---------- 2) دوال مساعدة ---------- */

// بيحوّل رقم لسعر. لو عايز عملة تانية (EGP مثلاً) غيرها هنا بس
function formatMoney(n) {
  return "$" + Number(n).toLocaleString("en-US");
}

// بيحوّل التاريخ لشكل مقروء مثل: Nov 29, 2026
function formatDate(iso) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

// حماية: بيمنع أي نص من إنه يتحول لكود HTML
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// حالة المنتج (بتستخدمها صفحة Products وصفحة Reports)
function getStatus(p) {
  if (p.quantity === 0) return { label: "Out of Stock", cls: "badge-empty" };
  if (p.quantity <= p.minStock) return { label: "Low Stock", cls: "badge-low" };
  return { label: "In Stock", cls: "badge-ok" };
}

// بيطلّع id جديد: أكبر رقم موجود + 1
// مثال: nextId("P-", products, 1001) ← "P-1013"
function nextId(prefix, list, start) {
  let max = start - 1;
  list.forEach(function (item) {
    const n = parseInt(item.id.replace(prefix, ""), 10);
    if (!isNaN(n) && n > max) max = n;
  });
  return prefix + (max + 1);
}

/* ---------- 3) الـ Sidebar والـ Topbar ---------- */

// الصفحات اللي هتظهر في القايمة
const NAV_ITEMS = [
  { page: "index",        href: "index.html",        icon: "bi-grid-1x2-fill",       label: "Dashboard" },
  { page: "products",     href: "products.html",     icon: "bi-boxes",               label: "Products" },
  { page: "add-product",  href: "add-product.html",  icon: "bi-plus-circle-fill",    label: "Add Product" },
  { page: "transactions", href: "transactions.html", icon: "bi-arrow-left-right",    label: "Transactions" },
  { page: "reports",      href: "reports.html",      icon: "bi-bar-chart-line-fill", label: "Reports" }
];

function renderSidebar() {
  const root = document.getElementById("sidebar-root");
  if (!root) return;

  // الصفحة الحالية جاية من data-page في الـ body
  const currentPage = document.body.dataset.page;

  let links = "";
  NAV_ITEMS.forEach(function (item) {
    const activeClass = item.page === currentPage ? "active" : "";
    links += `
      <a href="${item.href}" class="nav-link-item ${activeClass}">
        <i class="bi ${item.icon}"></i> ${item.label}
      </a>`;
  });

  root.className = "app-sidebar";
  root.innerHTML = `
    <div class="sidebar-brand">
      <div class="brand-icon"><i class="bi bi-box-seam-fill"></i></div>
      <div>
        <div class="brand-name">Stock<span>Flow</span></div>
        <div class="brand-sub">Inventory System</div>
      </div>
    </div>

    <nav>
      <span class="nav-label">Menu</span>
      ${links}
    </nav>

    <div class="sidebar-footer">
      <i class="bi bi-database"></i>
      <div>
        <strong>Server Mode</strong>
        <small>Data saved in SQLite database</small>
      </div>
    </div>
  `;

  // الخلفية الغامقة (overlay) للموبايل
  const overlay = document.createElement("div");
  overlay.className = "sidebar-overlay";
  overlay.id = "sidebarOverlay";
  document.body.appendChild(overlay);
}

function renderTopbar() {
  const root = document.getElementById("topbar-root");
  if (!root) return;

  const title = document.body.dataset.title || "Stock Flow";
  const subtitle = document.body.dataset.subtitle || "";

  root.className = "app-topbar";
  root.innerHTML = `
    <div class="d-flex align-items-center gap-3">
      <button class="sidebar-toggle" id="sidebarToggle" aria-label="Toggle menu">
        <i class="bi bi-list"></i>
      </button>
      <div>
        <h1 class="topbar-title">${title}</h1>
        <p class="topbar-subtitle">${subtitle}</p>
      </div>
    </div>

    <div class="topbar-right">
      <a href="add-product.html" class="btn btn-lime topbar-add-btn">
        <i class="bi bi-plus-lg"></i> <span>Add Product</span>
      </a>
      <div class="avatar">A</div>
    </div>
  `;
}

// فتح وقفل الـ Sidebar في الموبايل
function setupSidebarToggle() {
  const toggleBtn = document.getElementById("sidebarToggle");
  const sidebar = document.getElementById("sidebar-root");
  const overlay = document.getElementById("sidebarOverlay");
  if (!toggleBtn || !sidebar || !overlay) return;

  function toggle() {
    sidebar.classList.toggle("open");
    overlay.classList.toggle("show");
  }

  toggleBtn.addEventListener("click", toggle);
  overlay.addEventListener("click", toggle);
}

/* ---------- التشغيل ---------- */

// البيانات لازم تتجهز فوراً قبل أي ملف تاني
seedDataIfEmpty();

// الرسم بعد ما الصفحة تتحمّل
document.addEventListener("DOMContentLoaded", function () {
  renderSidebar();
  renderTopbar();
  setupSidebarToggle();
});
/* ---------- تحديث الصفحة لما نرجع بزرار Back ---------- */
// persisted = الصفحة جاية من كاش المتصفح (بيانات ممكن تكون قديمة)
window.addEventListener("pageshow", function (event) {
  if (event.persisted) {
    window.location.reload();
  }
});