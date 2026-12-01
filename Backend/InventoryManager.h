#pragma once
#include <mutex>
#include <string>
#include <vector>
#include "Database.h"
#include "LinkedList.h"
#include "Queue.h"
#include "Sorting.h"
#include "Stack.h"
#include "product.h"

/* ---------- عملية في سجل التاريخ (بتتخزن في الـ Stack) ---------- */
struct Operation {
    std::string type;   // add | update | delete | transaction | restock
    Product before;     // حالة المنتج قبل العملية
    Product after;      // حالة المنتج بعد العملية
    std::string time;
    std::string txId;   // رقم العملية المسجلة (لو فيه) عشان الـ Undo يشيلها
};

/* ---------- طلب إعادة تخزين (بيتخزن في الـ Queue) ---------- */
struct RestockRequest {
    int id = 0;
    std::string productId;
    std::string productName;
    int amount = 0;
    std::string requestedAt;
};

/* ---------- نتيجة أي عملية: كود HTTP + رسالة ---------- */
struct Status {
    int code = 200;
    std::string message;
    bool ok() const { return code < 400; }
};

struct Stats {
    int totalProducts = 0;
    int totalQuantity = 0;
    int lowStock = 0;
    int outOfStock = 0;
    double totalValue = 0;
};

struct RestockResult {
    int requestId = 0;
    std::string productId;
    int added = 0;
    int newQuantity = 0;
};

class InventoryManager {
public:
    explicit InventoryManager(Database& db);
    InventoryManager(const InventoryManager&) = delete;
    InventoryManager& operator=(const InventoryManager&) = delete;

    // ----- المنتجات (Linked List) -----
    std::vector<Product> getAll();
    Status getById(const std::string& id, Product& out);
    Status addProduct(Product p, Product& out);
    Status updateProduct(const std::string& id, Product p, Product& out);
    Status deleteProduct(const std::string& id);

    // ----- الداشبورد والبحث والترتيب -----
    Stats getStats();
    std::vector<Product> getLowStock();
    std::vector<Product> search(const std::string& term);
    Status sortedProducts(const std::string& by, const std::string& algorithm, bool desc,
        const std::string& term, const std::string& category,
        std::vector<Product>& out);

    // ----- العمليات (Transactions) -----
    std::vector<Transaction> getTransactions();
    Status addTransaction(const std::string& productId, std::string type, int quantity,
        std::string note, Transaction& out);

    // ----- السجل والـ Undo (Stack) -----
    std::vector<Operation> getHistory();
    Status undo(std::string& undoneType, std::string& productId);

    // ----- إعادة التخزين (Queue - FIFO) -----
    std::vector<RestockRequest> getRestockQueue();
    Status requestRestock(const std::string& productId, int amount, RestockRequest& out);
    Status processRestock(RestockResult& out);

    // ----- رجوع للبيانات التجريبية -----
    void reset();

private:
    Database& db_;
    LinkedList<Product> products_;
    Stack<Operation> history_;
    Queue<RestockRequest> restockQueue_;
    int nextRestockId_ = 1;
    int nextTxNum_ = 5001;
    std::mutex mtx_;

    void loadFromDatabase();
    void recomputeTxNum();
    Product* findById(const std::string& id);
    Transaction recordTx(const Product& p, const std::string& type, int qty, const std::string& note);
    void pushHistory(const std::string& type, const Product& before, const Product& after,
        const std::string& txId);
    static void normalize(Product& p);
    static Status validate(const Product& p, bool requireId);
    static bool matchesSearch(const Product& p, const std::string& term);
};