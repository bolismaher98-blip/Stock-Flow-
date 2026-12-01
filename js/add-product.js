/* =========================================
   add-product.js - إضافة وتعديل منتج (متصل بالـ Backend)
   وضعين: Add (من غير id في الرابط) / Edit (?id=P-1001)
   الحفظ بيتم في السيرفر (C++ / SQLite)، والـ Transactions
   بتتسجل هناك تلقائياً.
   ========================================= */

// أسماء الحقول (نفس أسماء الخصائص في بيانات المنتج)
const FIELD_NAMES = ["name", "id", "sku", "category", "price", "quantity", "minStock", "maxStock"];

const form = document.getElementById("productForm");
let products = [];   // بتتحمل من السيرفر (للأقسام وفحص التكرار واقتراح الـ ID)

// بنقرا الـ id من الرابط: add-product.html?id=P-1001
const editId = new URLSearchParams(window.location.search).get("id");
let editingProduct = null;

// بيجيب عنصر الحقل بالاسم: field("name") ← input#f-name
function field(name) {
  return document.getElementById("f-" + name);
}

document.addEventListener("DOMContentLoaded", async function () {
  form.addEventListener("submit", handleSubmit);

  // أول ما المستخدم يكتب في حقل غلط، نشيل علامة الخطأ منه
  FIELD_NAMES.forEach(function (name) {
    field(name).addEventListener("input", function () {
      field(name).classList.remove("is-invalid");
    });
  });

  try {
    products = await api.getProducts();
    clearServerError();
  } catch (error) {
    showServerError(error.message);
    return;
  }

  fillCategoryList();

  if (editId) {
    await startEditMode();
  } else {
    // وضع الإضافة: نقترح Product ID جديد تلقائياً
    field("id").value = nextId("P-", products, 1001);
  }
});

/* ---------- دوال مساعدة ---------- */

// بيملّا قايمة الأقسام الموجودة (اقتراحات للمستخدم)
function fillCategoryList() {
  const categories = [];
  products.forEach(function (p) {
    if (!categories.includes(p.category)) categories.push(p.category);
  });
  categories.sort();

  document.getElementById("categoryList").innerHTML = categories
    .map(function (c) { return `<option value="${escapeHtml(c)}">`; })
    .join("");
}

function showAlert(type, message) {
  document.getElementById("formAlert").innerHTML =
    `<div class="alert alert-${type} mb-3">${escapeHtml(message)}</div>`;
}

/* ---------- وضع التعديل ---------- */
async function startEditMode() {
  try {
    editingProduct = await api.getProduct(editId);   // أحدث نسخة من السيرفر
  } catch (error) {
    showAlert("danger", "Product not found. It may have been deleted.");
    form.classList.add("d-none");
    return;
  }

  // نملّا الحقول بالبيانات الحالية
  FIELD_NAMES.forEach(function (name) {
    field(name).value = editingProduct[name];
  });

  // الـ ID ما ينفعش يتغير في التعديل
  field("id").readOnly = true;

  // نغيّر العناوين والنصوص
  document.title = "Stock Flow | Edit Product";
  document.getElementById("formTitle").textContent = "Edit Product";
  document.getElementById("submitText").textContent = "Save Changes";
  document.querySelector("#submitBtn i").className = "bi bi-check-lg";

  const topbarTitle = document.querySelector(".topbar-title");
  const topbarSub = document.querySelector(".topbar-subtitle");
  if (topbarTitle) topbarTitle.textContent = "Edit Product";
  if (topbarSub) topbarSub.textContent = "Update the details of " + editingProduct.name + ".";
}

