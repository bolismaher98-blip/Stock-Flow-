/* =========================================
   products.js - منطق صفحة المنتجات (متصل بالـ Backend)
   عرض ← بحث/فلترة/ترتيب ← تفاصيل ← حذف ← Undo
   البحث والترتيب (Quick Sort / Merge Sort) بيتنفذوا في السيرفر (C++)
   ========================================= */

// نجيب العناصر من الصفحة مرة واحدة
const searchInput    = document.getElementById("searchInput");
const categoryFilter = document.getElementById("categoryFilter");
const sortSelect     = document.getElementById("sortSelect");
const tableBody      = document.getElementById("productsTable");
const resultsCount   = document.getElementById("resultsCount");

// عناصر اختيارية (لو ضفناها في الـ HTML بعدين بتشتغل لوحدها)
const algorithmSelect = document.getElementById("algorithmSelect"); // قيمها: quick | merge
const undoBtn         = document.getElementById("undoBtn");

// الخوارزمية الافتراضية لو مفيش قايمة اختيار في الصفحة
const DEFAULT_ALGORITHM = "merge";

// شكل الترتيب اللي في القايمة ← بيتحول لـ (by, order) للسيرفر
const SORT_OPTIONS = {
  "price-asc":  { by: "price",    order: "asc" },
  "price-desc": { by: "price",    order: "desc" },
  "qty-asc":    { by: "quantity", order: "asc" },
  "qty-desc":   { by: "quantity", order: "desc" },
  "name-asc":   { by: "name",     order: "asc" }
};

// كل المنتجات (بنستخدمها لقايمة الأقسام والتفاصيل)
let products = [];

// المنتج اللي المستخدم ضغط عليه حذف (بنحفظ الـ id لحد ما يأكد)
let productToDeleteId = null;

// عشان لو جه ردّين بترتيب غلط، نعرض الأحدث بس
let renderRequestId = 0;
let searchTimer = null;

document.addEventListener("DOMContentLoaded", function () {
  loadProducts();

  // البحث: ننتظر شوية بعد آخر حرف عشان منبعتش طلب مع كل ضغطة
  searchInput.addEventListener("input", function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderTable, 250);
  });
  categoryFilter.addEventListener("change", renderTable);
  sortSelect.addEventListener("change", renderTable);
  if (algorithmSelect) algorithmSelect.addEventListener("change", renderTable);

  // أزرار (عرض / حذف) جوه الجدول: Event Delegation
  tableBody.addEventListener("click", handleTableClick);

  document.getElementById("confirmDeleteBtn").addEventListener("click", confirmDelete);
  document.getElementById("resetBtn").addEventListener("click", resetSampleData);
  if (undoBtn) undoBtn.addEventListener("click", undoLast);
});

/* ---------- 0) تحميل المنتجات من السيرفر ---------- */
async function loadProducts() {
  try {
    products = await api.getProducts();
    clearServerError();
    fillCategories();
    await renderTable();
  } catch (error) {
    showServerError(error.message);
  }
}

/* ---------- 1) دوال مساعدة ---------- */

