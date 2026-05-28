/**
 * ESMS — أداة توليد مفاتيح الترخيص
 * للمطور: احمد عبدالشكور
 * 
 * الاستخدام:
 *   node keygen.js
 *   node keygen.js --hwid ABCD-EF01-2345-6789 --days 365
 *   node keygen.js --hwid ABCD-EF01-2345-6789 --days 365 --customer "مدرسة النيل"
 */

const crypto = require('crypto');
const readline = require('readline');

// ⚠️ يجب أن يتطابق تماماً مع SALT في main.js
const SALT = 'ESMS2025AHMEDABDELSHAKOUR';

function makeKey(hwid, expiryDate) {
  const clean = hwid.replace(/-/g, '').toUpperCase().substring(0, 8);
  const raw   = clean + expiryDate + SALT;
  const sig   = crypto.createHash('md5').update(raw).digest('hex').toUpperCase().substring(0, 6);
  return `ESMS-${expiryDate}-${clean}-${sig}`;
}

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}/${m}/${day}`;
}

// ── CLI args ──────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const getArg = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : null;
};

const cliHWID     = getArg('--hwid');
const cliDays     = getArg('--days');
const cliCustomer = getArg('--customer');
const cliExpiry   = getArg('--expiry'); // YYYYMMDD مباشرة

if (cliHWID && (cliDays || cliExpiry)) {
  // وضع غير تفاعلي
  let expiryDate;
  if (cliExpiry) {
    expiryDate = cliExpiry.replace(/-/g, '');
  } else {
    const d = new Date();
    d.setDate(d.getDate() + parseInt(cliDays));
    expiryDate = d.getFullYear() + String(d.getMonth()+1).padStart(2,'0') + String(d.getDate()).padStart(2,'0');
  }

  const key = makeKey(cliHWID, expiryDate);
  const expDate = new Date(
    parseInt(expiryDate.substr(0,4)),
    parseInt(expiryDate.substr(4,2))-1,
    parseInt(expiryDate.substr(6,2))
  );

  console.log('\n══════════════════════════════════════════');
  console.log('  ESMS — مفتاح الترخيص');
  if (cliCustomer) console.log('  العميل:', cliCustomer);
  console.log('══════════════════════════════════════════');
  console.log('  HWID    :', cliHWID.toUpperCase());
  console.log('  انتهاء  :', formatDate(expDate));
  console.log('  المفتاح :', key);
  console.log('══════════════════════════════════════════\n');
  process.exit(0);
}

// ── وضع تفاعلي ────────────────────────────────────────────────────────────────
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise(res => rl.question(q, res));

async function main() {
  console.log('\n══════════════════════════════════════════');
  console.log('  ESMS — أداة توليد مفاتيح الترخيص');
  console.log('  المطور: احمد عبدالشكور');
  console.log('══════════════════════════════════════════\n');

  const hwid = (await ask('  ① Hardware ID (من شاشة التفعيل): ')).trim().toUpperCase();
  if (!hwid) { console.log('خطأ: أدخل الـ HWID'); rl.close(); return; }

  const customerName = (await ask('  ② اسم العميل/المدرسة: ')).trim();

  console.log('\n  مدة الترخيص:');
  console.log('  1) شهر واحد    (30 يوم)');
  console.log('  2) 3 أشهر      (90 يوم)');
  console.log('  3) 6 أشهر      (180 يوم)');
  console.log('  4) سنة كاملة   (365 يوم)');
  console.log('  5) سنتان        (730 يوم)');
  console.log('  6) مدة مخصصة');

  const choice = (await ask('\n  اختيارك [1-6]: ')).trim();

  let days;
  const presets = { '1': 30, '2': 90, '3': 180, '4': 365, '5': 730 };

  if (presets[choice]) {
    days = presets[choice];
  } else if (choice === '6') {
    days = parseInt(await ask('  أدخل عدد الأيام: '));
    if (isNaN(days) || days < 1) { console.log('خطأ: أدخل عدداً صحيحاً'); rl.close(); return; }
  } else {
    console.log('اختيار غير صحيح'); rl.close(); return;
  }

  const expiry = new Date();
  expiry.setDate(expiry.getDate() + days);
  const expiryDate = expiry.getFullYear() +
    String(expiry.getMonth() + 1).padStart(2, '0') +
    String(expiry.getDate()).padStart(2, '0');

  const key = makeKey(hwid, expiryDate);

  console.log('\n══════════════════════════════════════════');
  console.log('  ✅ مفتاح الترخيص جاهز');
  console.log('══════════════════════════════════════════');
  if (customerName) console.log('  العميل  :', customerName);
  console.log('  HWID    :', hwid);
  console.log('  الانتهاء:', formatDate(expiry), `(${days} يوم)`);
  console.log('\n  ► المفتاح:');
  console.log(' ', key);
  console.log('══════════════════════════════════════════');
  console.log('\n  أرسل هذا المفتاح للعميل.\n');

  rl.close();
}

main().catch(e => { console.error(e); rl.close(); });
