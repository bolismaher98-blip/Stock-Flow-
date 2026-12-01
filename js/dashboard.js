/* =========================================
   Stock Flow - Dashboard (متصل بالـ Backend)
   1. Statistics
   2. Recent Transactions
   3. Low Stock Products
   4. Stock Analytics
   5. Stock by Category
   ========================================= */

document.addEventListener("DOMContentLoaded", function () {
    renderDashboard();
});

// تشغيل كل أجزاء Dashboard (البيانات جاية من السيرفر)
async function renderDashboard() {
    try {
        const [stats, products, lowProducts, transactions] = await Promise.all([
            api.getStats(),
            api.getProducts(),
            api.getLowStock(),
            api.getTransactions()
        ]);

        clearServerError();
        renderStatistics(stats);
        renderRecentTransactions(transactions, products);
        renderLowStock(lowProducts);
        renderMovementChart(transactions);
        renderCategoryChart(products);
    } catch (error) {
        showServerError(error.message);
    }
}

/* =========================================
   1. STATISTICS (الأرقام جاية جاهزة من /api/stats)
   ========================================= */

function renderStatistics(stats) {
    document.getElementById("statProducts").textContent =
        Number(stats.totalProducts).toLocaleString();

    document.getElementById("statQuantity").textContent =
        Number(stats.totalQuantity).toLocaleString();

    document.getElementById("statLow").textContent =
        Number(stats.lowStock).toLocaleString();

    document.getElementById("statValue").textContent =
        formatMoney(stats.totalValue);
}

/* =========================================
   2. RECENT TRANSACTIONS
   ========================================= */

function renderRecentTransactions(transactions, products) {

    const tbody = document.getElementById("recentTransactions");

    if (!transactions || transactions.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="4" class="text-center py-4">
                    No transactions available
                </td>
            </tr>
        `;
        return;
    }

    const recent = [...transactions]
        .sort(function (a, b) {
            return new Date(b.date) - new Date(a.date);
        })
        .slice(0, 5);

    let rows = "";

    recent.forEach(function (transaction) {

        const product = products.find(function (p) {
            return p.id === transaction.productId;
        });

        const productName =
            transaction.productName ||
            (product ? product.name : "Unknown Product");

        const isIncoming = transaction.type === "in";

        const typeBadge = isIncoming
            ? `<span class="badge bg-success">Stock In</span>`
            : `<span class="badge bg-danger">Stock Out</span>`;

        rows += `
            <tr>
                <td class="fw-semibold">
                    ${escapeHtml(productName)}
                </td>

                <td>${typeBadge}</td>

                <td>${Number(transaction.quantity)}</td>

                <td>${formatDate(transaction.date)}</td>
            </tr>
        `;
    });

    tbody.innerHTML = rows;
}

/* =========================================
   3. LOW STOCK ALERT (القايمة جاية من /api/products/low-stock)
   ========================================= */

function renderLowStock(products) {

    const container = document.getElementById("lowStockList");

    const lowProducts = products.filter(function (product) {
        return Number(product.quantity) <= Number(product.minStock);
    });

    if (lowProducts.length === 0) {
        container.innerHTML = `
            <div class="text-center py-4">
                <i class="bi bi-check-circle-fill text-success fs-3"></i>
                <p class="mt-2 mb-0">All products have sufficient stock</p>
            </div>
        `;
        return;
    }

    let html = "";

    lowProducts.slice(0, 5).forEach(function (product) {

        const isEmpty = Number(product.quantity) === 0;

        html += `
            <div class="d-flex justify-content-between align-items-center p-3 border-bottom">

                <div>
                    <div class="fw-semibold">
                        ${escapeHtml(product.name)}
                    </div>

                    <small class="text-secondary">
                        ${escapeHtml(product.category)}
                    </small>
                </div>

                <div class="text-end">
                    <div class="${isEmpty ? "text-danger" : "text-warning"} fw-bold">
                        ${Number(product.quantity)} left
                    </div>

                    <small class="text-secondary">
                        Min: ${Number(product.minStock)}
                    </small>
                </div>

            </div>
        `;
    });

    container.innerHTML = html;
}

/* =========================================
   4. STOCK MOVEMENT CHART
   ========================================= */

let movementChartInstance = null;

function renderMovementChart(transactions) {

    const canvas = document.getElementById("movementChart");

    if (!canvas || typeof Chart === "undefined") return;

    const labels = [];
    const incoming = [];
    const outgoing = [];

    // آخر 7 أيام
    for (let i = 6; i >= 0; i--) {

        const date = new Date();
        date.setDate(date.getDate() - i);

        const key = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");

        labels.push(date.toLocaleDateString("en-US", {
            weekday: "short"
        }));

        const dailyTransactions = transactions.filter(function (t) {
            const d = new Date(t.date);

            const transactionKey = [
                d.getFullYear(),
                String(d.getMonth() + 1).padStart(2, "0"),
                String(d.getDate()).padStart(2, "0")
            ].join("-");

            return transactionKey === key;
        });

        const inTotal = dailyTransactions
            .filter(t => t.type === "in")
            .reduce((sum, t) => sum + Number(t.quantity), 0);

        const outTotal = dailyTransactions
            .filter(t => t.type === "out")
            .reduce((sum, t) => sum + Number(t.quantity), 0);

        incoming.push(inTotal);
        outgoing.push(outTotal);
    }

    if (movementChartInstance) {
        movementChartInstance.destroy();
    }

    movementChartInstance = new Chart(canvas, {
        type: "line",

        data: {
            labels: labels,

            datasets: [
                {
                    label: "Stock In",
                    data: incoming,
                    borderColor: "#cbfe1c",
                    backgroundColor: "rgba(203,254,28,0.12)",
                    tension: 0.4,
                    fill: true
                },
                {
                    label: "Stock Out",
                    data: outgoing,
                    borderColor: "#9711fa",
                    backgroundColor: "rgba(151,17,250,0.10)",
                    tension: 0.4,
                    fill: true
                }
            ]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    labels: {
                        color: "#ffffff"
                    }
                }
            },

            scales: {
                x: {
                    ticks: { color: "#aaaaaa" },
                    grid: { display: false }
                },

                y: {
                    beginAtZero: true,
                    ticks: { color: "#aaaaaa" },
                    grid: { color: "rgba(255,255,255,0.08)" }
                }
            }
        }
    });
}

/* =========================================
   5. STOCK BY CATEGORY
   ========================================= */

let categoryChartInstance = null;

function renderCategoryChart(products) {

    const canvas = document.getElementById("categoryChart");

    if (!canvas || typeof Chart === "undefined") return;

    const categories = {};

    products.forEach(function (product) {

        const category = product.category || "Other";

        categories[category] =
            (categories[category] || 0) +
            Number(product.quantity || 0);
    });

    if (categoryChartInstance) {
        categoryChartInstance.destroy();
    }

    categoryChartInstance = new Chart(canvas, {

        type: "doughnut",

        data: {
            labels: Object.keys(categories),

            datasets: [{
                data: Object.values(categories),

                backgroundColor: [
                    "#9711fa",
                    "#cbfe1c",
                    "#3b82f6",
                    "#ef4444",
                    "#f59e0b",
                    "#14b8a6"
                ],

                borderWidth: 0
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    position: "bottom",

                    labels: {
                        color: "#ffffff",
                        padding: 15
                    }
                }
            }
        }
    });
}