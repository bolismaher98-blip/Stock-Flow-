/* =========================================
   reports.js - منطق صفحة التقارير (متصل بالـ Backend)
   الإحصائيات والمنتجات الناقصة جاية من السيرفر،
   وباقي الحسابات (الأقسام والشارتس) من قايمة المنتجات.
   ========================================= */

let products = [];

// ألوان الشارتس (لو الأقسام زادت بتتكرر الألوان)
const CHART_COLORS = ["#8b5cf6", "#a3e635", "#60a5fa", "#f472b6", "#fbbf24", "#34d399", "#fb923c"];

document.addEventListener("DOMContentLoaded", function () {
  loadReports();

  document.getElementById("printBtn").addEventListener("click", function () {
    window.print();
  });

  // زرار "Request" جوه جدول المنتجات الناقصة (Event Delegation)
  document.getElementById("lowStockTable").addEventListener("click", function (event) {
    const btn = event.target.closest("[data-restock-id]");
    if (!btn) return;
    requestRestock(btn.dataset.restockId, Number(btn.dataset.amount));
  });

  // زرار معالجة أول طلب في الطابور
  document.getElementById("processRestockBtn").addEventListener("click", processNextRestock);
});

/* ---------- 0) تحميل البيانات من السيرفر ---------- */
async function loadReports() {
  try {
    const [stats, allProducts, lowProducts, restockQueue] = await Promise.all([
      api.getStats(),
      api.getProducts(),
      api.getLowStock(),
      api.getRestockQueue()
    ]);

    products = allProducts;
    clearServerError();

    renderStats(stats);
    renderCategoryTable();
    renderLowStockReport(lowProducts);
    renderRestockQueue(restockQueue);
    renderCharts();
  } catch (error) {
    showServerError(error.message);
  }
}

/* ---------- 1) الإحصائيات (جاية من /api/stats) ---------- */
function renderStats(stats) {
  const priceSum = products.reduce(function (sum, p) { return sum + p.price; }, 0);

  // متوسط السعر (لو مفيش منتجات نتجنب القسمة على صفر)
  const avgPrice = products.length > 0 ? Math.round((priceSum / products.length) * 100) / 100 : 0;

  document.getElementById("rProducts").textContent = stats.totalProducts;
  document.getElementById("rUnits").textContent = Number(stats.totalQuantity).toLocaleString();
  document.getElementById("rValue").textContent = formatMoney(stats.totalValue);
  document.getElementById("rAvg").textContent = formatMoney(avgPrice);
  document.getElementById("rLow").textContent = stats.lowStock;
  document.getElementById("rOut").textContent = stats.outOfStock;
}

/* ---------- 2) ملخص الأقسام ---------- */
// بيرجّع مصفوفة: [{ name, count, units, value }, ...] مرتبة بالقيمة من الأعلى
function getCategoryTotals() {
  const map = {};

  products.forEach(function (p) {
    if (!map[p.category]) {
      map[p.category] = { name: p.category, count: 0, units: 0, value: 0 };
    }
    map[p.category].count += 1;
    map[p.category].units += p.quantity;
    map[p.category].value += p.price * p.quantity;
  });

  // Object.values بتحوّل الكائن لمصفوفة
  return Object.values(map).sort(function (a, b) { return b.value - a.value; });
}

