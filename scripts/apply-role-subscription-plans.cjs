const fs = require('node:fs');
const path = 'src/App.jsx';
let app = fs.readFileSync(path, 'utf8');
const marker = '// Role subscription plans';
if (app.includes(marker)) process.exit(0);

const replace = (from, to) => {
  if (app.split(from).length !== 2) throw Error('Missing plan anchor: '+from.slice(0,90));
  app = app.replace(from, () => to);
};
replace('accountPlanLabel,needsPaidActivation,canManageCatalog}', 'accountPlanLabel,needsPaidActivation,canManageCatalog,availablePlanKeys}');
replace('const PLANS = {', `${marker}
const planBenefits = (member, key) => {
  const role = accountRole(member);
  if (role !== "supplier") return PLANS[key].features;
  return ({
    vip:["كتالوج حتى 60 منتج","تصميم إعلاني وفيديو إعلاني"],
    company:["كتالوج حتى 150 منتج","ظهور في الصفحة الرئيسية","تصميمان وفيديوهان إعلانيان"],
    elite:["كتالوج حتى 350 منتج","ظهور في الصفحة الرئيسية","4 تصميمات و4 فيديوهات إعلانية"],
    supplier_banner:["كتالوج منتجات","إعلان في البنر الرئيسي","متجر إلكتروني داخل الدليل"]
  })[key] || PLANS[key].features;
};
const PLANS = {
  supplier_banner: {label:"إعلان رئيسي ومتجر",price:6000,color:"#855617",maxPhotos:5,maxPosts:80,maxVideos:10,searchPriority:-2,features:["إعلان في البنر الرئيسي","متجر إلكتروني داخل الدليل","كتالوج المنتجات"]},`);
replace('  const v = cfg?.planPrices?.[type];', '  const v = cfg?.planPrices?.[type];\n  if (PLANS[type]) return PLANS[type].price;');
replace('setForm(previous=>({...previous,type:"",specialty:"",plan:"starter"}));', 'setForm(previous=>({...previous,type:"",specialty:"",plan:availablePlanKeys({accountKind:kind})[0] || "starter"}));');
replace('if (!createdUser?.uid) return setError("سجّل دخولك لإكمال الاشتراك");','if (!createdUser?.uid) return setError("سجّل دخولك لإكمال الاشتراك");\n    if (!availablePlanKeys({accountKind}).includes(form.plan)) return setError("اختر باقة مناسبة لنوع حسابك");');
const options = 'Object.entries(PLANS).map(([key,pl])=>';
for (const [start,end,member] of [
  ['const AuthScreen =','const WebPaymentScreen =','{accountKind}'],
  ['const WebPaymentScreen =','const PaymentScreen =','member'],
  ['const RegisterScreen =','const MyProfileScreen =','form'],
]) {
  const a = app.indexOf(start), b = app.indexOf(end,a);
  const section = app.slice(a,b);
  if (section.split(options).length !== 2) throw Error('Missing role plan list: '+start);
  app = app.slice(0,a)+section.replaceAll('pl.features', `planBenefits(${member}, key)`).replace(options,`availablePlanKeys(${member}).map(key=>[key,PLANS[key]]).map(([key,pl])=>`).replaceAll('<PlayPrice plan={key}/>', `<PlayPrice plan={key} member={${member}}/>`)+app.slice(b);
}
replace('const WebPaymentScreen = ({ onBack, darkMode, onSuccess })','const WebPaymentScreen = ({ onBack, darkMode, onSuccess, member })');
replace('const [plan, setPlan] = useState("premium");','const [plan, setPlan] = useState(()=>availablePlanKeys(member)[0]);');
replace('const [plan,setPlan]=useState("basic");','const [plan,setPlan]=useState(()=>availablePlanKeys(props.member)[0]);');
replace('Object.entries(PLANS).map(([key,p])=>','availablePlanKeys(props.member).map(key=>[key,PLANS[key]]).map(([key,p])=>');
replace('منشورات شهريًا</small></button>)','منشورات شهريًا</small><small style={{display:"block"}}>{planBenefits(props.member,key).join(" · ")}</small></button>)');
replace('profile.type!=="starter" && profile.subscriptionEnd','profile.subscriptionEnd');
replace('const expired = daysLeft <= 0;', 'const expired = endD.getTime() <= Date.now();');
replace(' : `⏳ متبقي ${daysLeft} يوم على انتهاء الاشتراك`}', ' : `اشتراك سارٍ · متبقي ${daysLeft} يوم`}<br/>تاريخ انتهاء الفترة الحالية {endD.toLocaleDateString("ar-EG")}');
replace('⬆️ ترقية الاشتراك</button>', '{isPlayApp()?"الباقات واستعادة المشتريات":"⬆️ ترقية الاشتراك"}</button>');
replace('<PaymentScreen onBack={()=>setShowPayment(false)} darkMode={darkMode} onSuccess={handlePaySuccess}/></AccountPaymentGate>', '{member=><PaymentScreen member={member} onBack={()=>setShowPayment(false)} darkMode={darkMode} onSuccess={handlePaySuccess}/>}</AccountPaymentGate>');
fs.writeFileSync(path,app);

