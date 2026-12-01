#pragma once
#include <string>

// المنتج: نفس حقول الفرونت + تاريخ آخر تحديث
struct Product {
    std::string id;
    std::string name;
    std::string sku;
    std::string category;
    double price = 0;
    int quantity = 0;
    int minStock = 0;
    int maxStock = 0;
    std::string lastUpdated;

    // بيحدد الحالة تلقائيا حسب الكمية
    std::string getStatus() const {
        if (quantity == 0) return "Out of Stock";
        if (quantity <= minStock) return "Low Stock";
        return "In Stock";
    }
};

// عملية مخزون مسجلة (in = دخول، out = خروج)
struct Transaction {
    std::string id;
    std::string productId;
    std::string productName;
    std::string type;      // in | out
    int quantity = 0;
    std::string date;
    std::string note;
};