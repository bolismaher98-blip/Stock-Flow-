#include "InventoryManager.h"
#include <algorithm>
#include <cctype>

namespace {

    std::string trim(const std::string& s) {
        size_t a = s.find_first_not_of(" \t\r\n");
        if (a == std::string::npos) return "";
        size_t b = s.find_last_not_of(" \t\r\n");
        return s.substr(a, b - a + 1);
    }

    std::string lower(std::string s) {
        std::transform(s.begin(), s.end(), s.begin(),
            [](unsigned char c) { return (char)std::tolower(c); });
        return s;
    }

    std::string upper(std::string s) {
        std::transform(s.begin(), s.end(), s.begin(),
            [](unsigned char c) { return (char)std::toupper(c); });
        return s;
    }

    bool contains(const std::string& text, const std::string& term) {
        return lower(text).find(lower(term)) != std::string::npos;
    }

    bool validIdChars(const std::string& id) {
        if (id.empty()) return false;
        for (unsigned char c : id)
            if (!std::isalnum(c) && c != '-') return false;
        return true;
    }

    Status err(int code, const std::string& msg) {
        Status s;
        s.code = code;
        s.message = msg;
        return s;
    }

} // namespace

/* ================= التهيئة ================= */

InventoryManager::InventoryManager(Database& db) : db_(db) {
    loadFromDatabase();
    recomputeTxNum();
}

void InventoryManager::loadFromDatabase() {
    products_.clear();
    for (const Product& p : db_.loadAll()) products_.pushBack(p);
}

void InventoryManager::recomputeTxNum() {
    nextTxNum_ = 5001;
    for (const Transaction& t : db_.loadTransactions()) {
        if (t.id.size() > 2) {
            try {
                int n = std::stoi(t.id.substr(2));
                if (n >= nextTxNum_) nextTxNum_ = n + 1;
            }
            catch (...) {}
        }
    }
}

/* ================= دوال مساعدة ================= */

Product* InventoryManager::findById(const std::string& id) {
    return products_.find([&](const Product& x) { return x.id == id; });
}

Transaction InventoryManager::recordTx(const Product& p, const std::string& type, int qty,
    const std::string& note) {
    Transaction t;
    t.id = "T-" + std::to_string(nextTxNum_++);
    t.productId = p.id;
    t.productName = p.name;
    t.type = type;
    t.quantity = qty;
    t.date = nowIso();
    t.note = note;
    db_.insertTransaction(t);
    return t;
}

void InventoryManager::pushHistory(const std::string& type, const Product& before,
    const Product& after, const std::string& txId) {
    Operation op;
    op.type = type;
    op.before = before;
    op.after = after;
    op.time = nowIso();
    op.txId = txId;
    history_.push(op);
}

void InventoryManager::normalize(Product& p) {
    p.id = trim(p.id);
    p.name = trim(p.name);
    p.sku = upper(trim(p.sku));
    p.category = trim(p.category);
}

Status InventoryManager::validate(const Product& p, bool requireId) {
    if (requireId && !validIdChars(p.id))
        return err(400, "Product ID is required (letters, numbers, dashes only).");
    if (p.name.size() < 2) return err(400, "Name must be at least 2 characters.");
    if (p.sku.empty()) return err(400, "SKU is required.");
    if (p.category.empty()) return err(400, "Category is required.");
    if (p.price < 0) return err(400, "Price must be 0 or more.");
    if (p.quantity < 0) return err(400, "Quantity must be a whole number (0 or more).");
    if (p.minStock < 0) return err(400, "Minimum stock must be a whole number (0 or more).");
    if (p.maxStock < 1) return err(400, "Maximum stock must be a whole number (1 or more).");
    if (p.maxStock <= p.minStock) return err(400, "Maximum must be greater than minimum.");
    if (p.quantity > p.maxStock) return err(400, "Quantity can't be more than the maximum stock.");
    return Status{};
}

bool InventoryManager::matchesSearch(const Product& p, const std::string& term) {
    return term.empty() || contains(p.name, term) || contains(p.id, term) ||
        contains(p.sku, term) || contains(p.category, term);
}

/* ================= المنتجات ================= */

std::vector<Product> InventoryManager::getAll() {
    std::lock_guard<std::mutex> lock(mtx_);
    return products_.toVector();
}

Status InventoryManager::getById(const std::string& id, Product& out) {
    std::lock_guard<std::mutex> lock(mtx_);
    Product* p = findById(id);
    if (!p) return err(404, "Product not found.");
    out = *p;
    return Status{};
}

