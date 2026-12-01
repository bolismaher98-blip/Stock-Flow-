#pragma once
#include <algorithm>
#include <cctype>
#include <functional>
#include <string>
#include <vector>
#include "product.h"

using ProductLess = std::function<bool(const Product&, const Product&)>;

namespace sorting_detail {

    inline std::string lowerCopy(std::string s) {
        std::transform(s.begin(), s.end(), s.begin(),
            [](unsigned char c) { return (char)std::tolower(c); });
        return s;
    }

    // Quick Sort: pivot من النص + نرجع نكرر على الجزء الأصغر بس
    inline void quickSortRange(std::vector<Product>& v, int low, int high, const ProductLess& less) {
        while (low < high) {
            int mid = low + (high - low) / 2;
            std::swap(v[mid], v[high]);
            const Product pivot = v[high];

            int i = low;
            for (int j = low; j < high; ++j) {
                if (less(v[j], pivot)) {
                    std::swap(v[i], v[j]);
                    ++i;
                }
            }
            std::swap(v[i], v[high]);

            if (i - low < high - i) {
                quickSortRange(v, low, i - 1, less);
                low = i + 1;
            }
            else {
                quickSortRange(v, i + 1, high, less);
                high = i - 1;
            }
        }
    }

    // Merge Sort
    inline void mergeSortRange(std::vector<Product>& v, std::vector<Product>& tmp,
        int left, int right, const ProductLess& less) {
        if (left >= right) return;
        int mid = left + (right - left) / 2;
        mergeSortRange(v, tmp, left, mid, less);
        mergeSortRange(v, tmp, mid + 1, right, less);

        int i = left, j = mid + 1, k = left;
        while (i <= mid && j <= right) {
            if (less(v[j], v[i])) tmp[k++] = v[j++];
            else                  tmp[k++] = v[i++];
        }
        while (i <= mid)   tmp[k++] = v[i++];
        while (j <= right) tmp[k++] = v[j++];
        for (int x = left; x <= right; ++x) v[x] = tmp[x];
    }
}

inline void quickSort(std::vector<Product>& v, const ProductLess& less) {
    if (v.size() > 1) sorting_detail::quickSortRange(v, 0, (int)v.size() - 1, less);
}

inline void mergeSort(std::vector<Product>& v, const ProductLess& less) {
    if (v.size() > 1) {
        std::vector<Product> tmp(v.size());
        sorting_detail::mergeSortRange(v, tmp, 0, (int)v.size() - 1, less);
    }
}

// by = name | price | quantity ، alg = quick | merge
inline bool sortProducts(std::vector<Product>& list, const std::string& by,
    const std::string& alg, bool desc, std::string& err) {
    ProductLess less;
    if (by == "name")
        less = [](const Product& a, const Product& b) {
        return sorting_detail::lowerCopy(a.name) < sorting_detail::lowerCopy(b.name); };
    else if (by == "price")
        less = [](const Product& a, const Product& b) { return a.price < b.price; };
    else if (by == "quantity")
        less = [](const Product& a, const Product& b) { return a.quantity < b.quantity; };
    else {
        err = "by must be name, price or quantity.";
        return false;
    }

    if (desc) {
        ProductLess base = less;
        less = [base](const Product& a, const Product& b) { return base(b, a); };
    }

    if (alg == "quick")      quickSort(list, less);
    else if (alg == "merge") mergeSort(list, less);
    else {
        err = "algorithm must be quick or merge.";
        return false;
    }
    return true;
}