function renderCategoryTable() {
  const tbody = document.getElementById("categoryTable");
  const categories = getCategoryTotals();

  if (categories.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-state">No products yet</td></tr>`;
    return;
  }

  const totalValue = categories.reduce(function (sum, c) { return sum + c.value; }, 0);
  const totalCount = categories.reduce(function (sum, c) { return sum + c.count; }, 0);
  const totalUnits = categories.reduce(function (sum, c) { return sum + c.units; }, 0);

  let rows = "";
  categories.forEach(function (c) {
    const share = totalValue > 0 ? Math.round((c.value / totalValue) * 100) : 0;
    rows += `
      <tr>
        <td><span class="category-pill">${escapeHtml(c.name)}</span></td>
        <td>${c.count}</td>
        <td>${c.units.toLocaleString()}</td>
        <td>${formatMoney(c.value)}</td>
        <td>
          <div class="share-wrap">
            <div class="share-bar"><div class="share-fill" style="width: ${share}%"></div></div>
            <span class="share-text">${share}%</span>
          </div>
        </td>
      </tr>`;
  });

  // صف الإجمالي
  rows += `
    <tr class="total-row">
      <td>Total</td>
      <td>${totalCount}</td>
      <td>${totalUnits.toLocaleString()}</td>
      <td>${formatMoney(totalValue)}</td>
      <td></td>
    </tr>`;

  tbody.innerHTML = rows;
}

/* ---------- 3) تقرير المنتجات الناقصة (جاي من /api/products/low-stock) ---------- */
function renderLowStockReport(lowFromServer) {
  const tbody = document.getElementById("lowStockTable");

  // الأحرج الأول: أقل نسبة (الكمية ÷ الحد الأدنى)
  const lowProducts = lowFromServer.slice().sort(function (a, b) {
    const ratioA = a.minStock > 0 ? a.quantity / a.minStock : 1;
    const ratioB = b.minStock > 0 ? b.quantity / b.minStock : 1;
    return ratioA - ratioB;
  });

  document.getElementById("lowCount").textContent =
    lowProducts.length + (lowProducts.length === 1 ? " product needs restocking" : " products need restocking");

  if (lowProducts.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty-state">All products are well stocked 🎉</td></tr>`;
    return;
  }

  let rows = "";
  lowProducts.forEach(function (p) {
    const status = getStatus(p);
    // الكمية المقترحة: نوصّل للحد الأقصى
    const reorder = Math.max(0, p.maxStock - p.quantity);

    rows += `
      <tr>
        <td>
          <div class="fw-semibold">${escapeHtml(p.name)}</div>
          <small class="cell-sub">${escapeHtml(p.id)} · ${escapeHtml(p.sku)}</small>
        </td>
        <td><span class="category-pill">${escapeHtml(p.category)}</span></td>
        <td class="fw-semibold">${p.quantity}</td>
        <td>${p.minStock}</td>
        <td>${p.maxStock}</td>
        <td class="reorder-qty">+${reorder}</td>
        <td><span class="badge-soft ${status.cls}">${status.label}</span></td>
        <td class="no-print">
          <button class="btn btn-sm btn-outline-secondary" data-restock-id="${escapeHtml(p.id)}"
                  data-amount="${reorder}" ${reorder === 0 ? "disabled" : ""}>
            <i class="bi bi-plus-circle"></i> Request
          </button>
        </td>
      </tr>`;
  });

  tbody.innerHTML = rows;
}

