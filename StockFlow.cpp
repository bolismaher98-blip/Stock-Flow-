#include "crow.h"
#include "crow/middlewares/cors.h"
#include <cmath>
#include "Database.h"
#include "InventoryManager.h"

/* ---------- تحويل الكائنات لـ JSON ---------- */

crow::json::wvalue toJson(const Product& p) {
    crow::json::wvalue j;
    j["id"] = p.id;
    j["name"] = p.name;
    j["sku"] = p.sku;
    j["category"] = p.category;
    j["price"] = p.price;
    j["quantity"] = p.quantity;
    j["minStock"] = p.minStock;
    j["maxStock"] = p.maxStock;
    j["lastUpdated"] = p.lastUpdated;
    return j;
}

crow::json::wvalue toJson(const Transaction& t) {
    crow::json::wvalue j;
    j["id"] = t.id;
    j["productId"] = t.productId;
    j["productName"] = t.productName;
    j["type"] = t.type;
    j["quantity"] = t.quantity;
    j["date"] = t.date;
    j["note"] = t.note;
    return j;
}

crow::json::wvalue toJson(const RestockRequest& r) {
    crow::json::wvalue j;
    j["id"] = r.id;
    j["productId"] = r.productId;
    j["productName"] = r.productName;
    j["amount"] = r.amount;
    j["requestedAt"] = r.requestedAt;
    return j;
}

template <typename T>
crow::json::wvalue toJsonList(const std::vector<T>& items) {
    crow::json::wvalue::list list;
    for (const T& x : items) list.push_back(toJson(x));
    return crow::json::wvalue(list);
}

/* ---------- ردود HTTP ---------- */

crow::response reply(int code, crow::json::wvalue body) {
    crow::response res(code, body.dump());
    res.set_header("Content-Type", "application/json");
    return res;
}

crow::response fail(int code, const std::string& msg) {
    crow::json::wvalue j;
    j["error"] = msg;
    return reply(code, std::move(j));
}

crow::response fail(const Status& s) { return fail(s.code, s.message); }

/* ---------- قراءة الـ JSON (نوع الحقول بس، والباقي بيتفحص في InventoryManager) ---------- */

bool readString(const crow::json::rvalue& b, const char* key, std::string& out) {
    if (!b.has(key) || b[key].t() != crow::json::type::String) return false;
    out = std::string(b[key].s());
    return true;
}

bool readNumber(const crow::json::rvalue& b, const char* key, double& out) {
    if (!b.has(key) || b[key].t() != crow::json::type::Number) return false;
    out = b[key].d();
    return true;
}

bool isWhole(double d) { return std::floor(d) == d; }

bool readProduct(const crow::json::rvalue& b, Product& p, std::string& err) {
    readString(b, "id", p.id);   // اختياري (بيتطلب في الإضافة بس)

    if (!readString(b, "name", p.name)) { err = "Name must be at least 2 characters."; return false; }
    if (!readString(b, "sku", p.sku)) { err = "SKU is required."; return false; }
    if (!readString(b, "category", p.category)) { err = "Category is required."; return false; }

    double price, qty, mn, mx;
    if (!readNumber(b, "price", price)) { err = "Price must be 0 or more."; return false; }
    if (!readNumber(b, "quantity", qty) || !isWhole(qty)) { err = "Quantity must be a whole number (0 or more)."; return false; }
    if (!readNumber(b, "minStock", mn) || !isWhole(mn)) { err = "Minimum stock must be a whole number (0 or more)."; return false; }
    if (!readNumber(b, "maxStock", mx) || !isWhole(mx)) { err = "Maximum stock must be a whole number (1 or more)."; return false; }

    p.price = price;
    p.quantity = (int)qty;
    p.minStock = (int)mn;
    p.maxStock = (int)mx;
    return true;
}

/* ---------- السيرفر ---------- */

