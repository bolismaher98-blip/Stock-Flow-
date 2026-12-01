/* =========================================
   transactions.js - منطق صفحة العمليات (متصل بالـ Backend)
   1) عرض + بحث + فلترة + ترتيب
   2) تسجيل عملية جديدة (السيرفر بيحدّث كمية المنتج ويسجّل العملية)
   ========================================= */

const searchInput  = document.getElementById("searchInput");
const typeFilter   = document.getElementById("typeFilter");
const sortSelect   = document.getElementById("sortSelect");
const tableBody    = document.getElementById("transactionsTable");
const resultsCount = document.getElementById("resultsCount");

// عناصر النافذة (Modal)
const txModalEl = document.getElementById("txModal");
const txForm    = document.getElementById("txForm");
const txProduct = document.getElementById("txProduct");
const txType    = document.getElementById("txType");
const txQty     = document.getElementById("txQty");
const txNote    = document.getElementById("txNote");
const txHint    = document.getElementById("txHint");

let products = [];
let transactions = [];

document.addEventListener("DOMContentLoaded", function () {
  loadTransactions();

  searchInput.addEventListener("input", renderTable);
  typeFilter.addEventListener("change", renderTable);
  sortSelect.addEventListener("change", renderTable);

  // كل ما النافذة تتفتح نجهّزها من جديد
  txModalEl.addEventListener("show.bs.modal", prepareModal);

  txProduct.addEventListener("change", updateHint);
  txType.addEventListener("change", updateHint);
  txForm.addEventListener("submit", handleSubmit);

  // نشيل علامة الخطأ أول ما المستخدم يعدّل
  txProduct.addEventListener("change", function () { txProduct.classList.remove("is-invalid"); });
  txQty.addEventListener("input", function () { txQty.classList.remove("is-invalid"); });
});

/* ---------- 0) تحميل العمليات من السيرفر ---------- */
async function loadTransactions() {
  try {
    transactions = await api.getTransactions();
    clearServerError();
    renderStats();
    renderTable();
  } catch (error) {
    showServerError(error.message);
  }
}

/* ---------- 1) كروت الإحصائيات ---------- */
function renderStats() {
  let inUnits = 0;
  let outUnits = 0;

  transactions.forEach(function (t) {
    if (t.type === "in") inUnits += t.quantity;
    else outUnits += t.quantity;
  });

  const net = inUnits - outUnits;

  document.getElementById("statTotal").textContent = transactions.length;
  document.getElementById("statIn").textContent = inUnits.toLocaleString();
  document.getElementById("statOut").textContent = outUnits.toLocaleString();
  // علامة + قدام الرقم الموجب
  document.getElementById("statNet").textContent = (net > 0 ? "+" : "") + net.toLocaleString();
}

/* ---------- 2) بحث + فلترة + ترتيب ---------- */
function getVisibleTransactions() {
  const term = searchInput.value.trim().toLowerCase();
  const type = typeFilter.value;
  const sort = sortSelect.value;

  const list = transactions.filter(function (t) {
    const matchSearch =
      t.productName.toLowerCase().includes(term) ||
      t.productId.toLowerCase().includes(term) ||
      t.id.toLowerCase().includes(term) ||
      (t.note || "").toLowerCase().includes(term);
    const matchType = type === "all" || t.type === type;
    return matchSearch && matchType;
  });

  if (sort === "newest")   list.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  if (sort === "oldest")   list.sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
  if (sort === "qty-desc") list.sort(function (a, b) { return b.quantity - a.quantity; });
  if (sort === "qty-asc")  list.sort(function (a, b) { return a.quantity - b.quantity; });

  return list;
}

/* ---------- 3) رسم الجدول ---------- */
function renderTable() {
  const list = getVisibleTransactions();

  resultsCount.textContent = list.length + (list.length === 1 ? " transaction" : " transactions");

  if (list.length === 0) {
    tableBody.innerHTML = `
      <tr><td colspan="6" class="empty-state">
        <i class="bi bi-inbox fs-3 d-block mb-2"></i>No transactions found
      </td></tr>`;
    return;
  }

  let rows = "";
  list.forEach(function (t) {
    const isIn = t.type === "in";
    const time = new Date(t.date).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

    rows += `
      <tr>
        <td><small class="cell-sub">${escapeHtml(t.id)}</small></td>
        <td>
          <div class="fw-semibold">${escapeHtml(t.productName)}</div>
          <small class="cell-sub">${escapeHtml(t.productId)}</small>
        </td>
        <td>
          <span class="badge-soft ${isIn ? "badge-in" : "badge-out"}">
            <i class="bi ${isIn ? "bi-arrow-down-short" : "bi-arrow-up-short"}"></i>
            ${isIn ? "Incoming" : "Outgoing"}
          </span>
        </td>
        <td class="fw-semibold">${isIn ? "+" : "-"}${t.quantity}</td>
        <td>${formatDate(t.date)}<span class="time-sub">${time}</span></td>
        <td class="note-text">${escapeHtml(t.note || "-")}</td>
      </tr>`;
  });

  tableBody.innerHTML = rows;
}