/* ---------- 3.5) طابور إعادة التخزين (Queue - FIFO) ---------- */
function renderRestockQueue(queue) {
  const tbody = document.getElementById("restockTable");

  document.getElementById("restockCount").textContent =
    queue.length + (queue.length === 1 ? " pending request" : " pending requests");
  document.getElementById("processRestockBtn").disabled = queue.length === 0;

  if (queue.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="empty-state">No pending restock requests</td></tr>`;
    return;
  }

  let rows = "";
  queue.forEach(function (r, index) {
    const time = new Date(r.requestedAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

    rows += `
      <tr>
        <td>${index === 0 ? '<span class="badge-soft badge-low">Next</span>' : "#" + (index + 1)}</td>
        <td>
          <div class="fw-semibold">${escapeHtml(r.productName)}</div>
          <small class="cell-sub">${escapeHtml(r.productId)}</small>
        </td>
        <td class="fw-semibold">+${r.amount}</td>
        <td>${formatDate(r.requestedAt)}<span class="time-sub">${time}</span></td>
      </tr>`;
  });

  tbody.innerHTML = rows;
}

// بيضيف طلب في آخر الطابور (Enqueue)
async function requestRestock(productId, amount) {
  try {
    await api.requestRestock(productId, amount);
    renderRestockQueue(await api.getRestockQueue());
  } catch (error) {
    alert(error.message);   // مثلاً: هيعدي الحد الأقصى
  }
}

// بينفّذ أول طلب في الطابور (Dequeue - الأول يدخل الأول يخرج)
async function processNextRestock() {
  try {
    await api.processRestock();
  } catch (error) {
    alert(error.message);
    return;
  }
  // الكميات اتغيرت، فنعيد تحميل الصفحة عشان كل الأرقام والشارتس تتحدث
  window.location.reload();
}

/* ---------- 4) الشارتس ---------- */
function renderCharts() {
  const boxes = document.querySelectorAll(".chart-box");

  // لو Chart.js ما اتحملش (مفيش نت)
  if (typeof Chart === "undefined") {
    boxes.forEach(function (box) {
      box.innerHTML = `<div class="empty-state">Chart.js failed to load. Check your internet connection.</div>`;
    });
    return;
  }

  // لو مفيش منتجات أصلاً
  if (products.length === 0) {
    boxes.forEach(function (box) {
      box.innerHTML = `<div class="empty-state">No data to display</div>`;
    });
    return;
  }

  Chart.defaults.color = "#9a9ab0";
  Chart.defaults.borderColor = "#25253a";

  drawValueChart();
  drawStatusChart();
  drawTopChart();
}

// شارت أعمدة: قيمة المخزون لكل قسم
function drawValueChart() {
  const categories = getCategoryTotals();

  new Chart(document.getElementById("valueChart"), {
    type: "bar",
    data: {
      labels: categories.map(function (c) { return c.name; }),
      datasets: [
        {
          label: "Stock Value",
          data: categories.map(function (c) { return c.value; }),
          backgroundColor: categories.map(function (c, i) { return CHART_COLORS[i % CHART_COLORS.length]; }),
          borderRadius: 8
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: {
          beginAtZero: true,
          // نكتب $ قدام الأرقام على المحور
          ticks: { callback: function (value) { return "$" + value.toLocaleString(); } }
        }
      }
    }
  });
}

// شارت دونات: حالة المخزون (In / Low / Out)
function drawStatusChart() {
  let inStock = 0;
  let low = 0;
  let out = 0;

  products.forEach(function (p) {
    if (p.quantity === 0) out++;
    else if (p.quantity <= p.minStock) low++;
    else inStock++;
  });

  new Chart(document.getElementById("statusChart"), {
    type: "doughnut",
    data: {
      labels: ["In Stock", "Low Stock", "Out of Stock"],
      datasets: [
        {
          data: [inStock, low, out],
          backgroundColor: ["#a3e635", "#fbbf24", "#f87171"],
          borderWidth: 0
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "65%",
      plugins: { legend: { position: "bottom" } }
    }
  });
}

// شارت أعمدة أفقية: أعلى 5 منتجات من حيث قيمة المخزون
function drawTopChart() {
  const top = products
    .map(function (p) { return { name: p.name, value: p.price * p.quantity }; })
    .sort(function (a, b) { return b.value - a.value; })
    .slice(0, 5);

  new Chart(document.getElementById("topChart"), {
    type: "bar",
    data: {
      labels: top.map(function (t) { return t.name; }),
      datasets: [
        {
          label: "Stock Value",
          data: top.map(function (t) { return t.value; }),
          backgroundColor: "#8b5cf6",
          borderRadius: 8
        }
      ]
    },
    options: {
      indexAxis: "y", // بيخلي الأعمدة أفقية
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          beginAtZero: true,
          ticks: { callback: function (value) { return "$" + value.toLocaleString(); } }
        }
      }
    }
  });
}