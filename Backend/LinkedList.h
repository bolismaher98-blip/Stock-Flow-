#pragma once
#include <cstddef>
#include <functional>
#include <vector>

// قايمة مرتبطة (Singly Linked List) مكتوبة من الصفر
template <typename T>
class LinkedList {
public:
    struct Node {
        T data;
        Node* next;
        explicit Node(const T& d) : data(d), next(nullptr) {}
    };

private:
    Node* head_ = nullptr;
    Node* tail_ = nullptr;
    std::size_t size_ = 0;

public:
    LinkedList() = default;
    LinkedList(const LinkedList&) = delete;
    LinkedList& operator=(const LinkedList&) = delete;
    ~LinkedList() { clear(); }

    // إضافة في آخر القايمة
    void pushBack(const T& value) {
        Node* node = new Node(value);
        if (tail_ == nullptr) {
            head_ = tail_ = node;
        }
        else {
            tail_->next = node;
            tail_ = node;
        }
        ++size_;
    }

    // دور على أول عنصر يحقق الشرط (ترجع nullptr لو مفيش)
    T* find(const std::function<bool(const T&)>& pred) {
        for (Node* cur = head_; cur != nullptr; cur = cur->next) {
            if (pred(cur->data)) return &cur->data;
        }
        return nullptr;
    }

    // احذف أول عنصر يحقق الشرط
    bool removeIf(const std::function<bool(const T&)>& pred) {
        Node* prev = nullptr;
        Node* cur = head_;
        while (cur != nullptr) {
            if (pred(cur->data)) {
                if (prev == nullptr) head_ = cur->next;
                else prev->next = cur->next;
                if (cur == tail_) tail_ = prev;
                delete cur;
                --size_;
                return true;
            }
            prev = cur;
            cur = cur->next;
        }
        return false;
    }

    // مسح كل القايمة
    void clear() {
        while (head_ != nullptr) {
            Node* next = head_->next;
            delete head_;
            head_ = next;
        }
        tail_ = nullptr;
        size_ = 0;
    }

    std::size_t size() const { return size_; }
    bool empty() const { return size_ == 0; }
    Node* head() const { return head_; }

    // نسخة من العناصر في vector (للعرض والـ JSON)
    std::vector<T> toVector() const {
        std::vector<T> out;
        out.reserve(size_);
        for (Node* cur = head_; cur != nullptr; cur = cur->next) out.push_back(cur->data);
        return out;
    }
};