/* ---------- 4) تجهيز النافذة ---------- */
async function prepareModal() {
  // نفضّي الحقول ونشيل الأخطاء
  txType.value = "in";
  txQty.value = "";
  txNote.value = "";
  txProduct.classList.remove("is-invalid");
  txQty.classList.remove("is-invalid");

  const oldAlert = txForm.querySelector(".alert");
  if (oldAlert) oldAlert.remove();

  // نجيب أحدث منتجات من السيرفر
  try {
    products = await api.getProducts();
    clearServerError();
  } catch (error) {
    products = [];
    showModalAlert(error.message);
  }

  if (products.length === 0) {
    txProduct.innerHTML = `<option value="">No products available</option>`;
  } else {
    let options = `<option value="">Select a product...</option>`;
    products.forEach(function (p) {
      options += `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.id)})</option>`;
    });
    txProduct.innerHTML = options;
  }

  updateHint();
}

// السطر اللي بيوضح الكمية الحالية للمنتج المختار
function updateHint() {
  const p = products.find(function (item) { return item.id === txProduct.value; });

  if (!p) {
    txHint.innerHTML = "";
    return;
  }

  txHint.innerHTML = `Current stock: <strong>${p.quantity}</strong> · Max: ${p.maxStock} · Min: ${p.minStock}`;
}

// رسالة خطأ جوه النافذة (للأخطاء اللي مش مربوطة بحقل)
function showModalAlert(message) {
  const oldAlert = txForm.querySelector(".alert");
  if (oldAlert) oldAlert.remove();

  const box = document.createElement("div");
  box.className = "alert alert-danger mx-3 mt-3 mb-0";
  box.textContent = message;
  txForm.querySelector(".modal-header").after(box);
}

/* ---------- 5) حفظ عملية جديدة ---------- */
async function handleSubmit(event) {
  event.preventDefault();

  const p = products.find(function (item) { return item.id === txProduct.value; });
  const type = txType.value;
  const qtyText = txQty.value;
  const qty = Number(qtyText);

  // Validation سريع في المتصفح (والسيرفر بيفحص تاني)
  let productError = "";
  let qtyError = "";

  if (!p) {
    productError = "Please select a product.";
  }

  if (qtyText === "") {
    qtyError = "Quantity is required.";
  } else if (!Number.isInteger(qty) || qty < 1) {
    qtyError = "Quantity must be a whole number (1 or more).";
  } else if (p && type === "out" && qty > p.quantity) {
    qtyError = "Not enough stock. Only " + p.quantity + " available.";
  } else if (p && type === "in" && p.quantity + qty > p.maxStock) {
    qtyError = "Exceeds max stock. You can add up to " + (p.maxStock - p.quantity) + " more.";
  }

  txProduct.classList.toggle("is-invalid", productError !== "");
  document.getElementById("err-txProduct").textContent = productError;
  txQty.classList.toggle("is-invalid", qtyError !== "");
  document.getElementById("err-txQty").textContent = qtyError;

  if (productError || qtyError) return;

  const submitBtn = txForm.querySelector("button[type='submit']");
  submitBtn.disabled = true;

  try {
    await api.addTransaction(p.id, type, qty, txNote.value.trim() || "Manual transaction");
  } catch (error) {
    submitBtn.disabled = false;

    // رفض من السيرفر: نظهر الرسالة على حقل الكمية (أو المنتج) لو نعرف نحددها
    if (/product/i.test(error.message)) {
      txProduct.classList.add("is-invalid");
      document.getElementById("err-txProduct").textContent = error.message;
    } else if (/stock|quantity|type/i.test(error.message)) {
      txQty.classList.add("is-invalid");
      document.getElementById("err-txQty").textContent = error.message;
    } else {
      showModalAlert(error.message);
    }
    return;
  }

  submitBtn.disabled = false;

  // نقفل النافذة ونحدّث الصفحة
  bootstrap.Modal.getInstance(txModalEl).hide();
  await loadTransactions();
}