for (const file of ['firestore.rules','storage.rules','src/catalog-owner.jsx']) {
  const source = fs.readFileSync(file,'utf8');
  let updated = source.replace("let price = prices.get(plan, defaults.get(plan, 0));","let price = plan == 'supplier_banner' ? 6000 : prices.get(plan, defaults.get(plan, 0));")
    .replace('price=typeof configured==="number"?configured:(fallback[plan]||0)','price=plan==="supplier_banner"?6000:typeof configured==="number"?configured:(fallback[plan]||0)');
  if (file === 'firestore.rules') updated = updated.replace('          && ownPlanChangeAllowed()', `          && ownPlanChangeAllowed()
          && (!request.resource.data.diff(resource.data).affectedKeys().hasAny(['plan'])
            || (resource.data.get('accountKind', '') == 'supplier' && request.resource.data.plan in ['vip', 'company', 'elite', 'supplier_banner'])
            || (resource.data.get('accountKind', '') == 'technician' && request.resource.data.plan in ['starter', 'basic', 'premium', 'vip'])
            || !(resource.data.get('accountKind', '') in ['supplier', 'technician']))`);
  fs.writeFileSync(file, updated);
}

// Web supplier offers use the existing subscription identifiers.
let webApp = fs.readFileSync(path, 'utf8');
const webOffers = `
const WEB_SUPPLIER_OFFERS = {
  company: {title:"الباقة الفضية", mark:"◆", benefits:["150 منتجًا في الكتالوج","ظهور مميز في الشركاء","فيديوهان وتصميمان"]},
  elite: {title:"الباقة الذهبية", mark:"✦", benefits:["400 منتج في الكتالوج","ظهور مميز في شركاء النخبة","4 فيديوهات و4 تصاميم"]},
  supplier_banner: {title:"الباقة الماسية", mark:"♛", benefits:["منتجات غير محدودة في الكتالوج","متجر إلكتروني متكامل داخل الدليل"]}
};
const isWebSupplier = member => !isPlayApp() && accountRole(member) === "supplier";
const TECHNICIAN_OFFERS = {
  basic: {title:"أساسي", mark:"↗", benefits:["5 منشورات شهريًا","فيديو واحد شهريًا","تفاعل وتعليقات على منشوراتك"], gifts:["تصميمان إعلانيان","صفحة تعريفية"]},
  premium: {title:"مميز", mark:"✦", benefits:["10 منشورات شهريًا","فيديو لعرض أعمالك","أولوية في نتائج البحث"], gifts:["صفحة تعريفية","فيديو تعريفي","تصاميم منشورات جاهزة للنشر"]},
  vip: {title:"VIP", mark:"♛", benefits:["20 منشورًا شهريًا","4 فيديوهات لعرض أعمالك","ظهور على الصفحة الرئيسية"], gifts:["صفحة تعريفية","فيديو تعريفي","تصاميم منشورات جاهزة للنشر"]}
};
const isTechnician = member => accountRole(member) === "technician";
const offersFor = member => isWebSupplier(member) ? WEB_SUPPLIER_OFFERS : isTechnician(member) ? TECHNICIAN_OFFERS : null;
const selectablePlanKeys = member => offersFor(member) ? Object.keys(offersFor(member)) : availablePlanKeys(member);
const webPlanLabel = (member,key) => isWebSupplier(member) ? WEB_SUPPLIER_OFFERS[key]?.title || PLANS[key]?.label : PLANS[key]?.label;
const PlanOfferCards = ({member,selected,onSelect,cfg}) => (
  <div className="supplier-offers" dir="rtl" role="group" aria-label={isWebSupplier(member)?"باقات الموردين والشركات":"باقات الصنايعية والفنيين"}>
    {Object.entries(offersFor(member)).map(([key,offer])=>(
      <button key={key} type="button" className={"supplier-offer supplier-offer-"+key} aria-pressed={selected===key} onClick={()=>onSelect(key)}>
        <span className="supplier-offer-mark" aria-hidden="true">{offer.mark}</span>
        <strong>{offer.title}</strong>
        <span className="supplier-offer-price">{isPlayApp()?<PlayPrice plan={key} member={member}/>:getPlanPrice(key,cfg).toLocaleString("en-EG")+" جنيه"}</span>
        <small>سنويًا</small>
        <span className="supplier-offer-benefits">{offer.benefits.map(benefit=><span key={benefit}>{benefit}</span>)}</span>
        {offer.gifts && <span className="supplier-offer-benefits"><strong>هدايا الباقة</strong>{offer.gifts.map(gift=><span key={gift}>{gift}</span>)}<small>حتى 5 صور أعمال</small></span>}
        <span className="supplier-offer-action">{selected===key?"الباقة المختارة":"اختر الباقة"}</span>
      </button>
    ))}
  </div>
);
`;
webApp = webApp.replace('const getMemberPlan =', webOffers + '\nconst getMemberPlan =');
webApp = webApp.replace('if (PLANS[type]) return PLANS[type].price;', 'if (type === "supplier_banner" && !isPlayApp()) return 4000;\n  if (PLANS[type]) return PLANS[type].price;');
webApp = webApp.replaceAll('availablePlanKeys({accountKind}).includes', 'selectablePlanKeys({accountKind}).includes')
  .replaceAll('availablePlanKeys({accountKind:kind})[0]', 'selectablePlanKeys({accountKind:kind})[0]')
  .replaceAll('useState(()=>availablePlanKeys(member)[0])', 'useState(()=>selectablePlanKeys(member)[0])')
  .replace('const p = PLANS[form.plan];', 'const paymentPlanLabel = webPlanLabel({accountKind},form.plan);')
  .replace('في باقة ${p.label} بسعر ${price}', 'في باقة ${paymentPlanLabel} بسعر ${price}')
  .replace('باقة {PLANS[form.plan]?.label}', '{webPlanLabel({accountKind},form.plan)}')
  .replace('const p = PLANS[plan];', 'const paymentPlanLabel = webPlanLabel(member,plan);')
  .replace('في باقة ${p.label} بسعر ${livePrice}', 'في باقة ${paymentPlanLabel} بسعر ${livePrice}')
  .replace('{p.label}</span></div>', '{paymentPlanLabel}</span></div>')
  .replace('const planLabel = PLANS[form.plan]?.label', 'const planLabel = webPlanLabel(form,form.plan)');