/* ---------- التحقق من البيانات (Validation) ---------- */
// ده فحص سريع في المتصفح، والسيرفر بيفحص تاني برضه
function validate() {
  const errors = {};

  const name = field("name").value.trim();
  const id = field("id").value.trim();
  const sku = field("sku").value.trim();
  const category = field("category").value.trim();

  // لما نعدّل، بنستثني المنتج نفسه من فحص التكرار
  const ownId = editingProduct ? editingProduct.id : null;

  // الاسم
  if (name === "") errors.name = "Product name is required.";
  else if (name.length < 2) errors.name = "Name must be at least 2 characters.";

  // الـ ID
  if (id === "") {
    errors.id = "Product ID is required.";
  } else if (!/^[A-Za-z0-9-]+$/.test(id)) {
    errors.id = "Use only letters, numbers and dashes.";
  } else if (products.some(function (p) { return p.id.toLowerCase() === id.toLowerCase() && p.id !== ownId; })) {
    errors.id = "This Product ID already exists.";
  }

  // الـ SKU
  if (sku === "") {
    errors.sku = "SKU is required.";
  } else if (products.some(function (p) { return p.sku.toLowerCase() === sku.toLowerCase() && p.id !== ownId; })) {
    errors.sku = "This SKU already exists.";
  }

  // القسم
  if (category === "") errors.category = "Category is required.";

  // الأرقام: نقرا القيمة كنص الأول عشان نعرف لو الحقل فاضي
  const priceText = field("price").value;
  const qtyText = field("quantity").value;
  const minText = field("minStock").value;
  const maxText = field("maxStock").value;

  const price = Number(priceText);
  const quantity = Number(qtyText);
  const minStock = Number(minText);
  const maxStock = Number(maxText);

  if (priceText === "") errors.price = "Price is required.";
  else if (isNaN(price) || price < 0) errors.price = "Price must be 0 or more.";

  if (qtyText === "") errors.quantity = "Quantity is required.";
  else if (!Number.isInteger(quantity) || quantity < 0) errors.quantity = "Quantity must be a whole number (0 or more).";

  if (minText === "") errors.minStock = "Minimum stock is required.";
  else if (!Number.isInteger(minStock) || minStock < 0) errors.minStock = "Must be a whole number (0 or more).";

  if (maxText === "") errors.maxStock = "Maximum stock is required.";
  else if (!Number.isInteger(maxStock) || maxStock < 1) errors.maxStock = "Must be a whole number (1 or more).";
  else if (!errors.minStock && maxStock <= minStock) errors.maxStock = "Maximum must be greater than minimum.";

  // الكمية ما تزيدش عن الحد الأقصى
  if (!errors.quantity && !errors.maxStock && quantity > maxStock) {
    errors.quantity = "Quantity can't be more than the maximum stock.";
  }

  return errors;
}

// بيظهر/بيشيل علامات الخطأ على الحقول
function showErrors(errors) {
  FIELD_NAMES.forEach(function (name) {
    const hasError = Boolean(errors[name]);
    field(name).classList.toggle("is-invalid", hasError);
    document.getElementById("err-" + name).textContent = errors[name] || "";
  });
}

/* ---------- الحفظ ---------- */
async function handleSubmit(event) {
  event.preventDefault(); // نمنع إعادة تحميل الصفحة

  const errors = validate();
  showErrors(errors);

  const firstError = FIELD_NAMES.find(function (name) { return errors[name]; });
  if (firstError) {
    field(firstError).focus(); // نودّي المستخدم لأول حقل غلط
    return;
  }

  await saveProduct();
}

async function saveProduct() {
  // نبني كائن المنتج من الحقول
  const data = {
    id: field("id").value.trim(),
    name: field("name").value.trim(),
    sku: field("sku").value.trim().toUpperCase(), // الـ SKU دايماً حروف كبيرة
    category: field("category").value.trim(),
    price: Number(field("price").value),
    quantity: Number(field("quantity").value),
    minStock: Number(field("minStock").value),
    maxStock: Number(field("maxStock").value)
  };

  const submitBtn = document.getElementById("submitBtn");
  submitBtn.disabled = true;   // نمنع الضغط مرتين

  try {
    if (editingProduct) {
      await api.updateProduct(editingProduct.id, data);   // PUT
    } else {
      await api.addProduct(data);                         // POST
    }
  } catch (error) {
    submitBtn.disabled = false;
    showServerFieldError(error.message);
    return;
  }

  // رسالة نجاح ثم رجوع لصفحة المنتجات
  showAlert("success", editingProduct ? "Changes saved! Redirecting..." : "Product added! Redirecting...");
  setTimeout(function () {
    window.location.href = "products.html";
  }, 1200);
}

// لو السيرفر رفض البيانات، نظهر الرسالة على الحقل المناسب لو نعرفه
function showServerFieldError(message) {
  const lower = message.toLowerCase();
  let target = null;

  if (lower.includes("sku")) target = "sku";
  else if (lower.includes("product id")) target = "id";
  else if (lower.includes("name")) target = "name";
  else if (lower.includes("category")) target = "category";
  else if (lower.includes("price")) target = "price";
  else if (lower.includes("maximum stock") || lower.includes("maximum must")) target = "maxStock";
  else if (lower.includes("minimum stock")) target = "minStock";
  else if (lower.includes("quantity")) target = "quantity";

  if (target) {
    const errors = {};
    errors[target] = message;
    showErrors(errors);
    field(target).focus();
  } else {
    showAlert("danger", message);
  }
}