Status InventoryManager::addProduct(Product p, Product& out) {
    std::lock_guard<std::mutex> lock(mtx_);
    normalize(p);
    Status v = validate(p, true);
    if (!v.ok()) return v;

    if (products_.find([&](const Product& x) { return lower(x.id) == lower(p.id); }))
        return err(409, "This Product ID already exists.");
    if (products_.find([&](const Product& x) { return x.sku == p.sku; }))
        return err(409, "This SKU already exists.");

    p.lastUpdated = nowIso();
    if (!db_.insert(p)) return err(500, "Could not save to database.");
    products_.pushBack(p);

    std::string txId;
    if (p.quantity > 0) txId = recordTx(p, "in", p.quantity, "Initial stock").id;
    pushHistory("add", Product{}, p, txId);

    out = p;
    return Status{};
}

Status InventoryManager::updateProduct(const std::string& id, Product p, Product& out) {
    std::lock_guard<std::mutex> lock(mtx_);

    Product* current = findById(id);
    if (!current) return err(404, "Product not found.");

    p.id = id;
    normalize(p);
    Status v = validate(p, false);
    if (!v.ok()) return v;

    if (products_.find([&](const Product& x) { return x.sku == p.sku && x.id != id; }))
        return err(409, "This SKU already exists.");

    Product before = *current;  // نسخة قبل التعديل (للـ Undo)
    p.lastUpdated = nowIso();
    if (!db_.update(p)) return err(500, "Could not save to database.");
    *current = p;

    if (p.name != before.name) db_.renameProductInTransactions(id, p.name);

    std::string txId;
    int diff = p.quantity - before.quantity;
    if (diff != 0)
        txId = recordTx(p, diff > 0 ? "in" : "out", diff > 0 ? diff : -diff, "Manual adjustment").id;

    pushHistory("update", before, p, txId);
    out = p;
    return Status{};
}

Status InventoryManager::deleteProduct(const std::string& id) {
    std::lock_guard<std::mutex> lock(mtx_);

    Product* current = findById(id);
    if (!current) return err(404, "Product not found.");

    Product before = *current;  // نسخة قبل الحذف (للـ Undo)
    if (!db_.remove(id)) return err(500, "Could not delete from database.");
    products_.removeIf([&](const Product& x) { return x.id == id; });

    pushHistory("delete", before, Product{}, "");
    return Status{};
}

/* ================= الداشبورد والبحث والترتيب ================= */

Stats InventoryManager::getStats() {
    std::lock_guard<std::mutex> lock(mtx_);
    Stats s;
    for (auto* n = products_.head(); n != nullptr; n = n->next) {
        const Product& p = n->data;
        ++s.totalProducts;
        s.totalQuantity += p.quantity;
        s.totalValue += p.price * p.quantity;
        if (p.quantity <= p.minStock) ++s.lowStock;
        if (p.quantity == 0) ++s.outOfStock;
    }
    return s;
}

std::vector<Product> InventoryManager::getLowStock() {
    std::lock_guard<std::mutex> lock(mtx_);
    std::vector<Product> out;
    for (auto* n = products_.head(); n != nullptr; n = n->next)
        if (n->data.quantity <= n->data.minStock) out.push_back(n->data);
    return out;
}

std::vector<Product> InventoryManager::search(const std::string& rawTerm) {
    std::lock_guard<std::mutex> lock(mtx_);
    std::string term = trim(rawTerm);
    std::vector<Product> out;
    for (auto* n = products_.head(); n != nullptr; n = n->next)
        if (matchesSearch(n->data, term)) out.push_back(n->data);
    return out;
}

Status InventoryManager::sortedProducts(const std::string& by, const std::string& algorithm,
    bool desc, const std::string& rawTerm,
    const std::string& rawCategory,
    std::vector<Product>& out) {
    std::lock_guard<std::mutex> lock(mtx_);
    std::string term = trim(rawTerm);
    std::string category = trim(rawCategory);

    out.clear();
    for (auto* n = products_.head(); n != nullptr; n = n->next) {
        const Product& p = n->data;
        bool okCategory = category.empty() || lower(p.category) == lower(category);
        if (matchesSearch(p, term) && okCategory) out.push_back(p);
    }

    std::string errMsg;
    if (!::sortProducts(out, lower(by), lower(algorithm), desc, errMsg))
        return err(400, errMsg);
    return Status{};
}

/* ================= العمليات (Transactions) ================= */

std::vector<Transaction> InventoryManager::getTransactions() {
    std::lock_guard<std::mutex> lock(mtx_);
    return db_.loadTransactions();
}

