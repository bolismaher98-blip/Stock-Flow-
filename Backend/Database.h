#pragma once
#include <ctime>
#include <stdexcept>
#include <string>
#include <vector>
#include "sqlite3.h"
#include "product.h"

/* ---------- التاريخ والوقت ---------- */
inline std::string formatIso(const std::tm& tm) {
    char buf[32];
    std::strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &tm);
    return buf;
}

// الوقت الحالي بالشكل ده: 2026-11-30T21:30:00Z
inline std::string nowIso() {
    std::time_t t = std::time(nullptr);
    std::tm tm{};
    gmtime_s(&tm, &t);
    return formatIso(tm);
}

// تاريخ من n يوم فاتوا (للبيانات التجريبية)
inline std::string isoDaysAgo(int days, int hour) {
    std::time_t t = std::time(nullptr) - static_cast<std::time_t>(days) * 86400;
    std::tm tm{};
    gmtime_s(&tm, &t);
    tm.tm_hour = hour;
    tm.tm_min = 0;
    tm.tm_sec = 0;
    return formatIso(tm);
}

class Database {
    sqlite3* db_ = nullptr;

    static std::string col(sqlite3_stmt* s, int i) {
        const unsigned char* t = sqlite3_column_text(s, i);
        return t ? reinterpret_cast<const char*>(t) : "";
    }

    void run(const char* sql) {
        char* err = nullptr;
        if (sqlite3_exec(db_, sql, nullptr, nullptr, &err) != SQLITE_OK) {
            std::string msg = err ? err : "unknown error";
            sqlite3_free(err);
            throw std::runtime_error(msg);
        }
    }