// بيحمي النص اللي هيتحط جوه attribute في HTML
function attr(text) {
  return escapeHtml(String(text)).replace(/"/g, "&quot;");
}

/* ---------- 2) ملء قايمة الأقسام ---------- */
function fillCategories() {
  const current = categoryFilter.value;

  // أقسام من غير تكرار، ومرتبة أبجدياً
  const categories = [];
  products.forEach(function (p) {
    if (!categories.includes(p.category)) categories.push(p.category);
  });
  categories.sort();

  let html = `<option value="all">All Categories</option>`;
  categories.forEach(function (c) {
    html += `<option value="${attr(c)}">${escapeHtml(c)}</option>`;
  });
  categoryFilter.innerHTML = html;

  // لو القسم المختار لسه موجود نرجّعه، وإلا نرجع لـ All
  categoryFilter.value = categories.includes(current) ? current : "all";
}

/* ---------- 3) بحث + فلترة + ترتيب (من السيرفر) ---------- */
async function getVisibleProducts() {
  const term = searchInput.value.trim();
  const category = categoryFilter.value;
  const sortChoice = SORT_OPTIONS[sortSelect.value];

  // فيه ترتيب مختار ← السيرفر بيبحث ويفلتر ويرتب بـ Quick/Merge Sort
  if (sortChoice) {
    const algorithm = algorithmSelect ? algorithmSelect.value : DEFAULT_ALGORITHM;
    return api.sortProducts(
      sortChoice.by,
      algorithm,
      sortChoice.order,
      term,
      category === "all" ? "" : category
    );
  }

  // من غير ترتيب ← بحث بس، والفلتر بالقسم هنا
  const list = await api.searchProducts(term);
  return category === "all"
    ? list
    : list.filter(function (p) { return p.category === category; });
}

/* ---------- 4) رسم الجدول ---------- */
async function renderTable() {
  const requestId = ++renderRequestId;

  let list;
  try {
    list = await getVisibleProducts();
  } catch (error) {
    showServerError(error.message);
    return;
  }

  // لو في طلب أحدث اتبعت بعد ده، نتجاهل الرد القديم
  if (requestId !== renderRequestId) return;
  clearServerError();

  resultsCount.textContent = list.length + (list.length === 1 ? " product" : " products");

  if (list.length === 0) {
    tableBody.innerHTML = `
      <tr><td colspan="6" class="empty-state">
        <i class="bi bi-search fs-3 d-block mb-2"></i>No products found
      </td></tr>`;
    return;
  }

  let rows = "";
  list.forEach(function (p) {
    const status = getStatus(p);
    rows += `
      <tr>
        <td>
          <div class="fw-semibold">${escapeHtml(p.name)}</div>
          <small class="cell-sub">${escapeHtml(p.id)} · ${escapeHtml(p.sku)}</small>
        </td>
        <td><span class="category-pill">${escapeHtml(p.category)}</span></td>
        <td>${formatMoney(p.price)}</td>
        <td>${p.quantity}</td>
        <td><span class="badge-soft ${status.cls}">${status.label}</span></td>
        <td class="text-end text-nowrap">
          <button class="action-btn" data-action="view" data-id="${attr(p.id)}" title="View details">
            <i class="bi bi-eye"></i>
          </button>
          <a class="action-btn" href="add-product.html?id=${encodeURIComponent(p.id)}" title="Edit">
            <i class="bi bi-pencil-square"></i>
          </a>
          <button class="action-btn action-danger" data-action="delete" data-id="${attr(p.id)}" title="Delete">
            <i class="bi bi-trash3"></i>
          </button>
        </td>
      </tr>`;
  });

  tableBody.innerHTML = rows;
}

/* ---------- 5) الضغط على أزرار الجدول ---------- */
function handleTableClick(event) {
  // closest: بتدور على أقرب زرار فيه data-action (حتى لو ضغطنا على الأيقونة)
  const btn = event.target.closest("[data-action]");
  if (!btn) return;

  const id = btn.dataset.id;
  if (btn.dataset.action === "view") showDetails(id);
  if (btn.dataset.action === "delete") askDelete(id);
}

/* ---------- 6) تفاصيل المنتج ---------- */
async function showDetails(id) {
  let p;
  try {
    p = await api.getProduct(id);   // أحدث نسخة من السيرفر
  } catch (error) {
    alert(error.message);
    return;
  }

  const status = getStatus(p);
  // نسبة الكمية من الحد الأقصى (بحد أقصى 100%)
  const percent = p.maxStock > 0 ? Math.min(100, Math.round((p.quantity / p.maxStock) * 100)) : 0;

  document.getElementById("detailsBody").innerHTML = `
    <div class="d-flex justify-content-between align-items-start mb-3">
      <div>
        <div class="detail-name">${escapeHtml(p.name)}</div>
        <small class="cell-sub">${escapeHtml(p.id)}</small>
      </div>
      <span class="badge-soft ${status.cls}">${status.label}</span>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-6"><div class="detail-label">SKU</div><div class="detail-value">${escapeHtml(p.sku)}</div></div>
      <div class="col-6"><div class="detail-label">Category</div><div class="detail-value">${escapeHtml(p.category)}</div></div>
      <div class="col-6"><div class="detail-label">Price</div><div class="detail-value">${formatMoney(p.price)}</div></div>
      <div class="col-6"><div class="detail-label">Stock Value</div><div class="detail-value">${formatMoney(p.price * p.quantity)}</div></div>
      <div class="col-4"><div class="detail-label">Quantity</div><div class="detail-value">${p.quantity}</div></div>
      <div class="col-4"><div class="detail-label">Min Stock</div><div class="detail-value">${p.minStock}</div></div>
      <div class="col-4"><div class="detail-label">Max Stock</div><div class="detail-value">${p.maxStock}</div></div>
    </div>

    <div class="d-flex justify-content-between mb-1">
      <span class="detail-label">Stock Level</span>
      <small class="cell-sub">${percent}% of max</small>
    </div>
    <div class="stock-bar"><div class="stock-bar-fill" style="width: ${percent}%"></div></div>
  `;

  // زرار Edit جوه النافذة
  document.getElementById("detailsEditBtn").href = "add-product.html?id=" + encodeURIComponent(p.id);

  bootstrap.Modal.getOrCreateInstance(document.getElementById("detailsModal")).show();
}

/* ---------- 7) الحذف ---------- */
function askDelete(id) {
  const p = products.find(function (item) { return item.id === id; });
  if (!p) return;

  productToDeleteId = id;
  document.getElementById("deleteName").textContent = p.name;
  bootstrap.Modal.getOrCreateInstance(document.getElementById("deleteModal")).show();
}

async function confirmDelete() {
  if (productToDeleteId === null) return;

  const id = productToDeleteId;
  productToDeleteId = null;

  try {
    await api.deleteProduct(id);
  } catch (error) {
    bootstrap.Modal.getInstance(document.getElementById("deleteModal")).hide();
    alert(error.message);
    return;
  }

  bootstrap.Modal.getInstance(document.getElementById("deleteModal")).hide();
  await loadProducts();
}

/* ---------- 8) Undo (بيرجّع آخر عملية من الـ Stack في السيرفر) ---------- */
async function undoLast() {
  try {
    await api.undo();
  } catch (error) {
    alert(error.message);   // مثلاً: Nothing to undo.
    return;
  }
  await loadProducts();
}

/* ---------- 9) رجوع للبيانات التجريبية ---------- */
async function resetSampleData() {
  if (!confirm("Reset all products and transactions to the sample data?")) return;

  try {
    await api.resetData();
  } catch (error) {
    alert(error.message);
    return;
  }
  await loadProducts();
}