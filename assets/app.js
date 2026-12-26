/* افحصها، محرك الفحص. كله بيشتغل جوه المتصفح. */
'use strict';
(function () {
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

/* ---------------- أدوات ---------------- */
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
const shardId = (host) => (fnv1a(host) % 256).toString(16).padStart(2, '0');
const normHost = (h) => String(h || '').trim().toLowerCase().replace(/^\.+|\.+$/g, '').replace(/^www\./, '');
const DAY = 86400000;

function normText(s) {
  return String(s || '').toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
    .replace(/\s+/g, ' ');
}

const MULTI = new Set(('com.eg gov.eg edu.eg org.eg net.eg mil.eg sch.eg sci.eg com.sa gov.sa com.ae gov.ae co.uk org.uk gov.uk ac.uk com.tr gov.tr com.kw com.qa com.bh com.om com.jo com.lb co.il org.il com.br com.au co.za co.in com.mx com.ar com.co com.pe com.ng co.ke co.jp ne.jp or.jp co.kr com.cn com.hk com.sg com.my co.id in.th com.ph com.vn com.pk com.bd com.ua co.nz com.do com.gt com.ec').split(' '));

function splitHost(host) {
  const labels = String(host || '').toLowerCase().split('.').filter(Boolean);
  if (labels.length < 2) return { labels, sld: labels[0] || '', suffix: '', reg: host };
  const last2 = labels.slice(-2).join('.');
  let suffix, sld;
  if (MULTI.has(last2) && labels.length >= 3) { suffix = last2; sld = labels[labels.length - 3]; }
  else { suffix = labels[labels.length - 1]; sld = labels[labels.length - 2]; }
  return { labels, sld, suffix, reg: sld + '.' + suffix };
}

const isIPv4 = (h) => /^\d{1,3}(\.\d{1,3}){3}$/.test(h);

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 9;
  let prev = new Array(n + 1), cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

const SHORTENERS = new Set('bit.ly bitly.com tinyurl.com t.co goo.gl ow.ly is.gd buff.ly cutt.ly rebrand.ly shorturl.at rb.gy s.id t.ly urlz.fr tiny.cc clck.ru v.gd qrco.de bl.ink short.io t2m.io dsc.gg snip.ly linktr.ee bio.link beacons.ai linkin.bio wa.link chat.whatsapp.com'.split(' '));
const FREE_HOSTS = ['pages.dev','workers.dev','vercel.app','netlify.app','web.app','firebaseapp.com','blogspot.com','weebly.com','wixsite.com','godaddysites.com','github.io','gitbook.io','craftum.io','systeme.io','wasmer.app','sslip.io','cpanel.site','amplify.app','glitch.me','herokuapp.com','r2.dev','000webhostapp.com','square.site','myshopify.com','ecwid.com','sites.google.com','notion.site','canva.site','framer.app','webflow.io','surge.sh','onrender.com','fly.dev','deno.dev','static.app','s3.amazonaws.com','blob.core.windows.net','storage.googleapis.com','sharepoint.com'];
const RISKY_TLD = new Set('tk ml ga cf gq cfd top icu cyou buzz sbs surl rest cam loan work click link zip mov quest monster lol xin vip win bid date download racing stream trade party gdn live best life world today site online space website club store shop xyz'.split(' '));
const RISKY_STRONG = new Set('tk ml ga cf gq cfd top icu cyou buzz sbs surl rest cam loan work click zip mov quest monster xin vip bid date download racing stream party gdn'.split(' '));

/* ---------------- البراندات ---------------- */
/* official: الدومين الرسمي. لو مش متأكد منه، سيبنا tokens بس. */
const BRANDS = [
  { ar: 'البنك الأهلي المصري', en: 'NBE', tokens: ['nbe', 'nationalbankofegypt', 'ahlybank'], official: ['nbe.com.eg'] },
  { ar: 'بنك مصر', en: 'Banque Misr', tokens: ['banquemisr', 'banque-misr', 'bmisr'], official: ['banquemisr.com'] },
  { ar: 'بنك القاهرة', en: 'Banque du Caire', tokens: ['banquecaire', 'banqueducaire'], official: [] },
  { ar: 'البنك التجاري الدولي', en: 'CIB', tokens: ['cibeg', 'cib-egypt'], official: ['cibeg.com'] },
  { ar: 'بنك الإسكندرية', en: 'AlexBank', tokens: ['alexbank'], official: ['alexbank.com'] },
  { ar: 'بنك قطر الوطني الأهلي', en: 'QNB', tokens: ['qnbalahli', 'qnbegypt'], official: ['qnb.com.eg'] },
  { ar: 'فوري', en: 'Fawry', tokens: ['fawry'], official: ['fawry.com'] },
  { ar: 'انستا باي', en: 'InstaPay', tokens: ['instapay'], official: [] },
  { ar: 'فاليو', en: 'ValU', tokens: ['valu'], official: ['valu.com'] },
  { ar: 'فودافون', en: 'Vodafone', tokens: ['vodafone', 'vodacash'], official: ['vodafone.com.eg'] },
  { ar: 'اتصالات', en: 'Etisalat', tokens: ['etisalat'], official: ['etisalat.com.eg'] },
  { ar: 'أورنج', en: 'Orange', tokens: ['orange'], official: ['orange.eg'] },
  { ar: 'المصرية للاتصالات', en: 'Telecom Egypt', tokens: ['telecomegypt', 'te-egypt'], official: ['te.eg'] },
  { ar: 'أرامكس', en: 'Aramex', tokens: ['aramex'], official: ['aramex.com'] },
  { ar: 'بوسطة', en: 'Bosta', tokens: ['bosta'], official: ['bosta.co'] },
  { ar: 'ميلرز', en: 'Mylerz', tokens: ['mylerz'], official: ['mylerz.com'] },
  { ar: 'البريد المصري', en: 'Egypt Post', tokens: ['egyptpost', 'egypt-post'], official: ['egyptpost.gov.eg'] },
  { ar: 'دي إتش إل', en: 'DHL', tokens: ['dhl'], official: ['dhl.com'] },
  { ar: 'فيديكس', en: 'FedEx', tokens: ['fedex'], official: ['fedex.com'] },
  { ar: 'أمازون مصر', en: 'Amazon', tokens: ['amazon'], official: ['amazon.eg', 'amazon.com'] },
  { ar: 'نون', en: 'Noon', tokens: ['noon'], official: ['noon.com'] },
  { ar: 'جوميا', en: 'Jumia', tokens: ['jumia'], official: ['jumia.com.eg'] },
  { ar: 'دوبيزل / أوليكس', en: 'OLX / Dubizzle', tokens: ['olx', 'dubizzle'], official: ['olx.com.eg', 'dubizzle.com.eg'] },
  { ar: 'بي تك', en: 'B.TECH', tokens: ['btech', 'b-tech'], official: ['btech.com'] },
  { ar: 'طلبات', en: 'Talabat', tokens: ['talabat'], official: ['talabat.com'] },
  { ar: 'أوبر', en: 'Uber', tokens: ['uber'], official: ['uber.com'] },
  { ar: 'كريم', en: 'Careem', tokens: ['careem'], official: ['careem.com'] },
  { ar: 'باي بال', en: 'PayPal', tokens: ['paypal'], official: ['paypal.com'] },
  { ar: 'باينانس', en: 'Binance', tokens: ['binance'], official: ['binance.com'] },
  { ar: 'فيسبوك', en: 'Facebook', tokens: ['facebook', 'fb-login'], official: ['facebook.com'] },
  { ar: 'واتساب', en: 'WhatsApp', tokens: ['whatsapp', 'wa-verify'], official: ['whatsapp.com', 'wa.me'] },
  { ar: 'انستجرام', en: 'Instagram', tokens: ['instagram'], official: ['instagram.com'] },
  { ar: 'تيك توك', en: 'TikTok', tokens: ['tiktok'], official: ['tiktok.com'] },
  { ar: 'تليجرام', en: 'Telegram', tokens: ['telegram', 'telegramm'], official: ['telegram.org'] },
  { ar: 'جوجل', en: 'Google', tokens: ['google', 'gmail'], official: ['google.com', 'gmail.com'] },
  { ar: 'مايكروسوفت', en: 'Microsoft', tokens: ['microsoft', 'outlook', 'office365'], official: ['microsoft.com', 'office.com', 'live.com'] },
  { ar: 'أبل', en: 'Apple', tokens: ['apple', 'icloud'], official: ['apple.com', 'icloud.com'] },
  { ar: 'نتفليكس', en: 'Netflix', tokens: ['netflix'], official: ['netflix.com'] },
  { ar: 'روبلكس', en: 'Roblox', tokens: ['roblox'], official: ['roblox.com'] },
  { ar: 'ستيم', en: 'Steam', tokens: ['steamcommunity', 'steampowered'], official: ['steampowered.com', 'steamcommunity.com'] },
  { ar: 'مصلحة الضرائب', en: 'ETA', tokens: ['eta-gov', 'etatax'], official: ['eta.gov.eg'] },
  { ar: 'وزارة الداخلية', en: 'MOI', tokens: ['moi-gov'], official: ['moi.gov.eg'] },
  { ar: 'هيئة تنظيم الاتصالات', en: 'NTRA', tokens: ['ntra'], official: ['ntra.gov.eg'] },
  { ar: 'مصر الرقمية', en: 'Digital Egypt', tokens: ['digitalegypt'], official: ['digital.gov.eg'] },
  { ar: 'الهيئة العامة للاستثمار', en: 'GAFI', tokens: ['gafi'], official: ['gafi.gov.eg'] }
];

/* ---------------- أنماط الكلام ---------------- */
const PATTERNS = [
  { id: 'otp', title: 'طلب كود تحقق أو رقم سري', level: 'bad',
    re: /(كود|رمز|رقم)\s*(التحقق|التاكيد|التفعيل|السري|المرور)|otp|one[- ]?time (password|code)|verification code|cvv|pin code|كلمه المرور|باسورد/,
    proves: 'الأرقام دي بتتطلب عشان حد ياخد حسابك. مفيش شركة محترمة بتطلبها منك في رسالة.' },
  { id: 'card', title: 'طلب بيانات كارت أو حساب', level: 'bad',
    re: /(رقم|بيانات|تفاصيل)\s*(الكارت|البطاقه|الفيزا|الحساب|الائتمان)|بطاقه الائتمان|رقم الفيزا|حسابك البنكي|update your (card|payment)|card number/,
    proves: 'البيانات دي كفاية إن حد يسحب فلوسك.' },
  { id: 'national', title: 'طلب الرقم القومي', level: 'bad',
    re: /الرقم القومي|national id/, proves: 'الرقم القومي مش بيتطلب في رسالة أو لينك.' },
  { id: 'money', title: 'طلب تحويل فلوس على رقم', level: 'bad',
    re: /(حول|ابعت|ارسل|دفع|ادفع|transfer|send).{0,25}(فودافون كاش|فودافون|انستا|instapay|محفظه|فوري|على الرقم|to this number|western union|ويسترن)/,
    proves: 'أي حد بيطلب منك تحويل فلوس على رقم أو محفظة، ده الشكل الأساسي للنصب.' },
  { id: 'jobfee', title: 'شغل بيطلب رسوم أو مقدم', level: 'bad',
    re: /(شغل|وظيفه|فرصه عمل|عمل من البيت|راتب|مرتب|يوميه|work from home|job|hiring|salary).{0,60}(رسوم|مصاريف|دفع|مقدم|تامين|تسجيل|registration fee|deposit|pay)/,
    proves: 'الشغل الحقيقي مش بياخد منك فلوس عشان تشتغل.' },
  { id: 'prize', title: 'جائزة أو مكسب', level: 'warn',
    re: /مبروك|فزت|ربحت|كسبت|جائزه|جايزه|جوايز|مسابقه|اختيارك|prize|winner|you won|lottery|congratulation|claim your/,
    proves: 'الجوايز اللي بتيجي من غير ما تشترك فيها بتبقى طعم.' },
  { id: 'refund', title: 'استرداد أو مبلغ مستحق', level: 'warn',
    re: /استرداد|مستحقات|تعويض|مبلغ مستحق|استرجاع مبلغ|refund|reimburs|tax refund/,
    proves: 'حجة الاسترداد بتستخدم عشان تاخد بياناتك أو رسوم.' },
  { id: 'suspend', title: 'تهديد بإيقاف الحساب', level: 'warn',
    re: /سيتم (ايقاف|اغلاق|تعليق|حظر|الغاء)|حسابك (هيوقف|هيتقفل|موقوف|هيغلق)|ايقاف الحساب|suspend|suspended|deactivat|blocked|verify your account|تحديث بياناتك|تاكيد بياناتك|حدث بياناتك/,
    proves: 'الخوف من إيقاف الحساب بيخلي الناس تدوس بسرعة.' },
  { id: 'ship', title: 'رسوم شحن أو جمارك', level: 'warn',
    re: /(رسوم|مصاريف|دفع|سداد).{0,20}(شحن|توصيل|جمارك|بريد)|شحنه (متوقفه|محتجزه)|customs fee|shipping fee|delivery fee|parcel (held|pending)/,
    proves: 'رسوم شحن وهمية حجة شائعة لسحب بيانات الكارت.' },
  { id: 'urgent', title: 'استعجال', level: 'warn',
    re: /فورا|فى الحال|حالا|عاجل|خلال (24|48|12) ساعه|خلال ساعات|اخر (فرصه|تحذير|يوم)|urgent|immediately|within \d+ hours|act now|last warning|expire/,
    proves: 'الاستعجال بيقلل وقت التفكير، وهو مقصود.' },
  { id: 'wa', title: 'تواصل واتساب أو تليجرام بس', level: 'warn',
    re: /(كلمنا|تواصل|ابعتلنا|راسلنا|اتصل).{0,20}(واتساب|whatsapp|تلجرام|telegram)|واتساب بس|whatsapp only|telegram only/,
    proves: 'الشركات الرسمية بترد من قنواتها الرسمية، مش من رقم واتساب شخصي.' },
  { id: 'apk', title: 'تحميل تطبيق من لينك', level: 'warn',
    re: /\.apk\b|حمل (التطبيق|الابليكيشن|البرنامج)|نصب التطبيق|install (the |this )?app/,
    proves: 'ملف تطبيق من رسالة ممكن ياخد كل حاجة على تليفونك.' },
  { id: 'linkcta', title: 'بيدفعك تدوس على لينك', level: 'info',
    re: /اضغط (هنا|على الرابط|على اللينك)|من هنا|click here|follow (this )?link/,
    proves: 'معلومة بس: اللينك نفسه هو اللي بنفحصه.' }
];

/* ---------------- استخراج اللينكات ---------------- */
const SCHEME_RE = /\bhttps?:\/\/[^\s<>"'،؛()\[\]{}]+/gi;
const BARE_RE = /(?<![\w@.\/-])(?:[a-z0-9\u0621-\u064a](?:[a-z0-9\u0621-\u064a-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}(?::\d{2,5})?(?:\/[^\s<>"'،؛()\[\]{}]*)?/gi;

function extractUrls(text) {
  const out = [];
  const seen = new Set();
  const push = (raw) => {
    let s = raw.replace(/[.,;:!?»«"')]+$/, '');
    let u;
    try { u = new URL(/^https?:\/\//i.test(s) ? s : 'http://' + s); } catch { return; }
    if (!u.hostname || !u.hostname.includes('.') || isIPv4(u.hostname) === false && !u.hostname.includes('.')) return;
    const key = u.hostname.toLowerCase() + u.pathname;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ raw: s, url: u });
  };
  let m;
  const noScheme = text.replace(SCHEME_RE, (x) => { push(x); return ' '.repeat(x.length); });
  while ((m = BARE_RE.exec(noScheme))) {
    const t = m[0];
    if (/^\d+(\.\d+)+$/.test(t)) continue;
    if (t.split('.').pop().length < 2) continue;
    push(t);
  }
  return out;
}

/* ---------------- فحص الشكل ---------------- */
function structuralFindings(u) {
  const f = [];
  const host = u.hostname.toLowerCase();
  const parts = splitHost(normHost(host));
  const add = (o) => f.push(o);

  if (isIPv4(host)) {
    add({ key: 'ip', title: 'اللينك بيستخدم IP مش اسم', level: 'bad',
      result: 'الدومين هنا رقم IP: ' + host + '. المواقع الحقيقية بستخدم أسماء.',
      proves: 'الأرقام بستخدم عشان مفيش دومين يتسجل ويبان مين وراه.' });
  }
  if (u.username || u.password) {
    add({ key: 'userinfo', title: 'علامة @ في اللينك', level: 'bad',
      result: 'اللينك فيه "@" قبل اسم الدومين الحقيقي، وده بيخلي الشكل اللي بتشوفه مش هو المكان اللي هتفتحه.',
      proves: 'حيلة قديمة بتخلي اللينك يبان كأنه موقع تاني.' });
  }
  if (u.port && !['80', '443', ''].includes(u.port)) {
    add({ key: 'port', title: 'بورت غريب في اللينك', level: 'warn',
      result: 'اللينك فاتح على بورت ' + u.port + ' بدل البورت العادي.',
      proves: 'المواقع العادية مش بتحدد بورت في اللينك.' });
  }
  if (/(^|\.)xn--/.test(host)) {
    add({ key: 'puny', title: 'دومين بحروف مش عادية (Punycode)', level: 'warn',
      result: 'الدومين مكتوب بكود <span dir="ltr">xn--</span>، يعني فيه حروف من لغة تانية بتتشابه مع اللاتيني.',
      proves: 'دي الطريقة اللي بيتعمل بيها دومين بيبان زي براند وهو مش هو.' });
  }
  const rawHost = (u.raw.match(/^https?:\/\/([^\/?#]+)/i) || [, ''])[1].split('@').pop();
  if (/[\u0400-\u04FF\u0370-\u03FF]/.test(rawHost)) {
    add({ key: 'cyr', title: 'حروف سيريلية أو يونانية في الدومين', level: 'bad',
      result: 'الدومين فيه حروف من أبجدية تانية بتتشابه مع الحروف اللاتينية.',
      proves: 'ده تشابه مقصود عشان يخدع العين.' });
  }
  if (parts.labels.length >= 5) {
    add({ key: 'subs', title: 'عدد كبير من الدومينات الفرعية', level: 'warn',
      result: 'اللينك فيه ' + parts.labels.length + ' أجزاء قبل آخر نقطة.',
      proves: 'بيتستخدم عشان يدارى الدومين الحقيقي في آخر اللينك.' });
  }
  const shortener = SHORTENERS.has(parts.reg) || SHORTENERS.has(normHost(host));
  if (shortener) {
    add({ key: 'short', title: 'لينك مختصر', level: 'warn',
      result: 'الدومين <span dir="ltr">' + parts.reg + '</span> بيختصر لينكات، يعني الوجهة الحقيقية مستخبية.',
      proves: 'مش بنعرف نوصل للموقع الحقيقي من غير ما نفتحه، وإحنا مش بنفتح.' });
  }
  const free = FREE_HOSTS.find((h) => host === h || host.endsWith('.' + h));
  if (free && host !== free) {
    add({ key: 'freehost', title: 'مستضاف على دومين مجاني', level: 'warn',
      result: 'الموقع ده جوه <span dir="ltr">' + free + '</span>، استضافة مجانية بيستخدمها أي حد في دقايق.',
      proves: 'الشركات بتشتري دومين باسمها، مش بتستخدم دومين مجاني.' });
  }
  if (RISKY_TLD.has(parts.suffix)) {
    add({ key: 'tld', title: 'امتداد مش شائع', level: RISKY_STRONG.has(parts.suffix) ? 'warn' : 'info',
      result: 'الامتداد <span dir="ltr">.' + parts.suffix + '</span> رخيص أو مجاني وسهل التسجيل، وبيتستخدم كتير في النصب.',
      proves: 'الامتداد لوحده مش دليل، بس بيقلل الثقة.' });
  }
  if (/[?&](url|u|q|to|target|redirect|redirect_uri|continue|next|dest|destination|link|goto|r)=/i.test(u.search)) {
    add({ key: 'redir', title: 'بارامتر تحويل جوه اللينك', level: 'warn',
      result: 'اللينك شايل لينك تاني جواه في الجزء اللي بعد علامة الاستفهام.',
      proves: 'الوجهة الحقيقية مش اللي مكتوبة قدامك.' });
  }
  const hyphens = parts.sld.split('-').length - 1;
  if (hyphens >= 3) {
    add({ key: 'hyphen', title: 'شرطات كتير في الاسم', level: 'info',
      result: 'اسم الدومين فيه ' + hyphens + ' شرطات.',
      proves: 'أسماء الشركات الحقيقية مش بتتشكل كده عادة.' });
  }
  return { findings: f, parts };
}

/* ---------------- تشابه البراندات ---------------- */
function brandFindings(host, parts) {
  const f = [];
  const h = normHost(host);
  const reg = parts.reg;
  const labels = parts.labels;

  for (const b of BRANDS) {
    const officialMatch = b.official.find((o) => reg === o || h === o || h.endsWith('.' + o));
    if (officialMatch) {
      f.push({ key: 'brand-ok-' + b.en, title: 'البراند: ' + b.ar, level: 'ok',
        result: 'الدومين ده هو الدومين الرسمي لـ' + b.ar + ' (<span dir="ltr">' + officialMatch + '</span>).',
        proves: 'الاسم مطابق للدومين الرسمي المسجل.' });
      return f;
    }
  }

  for (const b of BRANDS) {
    const officialMatch = b.official.find((o) => reg === o || h === o || h.endsWith('.' + o));
    if (officialMatch) continue;
    const token = b.tokens.find((t) => labels.some((l) => l === t || (l.startsWith(t) && l.length - t.length >= 3) || (l.endsWith(t) && l.length - t.length >= 3) || l.includes('-' + t) || l.includes(t + '-')));
    if (!token) continue;
    const tokenInSub = labels.slice(0, -2).some((l) => l.includes(token));
    const officialTxt = b.official.length ? ' (<span dir="ltr">' + b.official[0] + '</span>)' : '';
    if (tokenInSub && b.official.length) {
      f.push({ key: 'brand-sub-' + b.en, title: 'اسم براند في دومين تاني: ' + b.ar, level: 'bad',
        result: 'اسم ' + b.ar + ' محطوط في جزء فرعي من دومين مش بتاعهم (<span dir="ltr">' + reg + '</span>). الدومين الرسمي' + officialTxt + '.',
        proves: 'الدومين الحقيقي هو آخر جزء، والاسم اللي قدامه بيخدع.' });
      return f;
    }
    f.push({ key: 'brand-token-' + b.en, title: 'اسم براند مش على دومينه: ' + b.ar, level: 'warn',
      result: 'الدومين فيه اسم ' + b.ar + ' بس مش دومينهم الرسمي' + officialTxt + '.',
      proves: 'البراندات بتستخدم دومين واحد معروف، مش أسماء مركبة.' });
    return f;
  }

  for (const b of BRANDS) {
    for (const o of b.official) {
      const op = splitHost(o);
      if (!op.sld || op.sld.length < 4) continue;
      if (op.sld === parts.sld) {
        if (op.suffix !== parts.suffix) {
          f.push({ key: 'brand-tld-' + b.en, title: 'نفس الاسم بامتداد تاني: ' + b.ar, level: 'warn',
            result: 'الاسم <span dir="ltr">' + parts.sld + '</span> زي ' + b.ar + ' بالظبط، بس الامتداد <span dir="ltr">.' + parts.suffix + '</span> مش <span dir="ltr">.' + op.suffix + '</span>.',
            proves: 'الاسم لوحده مش كفاية، الامتداد جزء من العنوان.' });
          return f;
        }
        continue;
      }
      const d = lev(parts.sld, op.sld);
      if (d > 0 && d <= (op.sld.length > 10 ? 2 : 1)) {
        f.push({ key: 'brand-typo-' + b.en, title: 'تشابه خطير مع ' + b.ar, level: 'warn',
          result: 'الدومين <span dir="ltr">' + parts.sld + '</span> قريب جداً من <span dir="ltr">' + op.sld + '</span> (فرق حرف أو اتنين).',
          proves: 'الأسماء المتشابهة بتتعمل بنفس الشكل عشان تتصاد بالعين.' });
        return f;
      }
    }
  }
  return f;
}

/* ---------------- القوائم ---------------- */
const feed = { op: null, shards: new Map(), meta: null };

async function loadOpenPhish() {
  if (feed.op) return feed.op;
  try {
    const r = await fetch('data/openphish.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    feed.op = { urls: new Set(d.urls || []), hosts: new Set(d.hosts || []), at: d.generated_at };
  } catch (e) {
    feed.op = { error: String(e.message || e) };
  }
  return feed.op;
}

async function loadShard(id) {
  if (feed.shards.has(id)) return feed.shards.get(id);
  const p = (async () => {
    try {
      const r = await fetch('data/domains/' + id + '.txt', { cache: 'no-cache' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const t = await r.text();
      return new Set(t.split('\n').map((x) => x.trim()).filter(Boolean));
    } catch (e) {
      return { error: String(e.message || e) };
    }
  })();
  feed.shards.set(id, p);
  return p;
}

function candidates(host) {
  const h = normHost(host);
  const parts = splitHost(h);
  const out = [];
  const labels = h.split('.');
  for (let i = 0; i <= labels.length - parts.reg.split('.').length && i <= 3; i++) {
    out.push(labels.slice(i).join('.'));
  }
  return out;
}

async function feedCheck(u) {
  const findings = [];
  const host = normHost(u.hostname);
  const op = await loadOpenPhish();

  if (op.error) {
    findings.push({ key: 'op', title: 'قائمة OpenPhish', level: 'skip',
      result: 'مش قدرت أحمّل القائمة (' + esc(op.error) + ').',
      proves: 'من غير القائمة مش بنعرف لو اللينك ده معروف.',
      src: 'https://openphish.com/feed.txt' });
  } else {
    let hit = null;
    if (op.hosts.has(host)) hit = 'الدومين ده موجود في القائمة';
    if (!hit) {
      const norm = (x) => { try { const y = new URL(x); return (y.protocol + '//' + normHost(y.hostname) + y.pathname.replace(/\/+$/, '') + y.search).toLowerCase(); } catch { return ''; } };
      const mine = norm(u.href);
      for (const x of op.urls) { if (x === mine) { hit = 'اللينك ده نفسه موجود في القائمة'; break; } }
    }
    if (hit) {
      findings.push({ key: 'op', title: 'قائمة OpenPhish', level: 'bad',
        result: hit + '.',
        proves: 'القائمة دي بتتجمع من تحليل روابط نصب شغالة، والوجود فيها معناه إن حد اتأكد إنها بتستهدف الناس.',
        src: 'https://openphish.com/feed.txt، اتحدثت ' + fmtDate(op.at) });
    } else {
      findings.push({ key: 'op', title: 'قائمة OpenPhish', level: 'ok',
        result: 'اللينك مش موجود في القائمة (عدد الروابط اللي اتفحصت: ' + op.urls.size + ').',
        proves: 'غياب اللينك من قائمة مش معناه إنه سليم، بس معناه إنه مش مسجل فيها.',
        src: 'https://openphish.com/feed.txt، اتحدثت ' + fmtDate(op.at) });
    }
  }

  const cands = candidates(host);
  const ids = [...new Set(cands.map(shardId))];
  const loaded = await Promise.all(ids.map(loadShard));
  const okSets = loaded.filter((s) => s instanceof Set);
  if (!okSets.length) {
    findings.push({ key: 'pa', title: 'قائمة Phishing Army', level: 'skip',
      result: 'مش قدرت أحمّل ملف القائمة.', proves: 'من غير القائمة الفحص ده مشتغلش.' });
  } else {
    let hitHost = null;
    for (const c of cands) {
      for (const s of okSets) { if (s.has(c)) { hitHost = c; break; } }
      if (hitHost) break;
    }
    if (hitHost) {
      const isParent = hitHost !== host;
      findings.push({ key: 'pa', title: 'قائمة Phishing Army', level: isParent ? 'warn' : 'bad',
        result: isParent ? 'الدومين الأعلى <span dir="ltr">' + esc(hitHost) + '</span> موجود في القائمة (يعني الدومين ده وأي حاجة تحته).' : 'الدومين <span dir="ltr">' + esc(hitHost) + '</span> موجود في القائمة.',
        proves: 'قائمة مجتمعية بدومينات اتسجلت في حملات نصب.',
        src: 'https://phishing.army/download/phishing_army_blocklist_extended.txt' });
    } else {
      findings.push({ key: 'pa', title: 'قائمة Phishing Army', level: 'ok',
        result: 'الدومين وأعلى منه مش موجودين في القائمة.',
        proves: 'مش مسجل في القائمة المجتمعية، وده مش ضمان.',
        src: 'https://phishing.army/download/phishing_army_blocklist_extended.txt' });
    }
  }
  return findings;
}

/* ---------------- RDAP ---------------- */
function parseRdap(d) {
  const ev = (d.events || []).find((e) => e.eventAction === 'registration');
  let registrar = '';
  for (const ent of d.entities || []) {
    if ((ent.roles || []).includes('registrar')) {
      const v = (ent.vcardArray || [])[1] || [];
      const fn = v.find((x) => x[0] === 'fn');
      registrar = fn ? String(fn[3]) : (ent.handle || '');
      break;
    }
  }
  const status = d.status || [];
  return { reg: ev ? ev.eventDate : null, registrar, status, handle: d.ldhName || '' };
}

async function rdapLookup(domain) {
  const tld = domain.split('.').pop();
  const urls = ['https://rdap.org/domain/' + encodeURIComponent(domain)];
  if (tld === 'com' || tld === 'net') urls.push('https://rdap.verisign.com/' + tld + '/v1/domain/' + encodeURIComponent(domain));
  let lastErr = '';
  for (const u of urls) {
    try {
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), 9000);
      const r = await fetch(u, { headers: { Accept: 'application/rdap+json' }, signal: ctl.signal, redirect: 'follow' });
      clearTimeout(to);
      if (r.status === 404) {
        const b = await r.json().catch(() => null);
        if (b && /no rdap service/i.test(b.title || '')) return { noService: true };
        return { notFound: true };
      }
      if (!r.ok) { lastErr = 'HTTP ' + r.status; continue; }
      const d = await r.json();
      if (!d || (!d.events && !d.ldhName)) { lastErr = 'رد غير مفهوم'; continue; }
      return parseRdap(d);
    } catch (e) {
      lastErr = e.name === 'AbortError' ? 'اتأخر الرد' : String(e.message || e);
    }
  }
  return { error: lastErr || 'فشل الاتصال' };
}

async function domainAgeFindings(parts) {
  const dom = parts.reg;
  const r = await rdapLookup(dom);
  const f = [];
  const src = 'https://rdap.org/domain/' + dom;

  if (r.noService) {
    f.push({ key: 'age', title: 'عمر الدومين (RDAP)', level: 'skip',
      result: 'مفيش سجل RDAP للامتداد <span dir="ltr">.' + parts.suffix + '</span>، فمش قادر أعرف تاريخ التسجيل.',
      proves: 'ده أقوى فحص عندنا، وغيابه معناه إن الحكم على الموقع ده أضعف.',
      src });
    return f;
  }
  if (r.notFound) {
    f.push({ key: 'age', title: 'عمر الدومين (RDAP)', level: 'warn',
      result: 'السجل الرسمي مش لاقي الدومين <span dir="ltr">' + esc(dom) + '</span>، يعني غالباً مش مسجل أو اتشال.',
      proves: 'لينك لدومين مش موجود في السجل حاجة غريبة لو حد بيبعتهولك دلوقتي.',
      src });
    return f;
  }
  if (r.error) {
    f.push({ key: 'age', title: 'عمر الدومين (RDAP)', level: 'skip',
      result: 'سجل النطاقات مردش (' + esc(r.error) + ').',
      proves: 'الفحص ده مشتغلش، فمش بنحسبه في صالح الموقع ولا ضده.',
      src });
    return f;
  }

  if (!r.reg) {
    f.push({ key: 'age', title: 'عمر الدومين (RDAP)', level: 'skip',
      result: 'السجل رجع بس من غير تاريخ تسجيل.',
      proves: 'مفيش تاريخ يعني مفيش حكم.', src });
  } else {
    const t = Date.parse(r.reg);
    const days = Math.floor((Date.now() - t) / DAY);
    const human = days < 1 ? 'أقل من يوم' : days < 60 ? days + ' يوم' : days < 730 ? Math.round(days / 30) + ' شهر' : Math.round(days / 365) + ' سنة';
    let level = 'ok';
    if (days < 30) level = 'bad';
    else if (days < 180) level = 'warn';
    f.push({ key: 'age', title: 'عمر الدومين (RDAP)', level,
      result: 'الدومين <span dir="ltr">' + esc(dom) + '</span> اتسجل أول مرة في ' + fmtDate(r.reg) + '، يعني عمره ' + human + '.',
      proves: 'الدومين الجديد جداً هو أقوى إشارة نصب: البنوك والمتاجر الحقيقية دوميناتها قديمة.',
      src });
  }
  if (r.registrar) {
    f.push({ key: 'registrar', title: 'مين سجل الدومين (RDAP)', level: 'info',
      result: 'المسجل: <span dir="ltr">' + esc(r.registrar) + '</span>.',
      proves: 'معلومة للتوثيق. المسجل لوحده مش دليل على نصب أو سلامة.',
      src });
  }
  if ((r.status || []).some((s) => /hold|pendingDelete|inactive/i.test(s))) {
    f.push({ key: 'hold', title: 'حالة الدومين في السجل', level: 'warn',
      result: 'السجل بيقول إن الدومين في حالة: <span dir="ltr">' + esc((r.status || []).join(', ')) + '</span>.',
      proves: 'الحالات دي معناها إن الدومين متوقف أو قرب يتشال.', src });
  }
  return f;
}

/* ---------------- فحص الكلام ---------------- */
function textFindings(text, urls) {
  const f = [];
  const t = normText(text);
  const hits = [];
  for (const p of PATTERNS) {
    const m = t.match(p.re);
    if (!m) continue;
    const idx = Math.max(0, t.indexOf(m[0]));
    hits.push({ p, snippet: t.slice(Math.max(0, idx - 14), Math.min(t.length, idx + m[0].length + 14)).trim() });
  }
  for (const h of hits) {
    const hasLink = urls.length > 0;
    let level = h.p.level;
    if (level === 'info') level = 'info';
    if (hasLink && level === 'warn' && ['suspend', 'urgent', 'prize', 'refund', 'ship'].includes(h.p.id)) level = 'bad';
    f.push({ key: 'txt-' + h.p.id, title: h.p.title, level,
      result: 'الرسالة فيها: «' + esc(h.snippet) + '»',
      proves: h.p.proves });
  }
  if (!hits.length) {
    f.push({ key: 'txt-none', title: 'كلام الرسالة', level: 'ok',
      result: 'مفيش عبارات معروفة للنصب في النص.',
      proves: 'ده مش معناه إن الرسالة سليمة، بس مفيهاش الأنماط اللي بنعرفها.' });
  }

  // النص من غير اللينكات، عشان مقارنة الاسم اللي في الكلام باللينك الحقيقي
  const textOnly = text.replace(SCHEME_RE, ' ').replace(BARE_RE, ' ');
  const tOnly = normText(textOnly);

  // رقم موبايل + ادعاء إنه شركة
  const phone = text.match(/\b01[0125]\d{8}\b/);
  const claimsBrand = BRANDS.some((b) => tOnly.includes(normText(b.ar)) || tOnly.includes(b.en.toLowerCase()));
  if (phone && claimsBrand) {
    f.push({ key: 'mobile', title: 'رقم موبايل مع ادعاء شركة', level: 'warn',
      result: 'الرسالة فيها رقم موبايل (' + esc(phone[0]) + ') وبتتكلم باسم شركة.',
      proves: 'البنوك والشركات بتبعت من أسماء مرسلين رسمية، مش من أرقام موبايل شخصية.' });
  }

  // تعارض بين اسم في الكلام ولينك
  if (urls.length) {
    const linkReg = splitHost(normHost(urls[0].url.hostname)).reg;
    const mentioned = new Set();
    for (const b of BRANDS) {
      const n = normText(b.ar);
      if (tOnly.includes(n) || tOnly.includes(b.en.toLowerCase())) {
        if (b.official.length && !b.official.some((o) => linkReg === o || linkReg.endsWith('.' + o))) {
          f.push({ key: 'mismatch-' + b.en, title: 'الرسالة بتتكلم باسم ' + b.ar + ' واللينك مش بتاعهم', level: 'bad',
            result: 'النص بيقول ' + b.ar + '، واللينك رايح على <span dir="ltr">' + esc(linkReg) + '</span> بدل <span dir="ltr">' + esc(b.official[0]) + '</span>.',
            proves: 'ده أوضح شكل للانتحال: اسم كبير في الكلام، ودومين غريب في اللينك.' });
          mentioned.add(b.en);
        }
      }
    }
    const domainish = (textOnly.match(BARE_RE) || []).map((x) => splitHost(normHost(x)).reg).filter(Boolean);
    const other = [...new Set(domainish)].filter((d) => d !== linkReg);
    if (other.length) {
      f.push({ key: 'text-link', title: 'اللينك مش زي المكتوب', level: 'bad',
        result: 'النص بيذكر <span dir="ltr">' + other.map(esc).join(', ') + '</span>، واللينك الحقيقي رايح على <span dir="ltr">' + esc(linkReg) + '</span>.',
        proves: 'لما الاسم اللي بتقراه مش هو اللي هتفتحه، ده خداع مقصود.' });
    }
  }
  return f;
}

/* ---------------- التجميع ---------------- */
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fmtDate(x) {
  try { return new Date(x).toLocaleDateString('ar-EG-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' }); }
  catch { return String(x); }
}

const RANK = { bad: 0, warn: 1, skip: 2, ok: 3, info: 4 };
const LEVEL_TXT = { bad: 'خطر', warn: 'تحذير', ok: 'مفيش مشكلة', none: 'مفيش دليل', skip: 'مشتغلش', info: 'معلومة' };

const ACTIONS = {
  bad: [
    'متدوسش على اللينك تاني، ولو دخلت اقفل الصفحة على طول.',
    'لو كتبت بيانات كارت في أي مكان، اتصل بالبنك على الرقم اللي على ضهر الكارت واطلب إيقاف الكارت.',
    'لو حوّلت فلوس، كلم البنك أو المحفظة فوراً، وقدم بلاغ في مباحث الإنترنت.',
    'لو الرسالة جاية على واتساب، ابلغ الرقم نفسه في واتساب وامسح الرسالة.',
    'ابعت النتيجة دي لحد في العيلة ممكن يستلم نفس الرسالة.'
  ],
  warn: [
    'متكتبش أي بيانات لحد ما تتأكد. مفيش استعجال حقيقي في الحاجات دي.',
    'افتح موقع الشركة بنفسك من جوجل أو من التطبيق الرسمي، مش من اللينك اللي وصلك.',
    'اتصل بالشركة على الرقم الرسمي الموجود على موقعها أو على الكارت، واسألهم لو الرسالة منهم.',
    'ابحث عن اسم الموقع + كلمة "نصب" قبل ما تدفع أي حاجة.'
  ],
  none: [
    'لو هتدفع فلوس، ادفع بطريقة تقدر ترجعها (كارت أو محفظة بتقدر تعترض على العملية).',
    'اتأكد إن الدومين هو اللي الشركة بتقوله بنفسها (من موقعها الرسمي أو صفحاتها الرسمية).',
    'لو الموقع جديد أو مش معروف، اسأل حد جربه قبل ما تحط بيانات كارت.'
  ],
  thin: [
    'الدليل اللي عندي مش كفاية، فمتاخدش قراري على إنه أمان.',
    'اتصل بالشركة أو المتجر على رقم رسمي واسأل: هل الرسالة دي منكم؟',
    'لو مش متأكد، استنى. مفيش حاجة هتخلص قبل ما تتأكد.'
  ]
};

function verdictOf(findings) {
  const bad = findings.filter((f) => f.level === 'bad').length;
  const warn = findings.filter((f) => f.level === 'warn').length;
  const skip = findings.filter((f) => f.level === 'skip').length;
  if (bad) return { v: 'bad', label: 'نصب', sub: 'فيه دليل قوي. متبعتش فلوس ومتكتبش بيانات.', cls: 'v-bad' };
  if (warn) return { v: 'warn', label: 'مشبوه', sub: 'فيه علامات خطر. متعملش أي حاجة قبل ما تتأكد بنفسك.', cls: 'v-warn' };
  if (skip) return { v: 'none', label: 'مش قادر أحكم', sub: 'ملقيتش علامة خطر، بس فيه فحص مشتغلش، والدليل ناقص.', cls: 'v-none', thin: true };
  return { v: 'none', label: 'ملقيتش علامة خطر', sub: 'ملقيتش أي علامة خطر في اللي فحصته. ده مش معناه إنه آمن.', cls: 'v-ok', clean: true };
}

async function analyze(input) {
  const urls = extractUrls(input);
  const findings = [];
  if (urls.length) {
    const u = urls[0].url;
    const shim = { hostname: u.hostname, username: u.username, password: u.password, port: u.port, search: u.search, href: u.href, raw: urls[0].raw };
    const st = structuralFindings(shim);
    findings.push(...st.findings);
    findings.push(...brandFindings(u.hostname, st.parts));
    findings.push(...(await feedCheck(u)));
    findings.push(...(await domainAgeFindings(st.parts)));
    if (urls.length > 1) {
      findings.push({ key: 'more', title: 'أكتر من لينك', level: 'info',
        result: 'الرسالة فيها ' + urls.length + ' لينك. فحصت الأول: <span dir="ltr">' + esc(u.href) + '</span>.',
        proves: 'لازم تفحص كل لينك لوحده.' });
    }
  }
  const letters = input.replace(/[^\p{L}\p{N}]/gu, '');
  if (!urls.length && letters.length < 3) {
    return { input, urls, findings: [], kind: 'مش واضح',
      verdict: { v: 'none', label: 'مش قادر أحكم', sub: 'مش قادر أقرا اللي مكتوب. الصق اللينك أو نص الرسالة كامل.', cls: 'v-none', thin: true } };
  }
  findings.push(...textFindings(input, urls));
  findings.sort((a, b) => (RANK[a.level] - RANK[b.level]));
  const verdict = verdictOf(findings);
  const kind = urls.length ? (input.replace(SCHEME_RE, '').length > 60 ? 'رسالة فيها لينك' : 'لينك') : 'رسالة';
  return { input, urls, findings, verdict, kind };
}

/* ---------------- العرض ---------------- */
function render(res) {
  const { verdict: v, findings, input } = res;
  const acts = v.v === 'bad' ? ACTIONS.bad : v.v === 'warn' ? ACTIONS.warn : v.thin ? ACTIONS.thin : ACTIONS.none;
  const shown = esc(input.length > 180 ? input.slice(0, 180) + '…' : input);
  const empty = `<li class="f"><div class="f-head"><span class="dot d-skip"></span><p class="f-title">مفيش فحص اتشغل</p></div><p class="f-res">مفيش حاجة أقدر أفحصها في اللي مكتوب.</p></li>`;
  const rows = findings.length ? findings.map((f) => `
    <li class="f">
      <div class="f-head">
        <span class="dot d-${f.level}"></span>
        <p class="f-title">${esc(f.title)}</p>
        <span class="f-level l-${f.level}">${LEVEL_TXT[f.level] || ''}</span>
      </div>
      <p class="f-res">${f.result}</p>
      <p class="f-proves">بيثبت إيه: ${esc(f.proves)}</p>
      ${f.src ? `<p class="f-src">المصدر: <span dir="ltr">${esc(f.src)}</span></p>` : ''}
    </li>`).join('') : empty;

  $('#out').innerHTML = `
    <div class="vcard ${v.cls}">
      <p class="vlabel">${v.label}</p>
      <p class="vsub">${esc(v.sub)}</p>
      <p class="vwhat"><b>اللي اتحط في البحث:</b> ${shown} <span class="kind">· ${esc(res.kind)}</span></p>
    </div>
    <h2 class="sec">ليه؟ (${findings.length} فحص)</h2>
    <ul class="findings">${rows}</ul>
    <div class="actions">
      <h2 class="sec">اعمل إيه</h2>
      <ol>${acts.map((a) => `<li>${esc(a)}</li>`).join('')}</ol>
    </div>
    <div class="actions">
      <h2 class="sec">ابعت النتيجة لحد</h2>
      <p class="small">اللينك ده بيفتح نفس الفحص على تليفون اللي هتبعتهوله. النص محطوط بعد علامة # فمش بيوصل للسيرفر.</p>
      <div class="share">
        <button type="button" class="btn" id="shareBtn">شير النتيجة</button>
        <button type="button" class="btn ghost" id="copyBtn">انسخ اللينك</button>
        <span class="toast" id="toast"></span>
      </div>
      <input class="copybox" id="shareBox" readonly value="${esc(shareUrl(input))}">
    </div>`;

  $('#shareBtn').addEventListener('click', async () => {
    const url = shareUrl(input);
    if (navigator.share) {
      try { await navigator.share({ title: 'افحصها', text: 'فحصت الحاجة دي على افحصها: ' + v.label, url }); } catch {}
    } else { copy(url); }
  });
  $('#copyBtn').addEventListener('click', () => copy(shareUrl(input)));
}

function copy(txt) {
  const box = $('#shareBox');
  if (box) { box.classList.add('show'); box.select(); }
  navigator.clipboard ? navigator.clipboard.writeText(txt).then(() => toast('اتنسخ')) : (document.execCommand('copy'), toast('اتنسخ'));
}
function toast(t) { const el = $('#toast'); if (el) { el.textContent = t; setTimeout(() => (el.textContent = ''), 1800); } }

function shareUrl(input) {
  const base = location.origin + location.pathname;
  return base + '#q=' + encodeURIComponent(input);
}

/* ---------------- التشغيل ---------------- */
let busy = false;
async function run(text) {
  if (busy) return;
  const input = String(text || '').trim();
  if (!input) { $('#out').innerHTML = '<div class="card">اكتب حاجة الأول.</div>'; return; }
  busy = true;
  const btn = $('#go');
  btn.disabled = true;
  $('#out').innerHTML = '<div class="card loading"><span class="spin"></span> بيفحص… (بيسأل سجل النطاقات والقوائم)</div>';
  try {
    const res = await analyze(input);
    render(res);
  } catch (e) {
    $('#out').innerHTML = '<div class="card">حصلت مشكلة وأنا بفحص: ' + esc(String(e.message || e)) + '</div>';
  } finally {
    busy = false; btn.disabled = false;
  }
}

async function loadMeta() {
  try {
    const r = await fetch('data/meta.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const m = await r.json();
    feed.meta = m;
    $('#metaLine').textContent = 'آخر تحديث للقوائم: ' + fmtDate(m.generated_at);
    $('#sourceList').innerHTML = (m.sources || []).map((s) => `
      <div class="srcrow">
        <b>${esc(s.name)}، <span class="${s.status === 'ok' ? 'ok-state' : 'bad-state'}">${s.status === 'ok' ? 'شغال' : 'فشل'}</span></b>
        <code>${esc(s.url)}</code><br>
        <span class="small">${esc(s.note || '')}، عدد المدخلات الحالية: ${esc(String(s.entries || 0))}${s.error ? '، ' + esc(s.error) : ''}</span>
      </div>`).join('');
  } catch (e) {
    $('#metaLine').textContent = 'مش قدرت أقرا حالة القوائم.';
  }
}

function boot() {
  $('#form').addEventListener('submit', (e) => { e.preventDefault(); run($('#q').value); });
  $('#clear').addEventListener('click', () => { $('#q').value = ''; $('#out').innerHTML = ''; $('#q').focus(); });
  $$('.chip').forEach((c) => c.addEventListener('click', () => {
    const ex = EXAMPLES[c.dataset.ex];
    $('#q').value = ex;
    run(ex);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }));
  loadMeta();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  const h = location.hash;
  if (h.startsWith('#q=')) {
    const q = decodeURIComponent(h.slice(3));
    $('#q').value = q;
    $('#out').innerHTML = '<div class="shared">ده فحص اتبعتلك من حد. بيعيد الفحص دلوقتي بنفس الطريقة.</div>';
    run(q);
  }
}

const EXAMPLES = {
  phish: 'https://billing.verify-netflix.com/billing',
  sms: 'عزيزي العميل، تم إيقاف حسابك في البنك الأهلي المصري بسبب نشاط مشبوه. لتجنب إغلاق الحساب حدث بياناتك خلال 24 ساعة من هنا: http://nbe-verify.top/login',
  bank: 'https://www.banquemisr.com'
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
})();
