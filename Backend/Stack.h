#pragma once
#pragma once
#include <cstddef>
#include <vector>

// ستاك (LIFO) مكتوب من الصفر بعقد مرتبطة
template <typename T>
class Stack {
    struct Node {
        T data;
        Node* next;
        Node(const T& d, Node* n) : data(d), next(n) {}
    };

    Node* top_ = nullptr;
    std::size_t size_ = 0;

public:
    Stack() = default;
    Stack(const Stack&) = delete;
    Stack& operator=(const Stack&) = delete;
    ~Stack() { clear(); }

    void push(const T& value) {
        top_ = new Node(value, top_);
        ++size_;
    }

    // بتشيل العنصر اللي فوق وتحطه في out (ترجع false لو الستاك فاضي)
    bool pop(T& out) {
        if (top_ == nullptr) return false;
        Node* old = top_;
        out = old->data;
        top_ = old->next;
        delete old;
        --size_;
        return true;
    }

    bool empty() const { return size_ == 0; }
    std::size_t size() const { return size_; }

    void clear() {
        T tmp;
        while (pop(tmp)) {}
    }

    // العناصر من الأحدث للأقدم (للعرض بس، من غير ما تشيل حاجة)
    std::vector<T> toVector() const {
        std::vector<T> out;
        for (Node* cur = top_; cur != nullptr; cur = cur->next) out.push_back(cur->data);
        return out;
    }
};