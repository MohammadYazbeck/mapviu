import type { Locale } from "@/lib/locale";

export const landingContent = {
  en: {
    nav: { platform: "Platform", workflow: "How it works", signIn: "Sign in", start: "Create account" },
    hero: {
      eyebrow: "A workspace for real estate brokers in Syria",
      title: "MAPIVU",
      description: "Keep your properties, client requests, and private sharing in one clear place.",
      explore: "Explore the platform",
    },
    highlights: [
      { title: "Listings in order", description: "Sales, rentals, and shared ownership in one workspace." },
      { title: "Location with context", description: "Add a pin and connect a listing to a mapped property boundary when relevant." },
      { title: "Sharing on your terms", description: "Send a property link that expires when you choose." },
    ],
    platform: {
      eyebrow: "THE PLATFORM",
      title: "Built around the work behind every property.",
      description: "From the first details to the client follow-up, MAPIVU gives brokers a practical place to keep work moving.",
      features: [
        { title: "A complete property record", description: "Keep photos, pricing, area, availability, owner details, and publication status together." },
        { title: "Private documents stay private", description: "Store property PDFs and images for your own reference without adding them to client links." },
        { title: "Requests worth remembering", description: "Record client requirements and follow up from the same broker workspace." },
        { title: "Mapped boundaries when they matter", description: "Use the map to locate a property and attach its mapped boundary when a match is available." },
      ],
    },
    sharing: {
      eyebrow: "A BETTER WAY TO PRESENT",
      title: "Give clients the property view they need.",
      description: "Share a focused listing page with its photos, details, and location. Set an expiry, then choose whether to show your contact details and exact location.",
      points: ["A link for one property, not your whole inventory", "Flexible expiry and unlimited views until it ends", "Private broker documents never appear on the shared page"],
      imageAlt: "Illustrative residential interior in a Damascus neighborhood",
    },
    workflow: {
      eyebrow: "GET STARTED",
      title: "A straightforward path from account to client link.",
      steps: [
        { number: "01", title: "Create your account", description: "Register as a broker. An administrator reviews and approves access." },
        { number: "02", title: "Organize your listings", description: "Add property details and photos, then place a pin or attach a mapped boundary if useful." },
        { number: "03", title: "Share deliberately", description: "Create a time-limited link for one property and keep internal files private." },
      ],
    },
    cta: { title: "Bring your property work together.", description: "Start with a broker account and build an organized view of your inventory.", action: "Create broker account" },
    footer: { note: "Built for real estate work in Syria.", imagery: "Photography is illustrative." },
  },
  ar: {
    nav: { platform: "المنصة", workflow: "كيف تعمل", signIn: "تسجيل الدخول", start: "إنشاء حساب" },
    hero: {
      eyebrow: "مساحة عمل للوسطاء العقاريين في سوريا",
      title: "MAPIVU",
      description: "نظّم عقاراتك وطلبات عملائك ومشاركاتك الخاصة في مكان واحد واضح.",
      explore: "اكتشف المنصة",
    },
    highlights: [
      { title: "عقارات منظّمة", description: "البيع والإيجار والحصص العقارية ضمن مساحة عمل واحدة." },
      { title: "موقع بسياق أوضح", description: "ضع دبوساً للعقار واربطه بحدوده المرسومة عند توفرها." },
      { title: "مشاركة بشروطك", description: "أرسل رابطاً لعقار محدد تنتهي صلاحيته في الوقت الذي تختاره." },
    ],
    platform: {
      eyebrow: "المنصة",
      title: "كل ما يحيط بالعقار، في مكان واحد.",
      description: "من إدخال التفاصيل الأولى إلى متابعة العميل، تمنحك MAPIVU مساحة عملية لتنظيم عملك اليومي.",
      features: [
        { title: "ملف متكامل للعقار", description: "احتفظ بالصور والأسعار والمساحة والحالة وبيانات المالك وحالة النشر معاً." },
        { title: "مستنداتك تبقى خاصة", description: "احفظ ملفات PDF والصور المرتبطة بالعقار دون إظهارها في روابط العملاء." },
        { title: "طلبات لا تُنسى", description: "سجّل متطلبات العملاء وتابعها من مساحة عمل الوسيط نفسها." },
        { title: "حدود العقارات عند الحاجة", description: "حدّد موقع العقار على الخريطة واربطه بحدوده المرسومة عند توفر تطابق مناسب." },
      ],
    },
    sharing: {
      eyebrow: "عرض أفضل للعميل",
      title: "أظهر للعميل ما يحتاج معرفته عن العقار.",
      description: "شارك صفحة واضحة تضم صور العقار وتفاصيله وموقعه. حدّد مدة صلاحية الرابط، واختر إظهار بيانات التواصل والموقع الدقيق أو إخفاءهما.",
      points: ["رابط لعقار واحد، لا لجميع عقاراتك", "زيارات غير محدودة حتى انتهاء صلاحية الرابط", "المستندات الخاصة لا تظهر في صفحة المشاركة"],
      imageAlt: "صورة توضيحية لغرفة معيشة في حي سكني بدمشق",
    },
    workflow: {
      eyebrow: "ابدأ الآن",
      title: "من إنشاء الحساب إلى مشاركة العقار بخطوات واضحة.",
      steps: [
        { number: "01", title: "أنشئ حسابك", description: "سجّل كوسيط عقاري، ثم ينتظر الحساب مراجعة الإدارة وموافقتها." },
        { number: "02", title: "نظّم عقاراتك", description: "أضف التفاصيل والصور، ثم حدّد الموقع واربط حدود العقار إذا كان ذلك مفيداً." },
        { number: "03", title: "شارك بوضوح", description: "أنشئ رابطاً مؤقتاً لعقار محدد، مع بقاء الملفات الداخلية خاصة." },
      ],
    },
    cta: { title: "اجمع عملك العقاري في مكان واحد.", description: "ابدأ بحساب وسيط وأنشئ سجلاً منظّماً لعقاراتك.", action: "إنشاء حساب وسيط" },
    footer: { note: "صُممت للعمل العقاري في سوريا.", imagery: "الصور توضيحية." },
  },
} satisfies Record<Locale, unknown>;
