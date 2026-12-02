const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");

const limits = { company: 150, elite: 400 };
const textFields = ["name","code","categoryId","subCategory","size","color","material",
  "specs","description","availability","discount","mainImage"];

function productDetails(source) {
  if (!source || typeof source !== "object") throw new HttpsError("invalid-argument", "بيانات المنتج مطلوبة");
  const product = {};
  for (const field of textFields) {
    const value = source[field] ?? "";
    if (typeof value !== "string" || value.length > 8000) throw new HttpsError("invalid-argument", "راجع بيانات المنتج");
    product[field] = value.trim();
  }
  const { price, showPrice, images } = source;
  if (!product.name || !product.categoryId || !(price === "" || (Number.isFinite(price) && price >= 0)) ||
      typeof showPrice !== "boolean" || !Array.isArray(images) || images.length > 30 ||
      images.some(url => typeof url !== "string" || url.length > 2500)) {
    throw new HttpsError("invalid-argument", "راجع اسم المنتج والتصنيف والسعر والصور");
  }
  return { ...product, price, showPrice, images };
}

const createCatalogProduct = onCall({invoker:"public"}, async request => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "سجّل الدخول لإضافة منتج");
  const { id, businessId, product } = request.data || {};
  if (typeof id !== "string" || !/^[A-Za-z0-9]{20}$/.test(id) ||
      typeof businessId !== "string" || !/^[^/]{1,150}$/.test(businessId) || /^\.{1,2}$/.test(businessId)) {
    throw new HttpsError("invalid-argument", "معرّف المنتج أو النشاط غير صالح");
  }
  const data = productDetails(product);
  const db = getFirestore();
  const products = db.collection("catalogProducts");
  const target = products.doc(id);
  const lock = db.collection("catalogProductQuotaLocks").doc(uid);
  return db.runTransaction(async tx => {
    await tx.get(lock);
    const [memberSnap, businessSnap, existing, settings] = await tx.getAll(
      db.collection("members").doc(uid), db.collection("catalogBusinesses").doc(businessId),
      target, db.collection("config").doc("appSettings")
    );
    const member = memberSnap.data() || {};
    const business = businessSnap.data() || {};
    const plan = member.plan ?? member.type;
    const limit = Object.hasOwn(limits, plan) ? limits[plan] : null;
    const price = settings.data()?.planPrices?.[plan] ?? (plan === "company" ? 1000 : 1500);
    const end = member.subscriptionEnd;
    const eligible = limit !== null && ["","craftsman","supplier"].includes(member.accountKind ?? "") &&
      member.type !== "customer" && member.status === "approved" && typeof price === "number" && price >= 600 &&
      (end == null || (end instanceof Timestamp && end.toMillis() > Date.now()));
    if (!eligible || business.ownerId !== uid || (business.approvalStatus ?? "approved") !== "approved") {
      throw new HttpsError("permission-denied", "تحتاج إلى اشتراك سارٍ ونشاط معتمد لإضافة منتج");
    }
    if (existing.exists) {
      if (existing.get("ownerId") === uid && existing.get("businessId") === businessId) return { id };
      throw new HttpsError("already-exists", "معرّف المنتج مستخدم");
    }
    const current = await tx.get(products.where("ownerId", "==", uid).limit(limit).select());
    if (current.size >= limit) throw new HttpsError("resource-exhausted", `وصلت إلى الحد الأقصى للباقة: ${limit} منتج`);
    const now = FieldValue.serverTimestamp();
    tx.set(lock, { updatedAt: now });
    tx.create(target, {...data, ownerId:uid, businessId, approvalStatus:"approved", active:true,
      featured:false, ownerHidden:false, createdAt:now, updatedAt:now});
    return { id };
  });
});

module.exports = { createCatalogProduct };