int main() {
    
    const char* dbPathEnv = std::getenv("DB_PATH");
    Database db(dbPathEnv ? dbPathEnv : "stockflow.db");
    
    db.seedIfEmpty();

    InventoryManager manager(db);   // فيه الـ Linked List والـ Stack والـ Queue

    crow::App<crow::CORSHandler> app;
    auto& cors = app.get_middleware<crow::CORSHandler>();
    cors.global()
        .origin("*")
        .headers("Content-Type")
        .methods("GET"_method, "POST"_method, "PUT"_method, "DELETE"_method);

    /* ================= المنتجات ================= */

    // GET كل المنتجات  |  POST إضافة منتج
    CROW_ROUTE(app, "/api/products").methods("GET"_method, "POST"_method)(
        [&](const crow::request& req) {
            if (req.method == "GET"_method)
                return reply(200, toJsonList(manager.getAll()));

            auto body = crow::json::load(req.body);
            if (!body) return fail(400, "Invalid JSON.");

            Product p;
            std::string err;
            if (!readProduct(body, p, err)) return fail(400, err);

            Product created;
            Status s = manager.addProduct(p, created);
            if (!s.ok()) return fail(s);
            return reply(201, toJson(created));
        });

    // الإحصائيات (للداشبورد)
    CROW_ROUTE(app, "/api/stats")([&]() {
        Stats st = manager.getStats();
        crow::json::wvalue j;
        j["totalProducts"] = st.totalProducts;
        j["totalQuantity"] = st.totalQuantity;
        j["lowStock"] = st.lowStock;
        j["outOfStock"] = st.outOfStock;
        j["totalValue"] = st.totalValue;
        return reply(200, std::move(j));
        });

    // المنتجات الناقصة
    auto lowStockHandler = [&]() {
        return reply(200, toJsonList(manager.getLowStock()));
        };

    // البحث: الاسم أو الـ ID أو الـ SKU أو القسم
    auto searchHandler = [&](const crow::request& req) {
        const char* q = req.url_params.get("q");
        return reply(200, toJsonList(manager.search(q ? q : "")));
        };

    // الترتيب: by = name|price|quantity ، algorithm = quick|merge ، order = asc|desc
    // اختياري: q (بحث) و category (فلتر قسم)
    auto sortHandler = [&](const crow::request& req) {
        const char* byP = req.url_params.get("by");
        const char* algP = req.url_params.get("algorithm");
        const char* ordP = req.url_params.get("order");
        const char* qP = req.url_params.get("q");
        const char* catP = req.url_params.get("category");

        std::string order = ordP ? ordP : "asc";
        bool desc = (order == "desc" || order == "DESC");

        std::vector<Product> list;
        Status s = manager.sortedProducts(byP ? byP : "name", algP ? algP : "merge", desc,
            qP ? qP : "", catP ? catP : "", list);
        if (!s.ok()) return fail(s);
        return reply(200, toJsonList(list));
        };

    CROW_ROUTE(app, "/api/products/low-stock")(lowStockHandler);
    CROW_ROUTE(app, "/api/products/search")(searchHandler);
    CROW_ROUTE(app, "/api/products/sort")(sortHandler);

    // GET / PUT / DELETE لمنتج واحد
    CROW_ROUTE(app, "/api/products/<string>").methods("GET"_method, "PUT"_method, "DELETE"_method)(
        [&](const crow::request& req, const std::string& id) {
            if (id == "low-stock") return lowStockHandler();
            if (id == "search") return searchHandler(req);
            if (id == "sort") return sortHandler(req);

            if (req.method == "GET"_method) {
                Product p;
                Status s = manager.getById(id, p);
                if (!s.ok()) return fail(s);
                return reply(200, toJson(p));
            }

            if (req.method == "DELETE"_method) {
                Status s = manager.deleteProduct(id);
                if (!s.ok()) return fail(s);
                crow::json::wvalue j;
                j["deleted"] = id;
                return reply(200, std::move(j));
            }

            // PUT
            auto body = crow::json::load(req.body);
            if (!body) return fail(400, "Invalid JSON.");

            Product p;
            std::string err;
            if (!readProduct(body, p, err)) return fail(400, err);

            Product updated;
            Status s = manager.updateProduct(id, p, updated);
            if (!s.ok()) return fail(s);
            return reply(200, toJson(updated));
        });

    /* ================= العمليات (Transactions) ================= */

    CROW_ROUTE(app, "/api/transactions").methods("GET"_method, "POST"_method)(
        [&](const crow::request& req) {
            if (req.method == "GET"_method)
                return reply(200, toJsonList(manager.getTransactions()));

            auto body = crow::json::load(req.body);
            if (!body) return fail(400, "Invalid JSON.");

            std::string productId, type, note;
            double qty;
            if (!readString(body, "productId", productId)) return fail(400, "Please select a product.");
            if (!readString(body, "type", type)) return fail(400, "Type must be in or out.");
            if (!readNumber(body, "quantity", qty)) return fail(400, "Quantity is required.");
            if (!isWhole(qty) || qty < 1) return fail(400, "Quantity must be a whole number (1 or more).");
            readString(body, "note", note);

            Transaction t;
            Status s = manager.addTransaction(productId, type, (int)qty, note, t);
            if (!s.ok()) return fail(s);
            return reply(201, toJson(t));
        });

    /* ================= السجل والـ Undo (Stack) ================= */

    CROW_ROUTE(app, "/api/history")([&]() {
        crow::json::wvalue::list items;
        for (const Operation& op : manager.getHistory()) {
            const Product& ref = (op.type == "add") ? op.after : op.before;
            crow::json::wvalue j;
            j["type"] = op.type;
            j["productId"] = ref.id;
            j["productName"] = ref.name;
            j["time"] = op.time;
            items.push_back(std::move(j));
        }
        return reply(200, crow::json::wvalue(items));
        });

    CROW_ROUTE(app, "/api/undo").methods("POST"_method)([&]() {
        std::string type, productId;
        Status s = manager.undo(type, productId);
        if (!s.ok()) return fail(s);
        crow::json::wvalue j;
        j["undone"] = type;
        j["productId"] = productId;
        return reply(200, std::move(j));
        });

    /* ================= طلبات إعادة التخزين (Queue) ================= */

    CROW_ROUTE(app, "/api/restock").methods("GET"_method, "POST"_method)(
        [&](const crow::request& req) {
            if (req.method == "GET"_method)
                return reply(200, toJsonList(manager.getRestockQueue()));

            auto body = crow::json::load(req.body);
            if (!body) return fail(400, "Invalid JSON.");

            std::string productId;
            double amount;
            if (!readString(body, "productId", productId)) return fail(400, "productId is required.");
            if (!readNumber(body, "amount", amount)) return fail(400, "amount is required.");
            if (!isWhole(amount) || amount < 1) return fail(400, "Amount must be a whole number (1 or more).");

            RestockRequest r;
            Status s = manager.requestRestock(productId, (int)amount, r);
            if (!s.ok()) return fail(s);
            return reply(201, toJson(r));
        });

    // معالجة أول طلب في الطابور (FIFO)
    CROW_ROUTE(app, "/api/restock/process").methods("POST"_method)([&]() {
        RestockResult r;
        Status s = manager.processRestock(r);
        if (!s.ok()) return fail(s);
        crow::json::wvalue j;
        j["processedRequestId"] = r.requestId;
        j["productId"] = r.productId;
        j["added"] = r.added;
        j["newQuantity"] = r.newQuantity;
        return reply(200, std::move(j));
        });

    /* ================= رجوع للبيانات التجريبية ================= */

    CROW_ROUTE(app, "/api/reset").methods("POST"_method)([&]() {
        manager.reset();
        crow::json::wvalue j;
        j["reset"] = true;
        return reply(200, std::move(j));
        });

    app.port(8080).multithreaded().run();
}