for (const [member, selected, onSelect] of [
  ['{accountKind}', 'form.plan', 'key=>set("plan",key)'],
  ['member', 'plan', 'setPlan'],
  ['form', 'form.plan', 'key=>set("plan",key)']
]) {
  const start = '{availablePlanKeys('+member+').map(key=>[key,PLANS[key]]).map(([key,pl])=>(';
  if (!webApp.includes(start)) throw Error('Missing web supplier plan list: '+member);
  webApp = webApp.replace(start, () => '{offersFor('+member+') ? <PlanOfferCards member={'+member+'} selected={'+selected+'} onSelect={'+onSelect+'} cfg={cfg}/> : '+start.slice(1));
}
webApp = webApp.replace('useState(()=>availablePlanKeys(props.member)[0])', 'useState(()=>selectablePlanKeys(props.member)[0])')
  .replace('{availablePlanKeys(props.member).map(key=>', '{offersFor(props.member) ? <PlanOfferCards member={props.member} selected={plan} onSelect={setPlan} cfg={cfg}/> : availablePlanKeys(props.member).map(key=>');
fs.writeFileSync(path, 'import "./supplier-offers.css";\n' + webApp);
fs.writeFileSync('src/supplier-offers.css', `
.supplier-offers{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px;margin:12px 0;background:#092723;padding:12px;border-radius:20px}
.supplier-offer{--rim:#aabed4;--glow:#eaf4ff;--surface:#142b42;appearance:none;display:flex;flex-direction:column;align-items:center;gap:7px;min-width:0;padding:16px 10px;border:2px solid var(--rim);border-radius:15px;background:linear-gradient(145deg,var(--surface),#091a1d);box-shadow:inset 0 0 12px #ffffff21;color:var(--glow);font:inherit;cursor:pointer;text-align:center}
.supplier-offer-basic{--rim:#94c6d7;--glow:#e5f7fc;--surface:#16495d}
.supplier-offer-premium{--rim:#c3a7cc;--glow:#faeffc;--surface:#533453}
.supplier-offer-vip{--rim:#e0ba67;--glow:#fff0c2;--surface:#624816}
.supplier-offer-elite{--rim:#d4a74a;--glow:#ffecb1;--surface:#5a3b0d}
.supplier-offer-supplier_banner{--rim:#e2bb63;--glow:#ffeab2;--surface:#114d39}
.supplier-offer[aria-pressed="true"]{box-shadow:inset 0 0 12px #ffffff26,0 0 0 2px var(--glow)}
.supplier-offer:focus-visible{outline:2px solid white;outline-offset:3px}
.supplier-offer-mark{display:grid;place-items:center;width:38px;height:38px;border:1px solid var(--rim);border-radius:50%;font-size:23px}
.supplier-offer-price{font-size:1.35rem;font-weight:900}
.supplier-offer-benefits{display:grid;gap:6px;width:100%;margin:4px 0;font-size:.82rem}
.supplier-offer-benefits>span{padding:6px 4px;border-radius:7px;background:#ffffff13}
.supplier-offer-action{margin-top:auto;padding:4px 10px;border-radius:8px;background:var(--glow);color:#13232a;font-size:.8rem;font-weight:800}
`);