    static void bindProduct(sqlite3_stmt* s, const Product& p) {
        sqlite3_bind_text(s, 1, p.id.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(s, 2, p.name.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(s, 3, p.sku.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(s, 4, p.category.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_double(s, 5, p.price);
        sqlite3_bind_int(s, 6, p.quantity);
        sqlite3_bind_int(s, 7, p.minStock);
        sqlite3_bind_int(s, 8, p.maxStock);
        sqlite3_bind_text(s, 9, p.lastUpdated.c_str(), -1, SQLITE_TRANSIENT);
    }

public:
    explicit Database(const std::string& path) {
        if (sqlite3_open(path.c_str(), &db_) != SQLITE_OK)
            throw std::runtime_error("Cannot open database");
        run("CREATE TABLE IF NOT EXISTS products ("
            "id TEXT PRIMARY KEY, name TEXT NOT NULL, sku TEXT NOT NULL UNIQUE, "
            "category TEXT NOT NULL, price REAL NOT NULL, quantity INTEGER NOT NULL, "
            "min_stock INTEGER NOT NULL, max_stock INTEGER NOT NULL, last_updated TEXT NOT NULL)");
        run("CREATE TABLE IF NOT EXISTS transactions ("
            "id TEXT PRIMARY KEY, product_id TEXT NOT NULL, product_name TEXT NOT NULL, "
            "type TEXT NOT NULL, quantity INTEGER NOT NULL, created_at TEXT NOT NULL, "
            "note TEXT NOT NULL)");
    }

    ~Database() { if (db_) sqlite3_close(db_); }
    Database(const Database&) = delete;
    Database& operator=(const Database&) = delete;

    /* ================= المنتجات ================= */

    std::vector<Product> loadAll() {
        std::vector<Product> out;
        sqlite3_stmt* s = nullptr;
        sqlite3_prepare_v2(db_,
            "SELECT id,name,sku,category,price,quantity,min_stock,max_stock,last_updated "
            "FROM products ORDER BY rowid", -1, &s, nullptr);
        while (sqlite3_step(s) == SQLITE_ROW) {
            Product p;
            p.id = col(s, 0);
            p.name = col(s, 1);
            p.sku = col(s, 2);
            p.category = col(s, 3);
            p.price = sqlite3_column_double(s, 4);
            p.quantity = sqlite3_column_int(s, 5);
            p.minStock = sqlite3_column_int(s, 6);
            p.maxStock = sqlite3_column_int(s, 7);
            p.lastUpdated = col(s, 8);
            out.push_back(p);
        }
        sqlite3_finalize(s);
        return out;
    }

    bool insert(const Product& p) {
        sqlite3_stmt* s = nullptr;
        sqlite3_prepare_v2(db_,
            "INSERT INTO products (id,name,sku,category,price,quantity,min_stock,max_stock,last_updated) "
            "VALUES (?,?,?,?,?,?,?,?,?)", -1, &s, nullptr);
        bindProduct(s, p);
        bool ok = sqlite3_step(s) == SQLITE_DONE;
        sqlite3_finalize(s);
        return ok;
    }

    bool update(const Product& p) {
        sqlite3_stmt* s = nullptr;
        sqlite3_prepare_v2(db_,
            "UPDATE products SET name=?2, sku=?3, category=?4, price=?5, quantity=?6, "
            "min_stock=?7, max_stock=?8, last_updated=?9 WHERE id=?1", -1, &s, nullptr);
        bindProduct(s, p);
        bool ok = sqlite3_step(s) == SQLITE_DONE;
        sqlite3_finalize(s);
        return ok;
    }

    bool remove(const std::string& id) {
        sqlite3_stmt* s = nullptr;
        sqlite3_prepare_v2(db_, "DELETE FROM products WHERE id=?", -1, &s, nullptr);
        sqlite3_bind_text(s, 1, id.c_str(), -1, SQLITE_TRANSIENT);
        bool ok = sqlite3_step(s) == SQLITE_DONE;
        sqlite3_finalize(s);
        return ok;
    }

    /* ================= العمليات (Transactions) ================= */

    std::vector<Transaction> loadTransactions() {
        std::vector<Transaction> out;
        sqlite3_stmt* s = nullptr;
        sqlite3_prepare_v2(db_,
            "SELECT id,product_id,product_name,type,quantity,created_at,note "
            "FROM transactions ORDER BY rowid", -1, &s, nullptr);
        while (sqlite3_step(s) == SQLITE_ROW) {
            Transaction t;
            t.id = col(s, 0);
            t.productId = col(s, 1);
            t.productName = col(s, 2);
            t.type = col(s, 3);
            t.quantity = sqlite3_column_int(s, 4);
            t.date = col(s, 5);
            t.note = col(s, 6);
            out.push_back(t);
        }
        sqlite3_finalize(s);
        return out;
    }

    bool insertTransaction(const Transaction& t) {
        sqlite3_stmt* s = nullptr;
        sqlite3_prepare_v2(db_,
            "INSERT INTO transactions (id,product_id,product_name,type,quantity,created_at,note) "
            "VALUES (?,?,?,?,?,?,?)", -1, &s, nullptr);
        sqlite3_bind_text(s, 1, t.id.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(s, 2, t.productId.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(s, 3, t.productName.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(s, 4, t.type.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_int(s, 5, t.quantity);
        sqlite3_bind_text(s, 6, t.date.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(s, 7, t.note.c_str(), -1, SQLITE_TRANSIENT);
        bool ok = sqlite3_step(s) == SQLITE_DONE;
        sqlite3_finalize(s);
        return ok;
    }

    bool removeTransaction(const std::string& id) {
        sqlite3_stmt* s = nullptr;
        sqlite3_prepare_v2(db_, "DELETE FROM transactions WHERE id=?", -1, &s, nullptr);
        sqlite3_bind_text(s, 1, id.c_str(), -1, SQLITE_TRANSIENT);
        bool ok = sqlite3_step(s) == SQLITE_DONE;
        sqlite3_finalize(s);
        return ok;
    }

    // لو اسم المنتج اتغير، نحدّثه في العمليات القديمة
    bool renameProductInTransactions(const std::string& productId, const std::string& newName) {
        sqlite3_stmt* s = nullptr;
        sqlite3_prepare_v2(db_,
            "UPDATE transactions SET product_name=?1 WHERE product_id=?2", -1, &s, nullptr);
        sqlite3_bind_text(s, 1, newName.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(s, 2, productId.c_str(), -1, SQLITE_TRANSIENT);
        bool ok = sqlite3_step(s) == SQLITE_DONE;
        sqlite3_finalize(s);
        return ok;
    }

    /* ================= بيانات تجريبية ================= */

    // أول مرة بس: لو جدول المنتجات فاضي نحط البيانات التجريبية
    void seedIfEmpty() {
        if (!loadAll().empty()) return;
        seedSample();
    }

    void seedSample() {
        std::string now = nowIso();
        insert({ "P-1001", "Wireless Mouse",      "WM-001", "Electronics", 25,  120, 30,  300, now });
        insert({ "P-1002", "Mechanical Keyboard", "MK-002", "Electronics", 85,  18,  25,  150, now });
        insert({ "P-1003", "27 Inch Monitor",     "MN-003", "Electronics", 220, 45,  15,  100, now });
        insert({ "P-1004", "Office Chair",        "OC-004", "Furniture",   140, 12,  15,  80,  now });
        insert({ "P-1005", "Standing Desk",       "SD-005", "Furniture",   310, 30,  10,  60,  now });
        insert({ "P-1006", "A4 Paper Box",        "AP-006", "Stationery",  12,  400, 100, 800, now });
        insert({ "P-1007", "Ballpoint Pens Pack", "BP-007", "Stationery",  5,   8,   50,  500, now });
        insert({ "P-1008", "USB-C Cable",         "UC-008", "Accessories", 9,   260, 80,  600, now });
        insert({ "P-1009", "Laptop Stand",        "LS-009", "Accessories", 35,  70,  20,  150, now });
        insert({ "P-1010", "HD Webcam",           "WC-010", "Electronics", 55,  22,  20,  120, now });
        insert({ "P-1011", "Notebook A5",         "NB-011", "Stationery",  4,   15,  40,  400, now });
        insert({ "P-1012", "Desk Lamp",           "DL-012", "Furniture",   28,  64,  20,  120, now });

        insertTransaction({ "T-5001", "P-1006", "A4 Paper Box",        "in",  150, isoDaysAgo(0, 11), "Supplier delivery" });
        insertTransaction({ "T-5002", "P-1001", "Wireless Mouse",      "out", 20,  isoDaysAgo(0, 9),  "Customer order" });
        insertTransaction({ "T-5003", "P-1002", "Mechanical Keyboard", "out", 12,  isoDaysAgo(1, 15), "Customer order" });
        insertTransaction({ "T-5004", "P-1008", "USB-C Cable",         "in",  100, isoDaysAgo(1, 10), "Supplier delivery" });
        insertTransaction({ "T-5005", "P-1004", "Office Chair",        "out", 5,   isoDaysAgo(2, 14), "Customer order" });
        insertTransaction({ "T-5006", "P-1003", "27 Inch Monitor",     "in",  20,  isoDaysAgo(3, 12), "Supplier delivery" });
        insertTransaction({ "T-5007", "P-1007", "Ballpoint Pens Pack", "out", 40,  isoDaysAgo(3, 9),  "Office use" });
        insertTransaction({ "T-5008", "P-1009", "Laptop Stand",        "in",  30,  isoDaysAgo(4, 16), "Supplier delivery" });
        insertTransaction({ "T-5009", "P-1011", "Notebook A5",         "out", 25,  isoDaysAgo(5, 11), "Customer order" });
        insertTransaction({ "T-5010", "P-1005", "Standing Desk",       "in",  10,  isoDaysAgo(5, 10), "Supplier delivery" });
        insertTransaction({ "T-5011", "P-1012", "Desk Lamp",           "out", 8,   isoDaysAgo(6, 13), "Customer order" });
        insertTransaction({ "T-5012", "P-1010", "HD Webcam",           "in",  15,  isoDaysAgo(6, 9),  "Supplier delivery" });
    }

    // مسح كل حاجة ورجوع البيانات التجريبية
    void resetAll() {
        run("DELETE FROM products");
        run("DELETE FROM transactions");
        seedSample();
    }
};