Status InventoryManager::addTransaction(const std::string& productId, std::string type,
    int quantity, std::string note, Transaction& out) {
    std::lock_guard<std::mutex> lock(mtx_);

    type = lower(trim(type));
    note = trim(note);
    if (note.empty()) note = "Manual transaction";

    if (type != "in" && type != "out") return err(400, "Type must be in or out.");
    if (quantity < 1) return err(400, "Quantity must be a whole number (1 or more).");

    Product* p = findById(trim(productId));
    if (!p) return err(404, "Product not found.");

    if (type == "out" && quantity > p->quantity)
        return err(400, "Not enough stock. Only " + std::to_string(p->quantity) + " available.");
    if (type == "in" && p->quantity + quantity > p->maxStock)
        return err(400, "Exceeds max stock. You can add up to " +
            std::to_string(p->maxStock - p->quantity) + " more.");

    Product before = *p;
    Product after = *p;
    after.quantity = (type == "in") ? p->quantity + quantity : p->quantity - quantity;
    after.lastUpdated = nowIso();
    if (!db_.update(after)) return err(500, "Could not save to database.");
    *p = after;

    out = recordTx(after, type, quantity, note);
    pushHistory("transaction", before, after, out.id);
    return Status{};
}

/* ================= السجل والـ Undo (Stack) ================= */

std::vector<Operation> InventoryManager::getHistory() {
    std::lock_guard<std::mutex> lock(mtx_);
    return history_.toVector();   // من الأحدث للأقدم
}

Status InventoryManager::undo(std::string& undoneType, std::string& productId) {
    std::lock_guard<std::mutex> lock(mtx_);

    Operation op;
    if (!history_.pop(op)) return err(409, "Nothing to undo.");

    if (op.type == "add") {
        // كان إضافة ← نحذف المنتج وعمليته الأولى
        db_.remove(op.after.id);
        products_.removeIf([&](const Product& x) { return x.id == op.after.id; });
        if (!op.txId.empty()) db_.removeTransaction(op.txId);
    }
    else if (op.type == "delete") {
        // كان حذف ← نرجّع المنتج
        db_.insert(op.before);
        products_.pushBack(op.before);
    }
    else {
        // تعديل / عملية مخزون / إعادة تخزين ← نرجّع القيم القديمة
        Product* current = findById(op.before.id);
        if (current) {
            db_.update(op.before);
            *current = op.before;
            if (op.before.name != op.after.name)
                db_.renameProductInTransactions(op.before.id, op.before.name);
            if (!op.txId.empty()) db_.removeTransaction(op.txId);
        }
    }

    undoneType = op.type;
    productId = (op.type == "add") ? op.after.id : op.before.id;
    return Status{};
}

/* ================= إعادة التخزين (Queue) ================= */

std::vector<RestockRequest> InventoryManager::getRestockQueue() {
    std::lock_guard<std::mutex> lock(mtx_);
    return restockQueue_.toVector();   // من الأول للآخر
}

Status InventoryManager::requestRestock(const std::string& rawProductId, int amount,
    RestockRequest& out) {
    std::lock_guard<std::mutex> lock(mtx_);

    if (amount < 1) return err(400, "Amount must be a whole number (1 or more).");

    Product* p = findById(trim(rawProductId));
    if (!p) return err(404, "Product not found.");

    // الكمية الحالية + الطلبات المعلقة + الطلب الجديد ما تزيدش عن الحد الأقصى
    int pending = 0;
    for (const RestockRequest& r : restockQueue_.toVector())
        if (r.productId == p->id) pending += r.amount;
    if (p->quantity + pending + amount > p->maxStock)
        return err(400, "This would exceed the maximum stock (" + std::to_string(p->maxStock) + ").");

    RestockRequest r;
    r.id = nextRestockId_++;
    r.productId = p->id;
    r.productName = p->name;
    r.amount = amount;
    r.requestedAt = nowIso();
    restockQueue_.enqueue(r);

    out = r;
    return Status{};
}

Status InventoryManager::processRestock(RestockResult& out) {
    std::lock_guard<std::mutex> lock(mtx_);

    RestockRequest r;
    if (!restockQueue_.dequeue(r)) return err(409, "No restock requests in the queue.");

    Product* p = findById(r.productId);
    if (!p) return err(404, "Product no longer exists. The request was discarded.");

    Product before = *p;
    Product after = *p;
    after.quantity = std::min(after.maxStock, after.quantity + r.amount);
    after.lastUpdated = nowIso();
    int added = after.quantity - before.quantity;

    if (!db_.update(after)) return err(500, "Could not save to database.");
    *p = after;

    std::string txId;
    if (added > 0)
        txId = recordTx(after, "in", added, "Restock request #" + std::to_string(r.id)).id;
    pushHistory("restock", before, after, txId);

    out.requestId = r.id;
    out.productId = after.id;
    out.added = added;
    out.newQuantity = after.quantity;
    return Status{};
}

/* ================= رجوع للبيانات التجريبية ================= */

void InventoryManager::reset() {
    std::lock_guard<std::mutex> lock(mtx_);
    db_.resetAll();
    loadFromDatabase();
    history_.clear();
    restockQueue_.clear();
    nextRestockId_ = 1;
    recomputeTxNum();
}