// Bounded plans create products through the transactional callable; owner edits stay direct.
const ownerPath = 'src/catalog-owner.jsx';
let ownerApp = fs.readFileSync(ownerPath,'utf8');
const changeQuotaSource = (source, from, to) => {
  if (source.split(from).length !== 2) throw Error('Missing catalog quota anchor: '+from);
  return source.replace(from, () => to);
};
ownerApp = 'import { getFunctions, httpsCallable } from "firebase/functions";\n' + ownerApp;
ownerApp = changeQuotaSource(ownerApp,'const [catalogAccess,setCatalogAccess]=useState(null);',
  'const [catalogAccess,setCatalogAccess]=useState(null);\n  const [productLimit,setProductLimit]=useState(null);');
ownerApp = changeQuotaSource(ownerApp,'setCatalogAccess(accountRolePolicy.canManageCatalog(m)',
  'setProductLimit(m?.isAdmin ? null : ({company:150,elite:400})[plan] ?? null);setCatalogAccess(accountRolePolicy.canManageCatalog(m)');
ownerApp = changeQuotaSource(ownerApp,'if(!business)return alert("لا يوجد نشاط معتمد");',
  'if(!business)return alert("لا يوجد نشاط معتمد");\n    if(!editingProduct && productLimit!==null && products.length>=productLimit) return alert("وصلت للحد الأقصى للباقة: "+productLimit+" منتج");');
ownerApp = changeQuotaSource(ownerApp,
  '        await setDoc(doc(db,"catalogProducts",id),{...data,approvalStatus:"approved",active:true,featured:false,createdAt:serverTimestamp()});',
  `        if(productLimit!==null){
          const {ownerId,businessId,updatedAt,...product}=data;
          await httpsCallable(getFunctions(db.app),"createCatalogProduct")({id,businessId,product});
        }else{
          await setDoc(doc(db,"catalogProducts",id),{...data,approvalStatus:"approved",active:true,featured:false,ownerHidden:false,createdAt:serverTimestamp()});
        }`);
fs.writeFileSync(ownerPath,ownerApp);
const rulesPath = 'firestore.rules';
const quotaRules = fs.readFileSync(rulesPath,'utf8');
const productsMatch = quotaRules.indexOf('match /catalogProducts/');
if (productsMatch < 0) throw Error('Missing catalog product rules');
const productRules = changeQuotaSource(quotaRules.slice(productsMatch),
  '|| (signedIn() && catalogEligible()\n          && request.resource.data.ownerId',
  `|| (signedIn() && catalogEligible()
          && !(get(memberDoc(request.auth.uid)).data.get('plan',
            get(memberDoc(request.auth.uid)).data.get('type', 'starter')) in ['company', 'elite'])
          && request.resource.data.ownerId`);
fs.writeFileSync(rulesPath, quotaRules.slice(0,productsMatch)+productRules);
const quotaTestsPath = 'scripts/test-firestore-rules.js';
const quotaTests = fs.readFileSync(quotaTestsPath,'utf8');
fs.writeFileSync(quotaTestsPath, changeQuotaSource(quotaTests,
  '    await assertSucceeds(deleteDoc(doc(bob, "catalogProducts", "bob-product-1")));',
  `    await assertSucceeds(deleteDoc(doc(bob, "catalogProducts", "bob-product-1")));
    const quotaProduct = {ownerId:"bob",businessId:"bob",name:"Quota",categoryId:"ceramic",active:true,featured:false,approvalStatus:"approved"};
    for (const plan of ["company","elite","supplier_banner"]) {
      await assertSucceeds(updateDoc(doc(admin,"members","bob"),{plan,accountKind:"supplier"}));
      const productRef=doc(bob,"catalogProducts","quota-"+plan);
      if (plan==="supplier_banner") await assertSucceeds(setDoc(productRef,quotaProduct));
      else await assertFails(setDoc(productRef,quotaProduct));
    }`));
