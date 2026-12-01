#pragma once
#include <cstddef>
#include <vector>

// طابور (FIFO) مكتوب من الصفر بعقد مرتبطة
template <typename T>
class Queue {
    struct Node {
        T data;
        Node* next;
        explicit Node(const T& d) : data(d), next(nullptr) {}
    };

    Node* front_ = nullptr;
    Node* back_ = nullptr;
    std::size_t size_ = 0;

public:
    Queue() = default;
    Queue(const Queue&) = delete;
    Queue& operator=(const Queue&) = delete;
    ~Queue() { clear(); }

    // إضافة في آخر الطابور
    void enqueue(const T& value) {
        Node* node = new Node(value);
        if (back_ == nullptr) {
            front_ = back_ = node;
        }
        else {
            back_->next = node;
            back_ = node;
        }
        ++size_;
    }

    // سحب أول عنصر في الطابور (ترجع false لو فاضي)
    bool dequeue(T& out) {
        if (front_ == nullptr) return false;
        Node* old = front_;
        out = old->data;
        front_ = old->next;
        if (front_ == nullptr) back_ = nullptr;
        delete old;
        --size_;
        return true;
    }

    bool empty() const { return size_ == 0; }
    std::size_t size() const { return size_; }

    void clear() {
        T tmp;
        while (dequeue(tmp)) {}
    }

    // العناصر بالترتيب من الأول للآخر (للعرض بس)
    std::vector<T> toVector() const {
        std::vector<T> out;
        for (Node* cur = front_; cur != nullptr; cur = cur->next) out.push_back(cur->data);
        return out;
    }
};