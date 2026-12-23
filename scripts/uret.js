// sinavarena.tr tanıtım ve SEO sitesini data/*.json'dan statik HTML olarak üretir.
// Kullanım: node scripts/uret.js            → site/   (GitHub Pages'e giden site)
//           node scripts/uret.js --onizleme → onizleme/ (Claude artifact önizlemesi: bağlantılar index.html ile)
const fs = require('fs');
const path = require('path');

const ONIZLEME = process.argv.includes('--onizleme');
const KOK = path.join(__dirname, '..');
const OUT = path.join(KOK, ONIZLEME ? 'onizleme' : 'site');
const ALAN = 'https://sinavarena.tr';
const PLAY = 'https://play.google.com/store/apps/details?id=com.corsh.sinavarena';
const playLink = (kaynak) => `${PLAY}&referrer=utm_source%3Dsinavarena.tr%26utm_medium%3Dweb%26utm_campaign%3D${kaynak}`;
const BUGUN = new Date();
const GUNCELLEME = BUGUN.toISOString().slice(0, 10);

const METIN = require('./metinler');
const oku = (f) => JSON.parse(fs.readFileSync(path.join(KOK, 'data', f), 'utf8'));
const cats = oku('kategoriler.json');
const dersler = oku('dersler.json');
const denemeler = oku('denemeler.json');
const cikmis = oku('cikmis.json');
const { havuz, kitapcik, toplam: TOPLAM_SORU = 0 } = oku('sayilar.json');
// Admin panelindeki "Web sitesi" bölümünden gelen ayarlar ve yazılar (dosya yoksa varsayılanlar).
const okuVarsa = (f, v) => { try { return oku(f); } catch { return v; } };
const AYAR = okuVarsa('site-ayarlari.json', {});
const YAZILAR = okuVarsa('yazilar.json', []);
const TAKVIM = okuVarsa('takvim.json', { osym: [], aof: [] });
// 12-01: stil/betik değişince tarayıcı önbelleği eskisini göstermesin.
const SURUM = (f) => require('crypto').createHash('md5').update(fs.readFileSync(path.join(KOK, 'src', f))).digest('hex').slice(0, 8);
const CSS_V = SURUM('style.css');
const JS_V = SURUM('site.js');
// 12-01: sınav sayfasında o sınavın rehber yazıları (AÖF yazıları üç AÖF sayfasında da), ardından genel yazılar.
const ilgiliYazilar = (slug) => {
  const kok = ['anadolu-aof', 'ata-aof', 'auzef'].includes(slug) ? 'anadolu-aof' : slug;
  return [...YAZILAR.filter((y) => y.sinav === kok), ...YAZILAR.filter((y) => !y.sinav)].slice(0, 6);
};
const ADSENSE = /^ca-pub-\d{10,20}$/.test(AYAR.adsense_client || '') ? AYAR.adsense_client : '';
const APP_STORE = /^https:\/\/apps\.apple\.com\//.test(AYAR.app_store_url || '') ? AYAR.app_store_url : '';
// Sayılar aşağı yuvarlanır ("1.596" → "1.500+"): büyük ama her zaman doğru.
const yuvarla = (n) => {
  const adim = n < 100 ? 1 : n < 1000 ? 50 : n < 10000 ? 500 : n < 1000000 ? 5000 : 50000;
  const y = Math.floor(n / adim) * adim;
  return y.toLocaleString('tr-TR') + (y < n ? '+' : '');
};
// Bir sınavın uygulamadaki içeriği tek cümlede: soru havuzu, deneme ve resmî çıkmış sınav kitapçıkları.
const icerikParcalari = (slug) => [
  havuz[slug] && `${yuvarla(havuz[slug])} soruluk soru havuzu`,
  kokDeneme[slug] && `${yuvarla(kokDeneme[slug])} deneme`,
  kitapcik[slug] && `${yuvarla(kitapcik[slug])} resmî çıkmış sınav kitapçığı`,
].filter(Boolean);
const listele = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' ve ' + a[a.length - 1] : a[0] ?? '');

const by = (s) => cats.find((c) => c.slug === s);
const kids = (s) => cats.filter((c) => c.parent === s);
const kokSlug = (s) => {
  let x = by(s) || by((s || '').split('--')[0]);
  if (!x) return null;
  while (x.parent) x = by(x.parent);
  return x.slug;
};
// Türkçe adı adres parçasına çevirir: "Çocuk Gelişimi (Lisans)" → "cocuk-gelisimi-lisans".
const slugla = (t) => t.toLocaleLowerCase('tr').replace(/[çğıöşüâî]/g, (h) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i' })[h]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// ---------------------------------------------------------------------------------------------
// 12-01: Sınav takvimi + kayan duyuru bandı. Kaynak: osym_takvim (ÖSYM, her gece), aof_sinav_takvimi, exam_categories.
const gunStr = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });
const BUGUN_STR = gunStr(new Date());
const gunFark = (t) => Math.round((Date.parse(t + 'T00:00:00Z') - Date.parse(BUGUN_STR + 'T00:00:00Z')) / 86400000);
const AOF_KURUM = { anadolu: ['Anadolu AÖF', 'anadolu-aof'], ata: ['ATA AÖF', 'ata-aof'], auzef: ['İÜ AUZEF', 'auzef'] };
const AOF_DONEM = { guz: 'güz', bahar: 'bahar', yaz: 'yaz' };
const AOF_TUR = { ara: 'ara sınavı', final: 'dönem sonu sınavı', yaz: 'yaz okulu sınavı', uc: 'üç ders sınavı', but: 'bütünleme sınavı' };
const OSYM_SAYFA = [[/^KPSS/, 'kpss'], [/^YKS/, 'yks'], [/^ALES/, 'ales'], [/^DGS$/, 'dgs'], [/^(YDS|YÖKDİL)/, 'yds'], [/^MSÜ$/, 'msu']];
function takvimOlaylari() {
  const o = [];
  const sonuc = new Map(TAKVIM.osym.filter((x) => x.tur === 'sonuc').map((x) => [x.ad + '|' + x.yil, x.tarih]));
  for (const x of TAKVIM.osym) {
    const sayfa = OSYM_SAYFA.find(([r]) => r.test(x.ad))?.[1] ?? null;
    // "İcra", "DGS" gibi kısa adlar "… sınavı" olarak yazılır ("YKS 1. Oturum (TYT)" gibi uzunlar olduğu gibi).
    const ad = /oturum|gün|sınav|test|\)$/i.test(x.ad) ? x.ad : `${x.ad} sınavı`;
    o.push({ ad, tur: x.tur, tarih: x.tarih, bitis: x.tarih, kurum: 'ÖSYM', sayfa, sonuc: x.tur === 'sinav' ? sonuc.get(x.ad + '|' + x.yil) ?? null : null });
  }
  for (const x of TAKVIM.aof) {
    const [kurum, sayfa] = AOF_KURUM[x.kurum] ?? [x.kurum, null];
    o.push({ ad: `${kurum} ${AOF_DONEM[x.donem] ?? x.donem} ${AOF_TUR[x.tur] ?? x.tur}`, tur: 'sinav', tarih: x.baslangic, bitis: x.bitis, kurum, sayfa, sonuc: null });
  }
  // Açık Lise ve Özel Güvenlik: tarih uygulamanın sınav kartından (exam_categories.exam_date).
  for (const [slug, kurum] of [['aol', 'MEB'], ['ogg', 'Emniyet Genel Müdürlüğü']]) {
    const c = cats.find((k) => k.slug === slug);
    if (c?.exam_date) o.push({ ad: `${c.name} sınavı`, tur: 'sinav', tarih: gunStr(c.exam_date), bitis: gunStr(c.exam_date), kurum, sayfa: slug, sonuc: null });
  }
  return o.sort((a, b) => a.tarih.localeCompare(b.tarih) || a.ad.localeCompare(b.ad, 'tr'));
}
const OLAYLAR = takvimOlaylari();
const SON_ACIKLANAN = OLAYLAR.filter((x) => x.tur === 'sonuc' && gunFark(x.tarih) <= 0 && gunFark(x.tarih) >= -30).reverse();
const YAKLASAN = OLAYLAR.filter((x) => x.tur === 'sinav' && gunFark(x.bitis) >= 0);
function kayanMaddeler() {
  const m = [];
  for (const x of OLAYLAR) {
    const f = gunFark(x.tarih);
    if (x.tur === 'sonuc' && f <= 0 && f >= -10) m.push({ f: Math.abs(f), ikon: '✅', metin: `${x.ad} sonuçları ${f === 0 ? 'bugün ' : ''}açıklandı` });
    else if (x.tur === 'sonuc' && f > 0 && f <= 7) m.push({ f, ikon: '🔔', metin: `${x.ad} sonuçları ${f === 1 ? 'yarın' : `${f} gün sonra`} açıklanıyor` });
    else if (x.tur === 'sinav' && f >= 0 && f <= 30) m.push({ f, ikon: '📅', metin: f === 0 ? `${x.ad} bugün` : `${x.ad}: ${f} gün kaldı` });
  }
  return m.sort((a, b) => a.f - b.f).slice(0, 12);
}
const KAYAN = kayanMaddeler();
const tarihYaz = (d) => new Date(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' });

// Yayındaki online deneme sayıları: sınav (kök kategori) ve bölüm başına.
const kokDeneme = {};
const altDeneme = {};
for (const e of denemeler) {
  const k = kokSlug(e.category);
  if (k) kokDeneme[k] = (kokDeneme[k] || 0) + 1;
  let x = by((e.category || '').split('--')[0]);
  while (x) {
    altDeneme[x.slug] = (altDeneme[x.slug] || 0) + 1;
    x = x.parent ? by(x.parent) : null;
  }
}

// ---------------------------------------------------------------------------------------------
// Sınav sayfalarının içeriği. Sayılar uygulamadaki sınav düzeniyle aynıdır
// (supabase/sinav_duzeni_msu_dgs.sql, online_kpss_plan); bilinmeyen yapı yazılmaz.
const SINAVLAR = [
  {
    slug: 'ehliyet', url: 'ehliyet-deneme-sinavi', kisa: 'EHL', renk: '#1F7BD1',
    baslik: 'Ehliyet Çıkmış Sorular ve Deneme Sınavı Çöz', h1: 'Ehliyet deneme sınavı: MEB e-Sınav düzeninde çöz',
    aciklama: 'MEB e-Sınav düzeninde 50 soruluk ehliyet deneme sınavları: trafik, ilk yardım, araç tekniği ve trafik adabı. Süreli çöz, sonucunu ve yanlışlarını anında gör.',
    giris: 'Sürücü belgesi yazılı sınavı MEB e-Sınav merkezlerinde bilgisayarda yapılır. SınavArena\'daki ehliyet denemeleri bu düzeni izler: 50 soru, 45 dakika ve aynı ders dağılımı. Her deneme bitince doğru, yanlış ve boşlarını, ders ders sonucunu görürsün.',
    yapi: { sure: 45, dersler: [['Trafik ve Çevre', 23], ['İlk Yardım', 12], ['Araç Tekniği', 9], ['Trafik Adabı', 6]], not: 'Geçme notu 70 puandır.' },
    kelimeler: ['ehliyet deneme sınavı', 'e-sınav ehliyet soruları', 'ehliyet sınav soruları çöz', 'MEB e-sınav deneme'],
  },
  {
    slug: 'anadolu-aof', url: 'anadolu-aof', kisa: 'AÖF', renk: '#E8590C',
    baslik: 'AÖF Çıkmış Sorular, Deneme Sınavı ve Ders Listeleri', h1: 'Anadolu AÖF sınavlarına hazırlan',
    aciklama: 'Anadolu Üniversitesi Açıköğretim (AÖF) ön lisans ve lisans bölümlerinin ders listeleri, sınav takvimi ve ara sınav, dönem sonu deneme sınavları.',
    giris: 'Anadolu AÖF\'te bölümünü ve dersini seçip o dersin ara sınav ve dönem sonu konularından deneme çözebilirsin. Aşağıda bütün bölümlerin resmî ders listeleri var; bölümüne dokununca dersleri yarıyıl yarıyıl görürsün.',
    yapi: { sure: 30, dersler: [['Ara Sınav Konuları', 10], ['Dönem Sonu Konuları', 10]], baslik: 'Uygulamadaki AÖF karma denemesi' },
    kelimeler: ['anadolu aöf deneme sınavı', 'aöf ders listesi', 'aöf vize final deneme', 'açıköğretim sınav hazırlık'],
  },
  {
    slug: 'ata-aof', url: 'ata-aof', kisa: 'ATA', renk: '#1E2A78',
    baslik: 'ATA AÖF Çıkmış Sorular, Deneme Sınavı ve Ders Listeleri', h1: 'ATA AÖF sınavlarına hazırlan',
    aciklama: 'Atatürk Üniversitesi Açıköğretim (ATA AÖF) bölümlerinin ders listeleri, sınav takvimi ve deneme sınavları.',
    giris: 'ATA AÖF bölümlerinin resmî ders listeleri ve sınav takvimi. Uygulamada bölümünü seçip ara sınav ve final için deneme çözebilirsin.',
    kelimeler: ['ata aöf deneme sınavı', 'ata aöf ders listesi', 'atatürk üniversitesi açıköğretim sınav'],
  },
  {
    slug: 'auzef', url: 'auzef', kisa: 'AUZ', renk: '#0E7490',
    baslik: 'AUZEF Çıkmış Sorular, Deneme Sınavı ve Ders Listeleri', h1: 'İÜ AUZEF sınavlarına hazırlan',
    aciklama: 'İstanbul Üniversitesi AUZEF ön lisans, lisans ve lisans tamamlama bölümlerinin ders listeleri, sınav takvimi ve deneme sınavları.',
    giris: 'İÜ AUZEF bölümlerinin resmî ders listeleri ve sınav takvimi. Uygulamada bölümünü seçip ara sınav ve final için deneme çözebilirsin.',
    kelimeler: ['auzef deneme sınavı', 'auzef ders listesi', 'auzef vize final'],
  },
  {
    slug: 'aol', url: 'acik-lise-deneme-sinavi', kisa: 'AÖL', renk: '#C2410C',
    baslik: 'Açık Lise Çıkmış Sorular ve Deneme Sınavı Çöz', h1: 'Açık Lise (AÖL) deneme sınavları',
    aciklama: 'MEB Açık Öğretim Lisesi sınavlarına hazırlık: çıkmış sorulardan hazırlanan karma denemeler, sınav takvimi ve resmî kaynaklar.',
    giris: 'Açık Lise denemeleri MEB\'in yayımladığı çıkmış soru kitapçıklarından hazırlanır; her kitapçık kendi tarihli denemesi olarak çözülür. Sınav tarihleri ve kesin bilgi için aol.meb.gov.tr esas alınır.',
    kelimeler: ['açık lise deneme sınavı', 'aöl çıkmış sorular', 'açık lise sınav soruları'],
  },
  {
    slug: 'iokbs', url: 'bursluluk-sinavi-deneme', kisa: 'BUR', renk: '#7C3AED',
    baslik: 'Bursluluk Sınavı (İOKBS) Çıkmış Sorular ve Deneme', h1: 'Bursluluk sınavı (İOKBS) denemeleri',
    aciklama: 'MEB İOKBS bursluluk sınavına 5, 6, 7, 8. sınıf ve lise için hazırlık: geçmiş yıl kitapçıklarından denemeler ve sınav bilgileri.',
    giris: 'Bursluluk denemeleri sınıf düzeyine göre ayrılır: 5, 6, 7, 8. sınıf ve lise. Denemeler MEB Ölçme, Değerlendirme ve Sınav Hizmetleri\'nin yayımladığı geçmiş yıl kitapçıklarına dayanır.',
    kelimeler: ['bursluluk sınavı deneme', 'iokbs deneme sınavı', 'bursluluk sınavı soruları'],
  },
  {
    slug: 'ogg', url: 'ozel-guvenlik-sinav-sorulari', kisa: 'ÖGG', renk: '#B91C1C',
    baslik: 'Özel Güvenlik Çıkmış Sorular ve Deneme Sınavı', h1: 'Özel güvenlik (ÖGG) sınavına hazırlan',
    aciklama: 'Özel güvenlik görevlisi temel eğitim sınavı için Emniyet Genel Müdürlüğü\'nün yayımladığı geçmiş dönem kitapçıklarından denemeler.',
    giris: 'Özel güvenlik denemeleri Emniyet Genel Müdürlüğü\'nün yayımladığı geçmiş dönem soru kitapçıklarına dayanır. Her dönemi ayrı bir deneme olarak çözebilirsin.',
    kelimeler: ['özel güvenlik sınav soruları', 'ögg deneme sınavı', 'özel güvenlik çıkmış sorular'],
  },
  {
    slug: 'kpss', url: 'kpss-deneme-sinavi', kisa: 'KPSS', renk: '#0F766E',
    baslik: 'KPSS Çıkmış Sorular ve Deneme Sınavı', h1: 'KPSS deneme sınavı',
    aciklama: 'KPSS Genel Yetenek - Genel Kültür düzeninde deneme: 120 soru, 130 dakika. Lisans, ön lisans ve ortaöğretim.',
    giris: 'KPSS denemeleri Genel Yetenek ve Genel Kültür testinin ders dağılımını izler. Lisans, ön lisans ve ortaöğretim düzeyleri ayrı seçilir.',
    yapi: { sure: 130, dersler: [['Türkçe', 30], ['Matematik', 30], ['Tarih', 27], ['Coğrafya', 18], ['Vatandaşlık', 9], ['Güncel Bilgiler', 6]] },
    kelimeler: ['kpss deneme sınavı', 'kpss gy gk deneme', 'kpss online deneme'],
  },
  {
    slug: 'msu', url: 'msu-deneme-sinavi', kisa: 'MSÜ', renk: '#3F6212',
    baslik: 'MSÜ Çıkmış Sorular ve Deneme Sınavı', h1: 'MSÜ deneme sınavı',
    aciklama: 'Millî Savunma Üniversitesi sınavı düzeninde deneme: Türkçe, sosyal bilimler, temel matematik ve fen bilimleri; 120 soru, 165 dakika.',
    giris: 'MSÜ denemeleri ÖSYM\'nin uyguladığı soru dağılımını izler.',
    yapi: { sure: 165, dersler: [['Türkçe', 40], ['Sosyal Bilimler', 20], ['Temel Matematik', 40], ['Fen Bilimleri', 20]] },
    kelimeler: ['msü deneme sınavı', 'msü soruları'],
  },
  {
    slug: 'dgs', url: 'dgs-deneme-sinavi', kisa: 'DGS', renk: '#9D174D',
    baslik: 'DGS Çıkmış Sorular ve Deneme Sınavı', h1: 'DGS deneme sınavı',
    aciklama: 'Dikey Geçiş Sınavı düzeninde deneme: sayısal (matematik ve geometri) ve sözel bölüm; 100 soru, 150 dakika.',
    giris: 'DGS denemeleri sayısal ve sözel bölümlerin soru dağılımını izler.',
    yapi: { sure: 150, dersler: [['Matematik', 40], ['Geometri', 10], ['Türkçe (sözel)', 50]] },
    kelimeler: ['dgs deneme sınavı', 'dgs soruları'],
  },
  {
    slug: 'yks', url: 'yks-deneme-sinavi', kisa: 'YKS', renk: '#4338CA',
    baslik: 'YKS Çıkmış Sorular ve Deneme Sınavı (TYT, AYT, YDT)', h1: 'YKS deneme sınavı',
    aciklama: 'YKS (TYT, AYT, YDT) sınavına hazırlık: sınav takvimi ve deneme sınavları.',
    giris: 'YKS bölümünde TYT, AYT ve YDT oturumları için denemeler yer alır.',
    kelimeler: ['yks deneme sınavı', 'tyt deneme', 'ayt deneme'],
  },
  {
    slug: 'lgs', url: 'lgs-deneme-sinavi', kisa: 'LGS', renk: '#B45309',
    baslik: 'LGS Çıkmış Sorular ve Deneme Sınavı', h1: 'LGS deneme sınavı',
    aciklama: 'Liselere Geçiş Sistemi (LGS) merkezî sınavına hazırlık: sınav bilgileri ve deneme sınavları.',
    giris: 'LGS bölümünde 8. sınıf merkezî sınavı için denemeler yer alır.',
    kelimeler: ['lgs deneme sınavı', 'lgs soruları'],
  },
  {
    slug: 'ales', url: 'ales-deneme-sinavi', kisa: 'ALES', renk: '#0369A1',
    baslik: 'ALES Çıkmış Sorular ve Deneme Sınavı', h1: 'ALES deneme sınavı',
    aciklama: 'Akademik Personel ve Lisansüstü Eğitim Giriş Sınavı (ALES) için sınav takvimi ve deneme sınavları.',
    giris: 'ALES bölümünde sayısal ve sözel testler için denemeler yer alır.',
    kelimeler: ['ales deneme sınavı', 'ales soruları'],
  },
  {
    slug: 'yds', url: 'yds-deneme-sinavi', kisa: 'YDS', renk: '#15803D',
    baslik: 'YDS Çıkmış Sorular ve YÖKDİL Deneme Sınavı', h1: 'YDS / YÖKDİL deneme sınavı',
    aciklama: 'Yabancı dil sınavları (YDS, YÖKDİL) için sınav takvimi ve deneme sınavları.',
    giris: 'YDS / YÖKDİL bölümünde yabancı dil sınavları için denemeler yer alır.',
    kelimeler: ['yds deneme sınavı', 'yökdil deneme'],
  },
];
// Her sınav sayfasında aranan "çıkmış sorular" ifadeleri.
const CIKMIS_KELIME = {"ehliyet":["ehliyet çıkmış sorular","ehliyet sınavı çıkmış sorular"],"anadolu-aof":["aöf çıkmış sorular","anadolu aöf çıkmış sorular","aöf vize final çıkmış sorular"],"ata-aof":["ata aöf çıkmış sorular"],"auzef":["auzef çıkmış sorular"],"aol":["açık lise çıkmış sorular"],"iokbs":["bursluluk sınavı çıkmış sorular","iokbs çıkmış sorular"],"ogg":["ögg çıkmış sorular"],"kpss":["kpss çıkmış sorular","kpss gy gk çıkmış sorular"],"msu":["msü çıkmış sorular"],"dgs":["dgs çıkmış sorular"],"yks":["yks çıkmış sorular","tyt çıkmış sorular","ayt çıkmış sorular"],"lgs":["lgs çıkmış sorular"],"ales":["ales çıkmış sorular"],"yds":["yds çıkmış sorular","yökdil çıkmış sorular"]};
for (const s of SINAVLAR) s.kelimeler = [...(CIKMIS_KELIME[s.slug] ?? []), ...s.kelimeler];
const KAYNAK = {
  ehliyet: ['MEB Ölçme, Değerlendirme ve Sınav Hizmetleri', 'https://odsgm.meb.gov.tr'],
  lgs: ['MEB Ölçme, Değerlendirme ve Sınav Hizmetleri', 'https://odsgm.meb.gov.tr'],
  iokbs: ['MEB Ölçme, Değerlendirme ve Sınav Hizmetleri', 'https://odsgm.meb.gov.tr'],
  aol: ['MEB Açık Öğretim Lisesi', 'https://aol.meb.gov.tr'],
  ogg: ['Emniyet Genel Müdürlüğü Özel Güvenlik', 'https://www.egm.gov.tr/ozelguvenlik'],
  'anadolu-aof': ['Anadolu Üniversitesi Açıköğretim', 'https://www.anadolu.edu.tr'],
  'ata-aof': ['Atatürk Üniversitesi Açıköğretim', 'https://atauni.edu.tr'],
  auzef: ['İstanbul Üniversitesi AUZEF', 'https://auzef.istanbul.edu.tr'],
};
const kaynak = (slug) => KAYNAK[slug] ?? ['ÖSYM', 'https://www.osym.gov.tr'];
const AOF = ['anadolu-aof', 'ata-aof', 'auzef'];

// AÖF bölümleri: alt kartlarının hepsi sınav türü (vize, final…) olan kategoriler.
const programlar = cats
  .filter((c) => !c.aof_tur && !c.ders_kod && kids(c.slug).length && kids(c.slug).every((k) => k.aof_tur))
  .map((p) => {
    const kok = kokSlug(p.slug);
    const ust = by(p.parent);
    return {
      ...p, kok,
      duzey: ust && ust.slug !== kok ? ust.name : (p.subtitle || '').split('·')[0].trim(),
      url: `${SINAVLAR.find((s) => s.slug === kok).url}/${slugla(p.name)}`,
      dersler: dersler.filter((d) => d.program === p.slug),
      deneme: altDeneme[p.slug] || 0,
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
for (const p of programlar) if (programlar.some((x) => x !== p && x.url === p.url)) p.url += '-' + slugla(p.duzey || 'bolum');

// ---------------------------------------------------------------------------------------------
// Üst menü: sınav adları; açıköğretim, MEB ve ÖSYM sınavları açılır gruplarda, her birinin altında
// kısa açıklama (metinler.js). Telefonda tek "Menü" düğmesinin altında bütün liste açılır.
const MENU = [
  ['ehliyet'],
  ['Açıköğretim', ['anadolu-aof', 'ata-aof', 'auzef', 'aol'], ['aof-bolumleri', 'Bütün AÖF bölümleri', 'Bölüm ya da ders koduyla ara']],
  ['MEB sınavları', ['iokbs', 'lgs']],
  ['ÖSYM sınavları', ['kpss', 'yks', 'ales', 'dgs', 'yds', 'msu']],
  ['ogg'],
];
function menuHtml(L) {
  const oge = (slug) => {
    const s = SINAVLAR.find((x) => x.slug === slug);
    return `<a class="menu-oge" href="${L(s.url)}">${rozet(s, 'mini')}<span><strong>${esc(by(slug)?.name ?? s.kisa)}</strong><small>${esc(METIN[slug]?.menu ?? '')}</small></span></a>`;
  };
  const ek = (e) => (e ? `<a class="menu-oge" href="${L(e[0])}"><span class="rozet mini ara-rozet" aria-hidden="true">⌕</span><span><strong>${e[1]}</strong><small>${e[2]}</small></span></a>` : '');
  const masa = MENU.map(([a, liste, e]) => (liste
    ? `<details class="acilir"><summary>${a}</summary><div class="acilir-panel">${liste.map(oge).join('')}${ek(e)}</div></details>`
    : `<a class="menu-link" href="${L(SINAVLAR.find((x) => x.slug === a).url)}">${esc(by(a)?.name)}</a>`)).join('');
  const tel = MENU.map(([a, liste, e]) => (liste ? `<p class="mobil-grup">${a}</p>${liste.map(oge).join('')}${ek(e)}` : oge(a))).join('');
  return `<nav class="menu" aria-label="Sınavlar">${masa}</nav>
  <details class="mobil-menu"><summary aria-label="Menü"><span></span></summary><div class="mobil-panel">${tel}<a class="menu-oge" href="${L('sss')}"><span><strong>Sık sorulan sorular</strong></span></a></div></details>`;
}

// ---------------------------------------------------------------------------------------------
// Sayfa iskeleti
function sayfa({ yol, title, desc, govde, jsonld = [], anahtar }) {
  const derinlik = yol ? yol.split('/').length : 0;
  const kok = derinlik ? '../'.repeat(derinlik) : './';
  // Önizlemede klasör bağlantıları index.html'e gider; gerçek sitede temiz adres (/klasor/).
  const L = (to) => (to ? kok + to + '/' + (ONIZLEME ? 'index.html' : '') : kok + (ONIZLEME ? 'index.html' : ''));
  const canon = `${ALAN}/${yol ? yol + '/' : ''}`;
  const html = govde(L, kok);
  const head = `<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">${anahtar ? `\n<meta name="keywords" content="${esc(anahtar.join(', '))}">` : ''}
<link rel="canonical" href="${canon}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="SınavArena">
<meta property="og:locale" content="tr_TR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canon}">
<meta property="og:image" content="${ALAN}/img/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0B1024">
<link rel="icon" href="${kok}img/ikon-192.png" type="image/png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@600;700;800&family=Source+Sans+3:wght@400;600;700&display=swap">
<link rel="stylesheet" href="${kok}style.css?v=${CSS_V}">${ADSENSE && !ONIZLEME ? `
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE}" crossorigin="anonymous"></script>` : ''}
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n')}`;
  const duyuru = AYAR.duyuru ? `<div class="duyuru"><div class="ic">${AYAR.duyuru_link ? `<a href="${esc(AYAR.duyuru_link)}">${esc(AYAR.duyuru)}</a>` : esc(AYAR.duyuru)}</div></div>
` : '';
  const kayanIc = KAYAN.map((k) => `<span class="kayan-oge"><span aria-hidden="true">${k.ikon}</span> ${esc(k.metin)}</span>`).join('');
  const kayan = KAYAN.length ? `<div class="kayan" role="region" aria-label="Sınav duyuruları">
  <a class="kayan-baslik" href="${L('sinav-takvimi')}">Sınav duyuruları</a>
  <a class="kayan-pist" href="${L('sinav-takvimi')}"><span class="kayan-ic">${kayanIc}<span class="kayan-kopya" aria-hidden="true">${kayanIc}</span></span></a>
</div>
` : '';
  const ust = `${duyuru}${kayan}<header class="ust"><div class="ic ust-ic">
  <a class="marka" href="${L('')}"><img src="${kok}img/ikon-192.png" alt="" width="34" height="34"><span>SınavArena</span></a>
  ${menuHtml(L)}
  <a class="indir-kucuk" href="${playLink('ust')}" rel="noopener">Uygulamayı indir</a>
</div></header>`;
  const alt = `<footer class="alt"><div class="ic">
  <div class="alt-ust">
    <div><a class="marka" href="${L('')}"><img src="${kok}img/ikon-192.png" alt="" width="30" height="30"><span>SınavArena</span></a>
    <p class="alt-not">Android ve iOS için sınav hazırlık uygulaması. Deneme çöz, sonucunu anında gör. Ehliyet, açıköğretim, Açık Lise, Bursluluk, Özel Güvenlik ve ÖSYM sınavları.</p></div>
    <nav class="alt-menu" aria-label="Alt menü">
      <a href="${L('ehliyet-deneme-sinavi')}">Ehliyet deneme sınavı</a>
      <a href="${L('anadolu-aof')}">Anadolu AÖF</a>
      <a href="${L('acik-lise-deneme-sinavi')}">Açık Lise</a>
      <a href="${L('aof-bolumleri')}">Bütün AÖF bölümleri</a>
      <a href="${L('sss')}">Sık sorulan sorular</a>
      <a href="${L('destek')}">Destek ve iletişim</a>
      <a href="${L('sinav-takvimi')}">Sınav takvimi</a>
${YAZILAR.length ? `      <a href="${L('yazilar')}">Yazılar</a>
` : ''}      <a href="https://rotasepeti-pixel.github.io/sinavarena/">Gizlilik politikası</a>
      <a href="https://rotasepeti-pixel.github.io/sinavarena/kullanim-kosullari.html">Kullanım koşulları</a>
      <a href="${L('icerik-kullanimi')}">İçerik kullanımı ve güvenlik</a>
    </nav>
  </div>
  <p class="beyan">SınavArena bağımsız bir sınav hazırlık uygulamasıdır. ÖSYM, MEB, Emniyet Genel Müdürlüğü, üniversiteler veya herhangi bir devlet kurumunu temsil etmez; bu kurumlarla bağlantılı değildir ve bu kurumlarca onaylanmamıştır. Sınav tarihleri, başvurular ve sonuçlar için daima resmî kaynakları esas alın: <a href="https://www.osym.gov.tr">osym.gov.tr</a>, <a href="https://odsgm.meb.gov.tr">odsgm.meb.gov.tr</a>, <a href="https://aol.meb.gov.tr">aol.meb.gov.tr</a>, <a href="https://www.egm.gov.tr/ozelguvenlik">egm.gov.tr</a>, <a href="https://www.anadolu.edu.tr">anadolu.edu.tr</a>, <a href="https://atauni.edu.tr">atauni.edu.tr</a>, <a href="https://auzef.istanbul.edu.tr">auzef.istanbul.edu.tr</a>.</p>
  ${ADSENSE ? '<p class="kucuk cerez-not">Bu sitede Google AdSense reklamları gösterilir; Google reklamları kişiselleştirmek için çerez kullanabilir. Ayrıntılar gizlilik politikasında.</p>' : ''}
  <p class="telif">© ${BUGUN.getFullYear()} SınavArena · Son güncelleme ${tarihYaz(BUGUN)}</p>
</div></footer>`;
  const body = `${ust}\n<main>${html}</main>\n${alt}\n<script src="${kok}site.js?v=${JS_V}" defer></script>`;
  // Önizlemenin ana sayfası artifact iskeletine sarılır: kendi doctype/head'i olmaz.
  if (ONIZLEME && !yol) return `${head.replace('<title>', '<meta name="claude:viewport-fit-sides" content="cover">\n<title>')}\n${body}\n`;
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${head}
</head>
<body>
${body}
</body>
</html>
`;
}

const yaz = (yol, html) => {
  const f = path.join(OUT, yol, 'index.html');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
};

const durum = (slug) => (AOF.includes(slug) ? { cls: 'hazir', yazi: `${programlar.filter((p) => p.kok === slug).length} bölüm` }
  : havuz[slug] ? { cls: 'hazir', yazi: `${yuvarla(havuz[slug])} soru` }
  : kokDeneme[slug] ? { cls: 'hazir', yazi: `${yuvarla(kokDeneme[slug])} deneme` }
  : kitapcik[slug] ? { cls: 'hazir', yazi: `${yuvarla(kitapcik[slug])} çıkmış sınav` }
  : { cls: 'yakinda', yazi: 'Hazırlanıyor' });
const sonrakiTarih = (c) => (c?.exam_date && new Date(c.exam_date) > BUGUN ? c.exam_date : null);
const kalanGun = (d) => Math.ceil((new Date(d) - BUGUN) / 86400000);

// Reklam alanı: yalnızca admin panelinde AdSense yayıncı ve birim kimliği girildiyse görünür.
const reklam = (yer) => {
  const slot = AYAR[`adsense_slot_${yer}`];
  if (!ADSENSE || !/^\d{6,20}$/.test(slot || '') || ONIZLEME) return '';
  return `<div class="reklam" aria-label="Reklam"><span>Reklam</span><ins class="adsbygoogle" style="display:block" data-ad-client="${ADSENSE}" data-ad-slot="${slot}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>`;
};
const rozet = (s, boy = '') => `<span class="rozet ${boy}" style="--r:${s.renk}" aria-hidden="true">${esc(s.kisa)}</span>`;
const indirDugme = (kaynakAdi, yazi = 'Google Play’den indir') => `<a class="indir" href="${playLink(kaynakAdi)}" rel="noopener">
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M3.6 1.8 13.8 12 3.6 22.2c-.4-.2-.6-.7-.6-1.2V3c0-.5.2-1 .6-1.2Zm11.3 11.3 2.4 2.4-11 6.3 8.6-8.7Zm3.6-3.6 2.6 1.5c.8.5.8 1.6 0 2l-2.6 1.5-2.6-2.5 2.6-2.5ZM6.3 2.2l11 6.3-2.4 2.4-8.6-8.7Z"/></svg>
  <span><small>Ücretsiz</small>${esc(yazi)}</span></a>`;
// iOS uygulaması sitede her yerde anılır; yalnızca App Store indirme bağlantısı henüz yok: soluk, tıklanamaz düğme.
const IOS_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.2-1.7-3-1.9-3.6-2-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.8 1.2 1.8 2.6 3.1 2.5 1.3-.1 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.5-3.9ZM14 5.3c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4Z"/></svg>';
const iosDugme = () => APP_STORE ? `<a class="indir" href="${esc(APP_STORE)}" rel="noopener">${IOS_SVG}<span><small>iPhone için</small>App Store’dan indir</span></a>` : `<span class="ios" aria-label="App Store sürümü yakında"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.2-1.7-3-1.9-3.6-2-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.8 1.2 1.8 2.6 3.1 2.5 1.3-.1 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.5-3.9ZM14 5.3c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4Z"/></svg><span><small>iPhone için</small>App Store</span><em>Yakında</em></span>`;

// "Çıkmış sorular" bölümü: yalnızca uygulamada gerçekten olanı söyler (kitapçık sayısı, soru havuzu);
// AÖF'lerde çıkmış soru arşivinin ders ders büyüdüğünü ve kullanıcı yüklemesini anlatır.
const cikmisAd = (s) => (by(s.slug)?.name ?? s.kisa).replace(/ \(.*\)$/, '');
function cikmisMetin(s) {
  const ad = cikmisAd(s);
  const [kurum] = kaynak(s.slug);
  const n = kitapcik[s.slug];
  if (AOF.includes(s.slug)) return [
    `${ad} çıkmış sorular, vize (ara sınav), final (dönem sonu), bütünleme ve üç ders sınavına hazırlanırken en çok aranan kaynaktır. SınavArena'da bölümünü ve dersini seçince o dersin sınav türleri ve denemeleri açılır; ${ad} çıkmış soru arşivi ders ders büyüyor.`,
    `Elinde geçmiş dönemlerden ${ad} çıkmış sorular varsa uygulamadan yükleyebilirsin: onaylanan her yükleme puan kazandırır ve o dersin çıkmış sorularını herkes için çoğaltır.`,
  ];
  if (s.slug === 'aol') return [
    'Açık Lise çıkmış sorular, MEB Açık Öğretim Lisesi\'nin geçmiş dönem sınavlarından gelir. SınavArena\'daki Açık Lise denemeleri bu çıkmış sorulardan karma olarak hazırlanır; her kitapçık için tarihli deneme çözebilirsin.',
  ];
  const ilk = havuz[s.slug] && n
    ? `${ad} çıkmış sorular uygulamada iki şekilde var: ${yuvarla(havuz[s.slug])} soruluk soru havuzundan denemeler ve ${kurum} tarafından yayımlanmış ${yuvarla(n)} resmî çıkmış sınav kitapçığı.`
    : n ? `${ad} çıkmış sorular için ${kurum} tarafından yayımlanmış geçmiş yılların ${yuvarla(n)} resmî kitapçığı uygulamada; kitapçığı açıp soruları çözebilir, cevap anahtarıyla kontrol edebilirsin.`
    : havuz[s.slug] ? `${ad} çıkmış sorular ve benzer sorulardan oluşan ${yuvarla(havuz[s.slug])} soruluk havuzdan denemeler uygulamada.`
    : `${ad} çıkmış sorular uygulamaya eklendikçe bu sayfada görünür.`;
  return [ilk, 'Çıkmış soruları çözmek; soru tipini, zorluk düzeyini ve sınavın hangi konulara ağırlık verdiğini görmenin en hızlı yoludur. Resmî kitapçıklar ve cevap anahtarları yayımlandıkları resmî sitelerde açılır; SınavArena bu dosyaların sahibi değildir.'];
}
function sinavKarti(s, L) {
  const c = by(s.slug);
  const d = durum(s.slug);
  const t = sonrakiTarih(c) || programlar.filter((p) => p.kok === s.slug).map((p) => p.exam_date).find(Boolean);
  const gun = t && new Date(t) > BUGUN ? kalanGun(t) : null;
  return `<li><a class="kart" href="${L(s.url)}">
  ${rozet(s)}
  <span class="kart-yazi"><strong>${esc(c?.name ?? s.kisa)}</strong><span>${esc(c?.subtitle ?? '')}</span></span>
  ${gun != null ? `<span class="gun">${gun} gün</span>` : ''}
  <span class="durum ${d.cls}">${d.yazi}</span>
</a></li>`;
}

// ---------------------------------------------------------------------------------------------
// Ana sayfa
const MODLAR = [
  ['Çıkmış sınavlar', 'Geçmiş yılların sınavlarını yıl yıl, gerçek süresiyle çöz; sonucun sınav biter bitmez çıkar.', 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 6a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z'],
  ['SınavArena’da bugün', 'Sonucunu bölümündekilerle paylaş; onların sonuçlarını gör, yanlış yaptıkları soruları sen de çöz.', 'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4Zm8 0c-.3 0-.7 0-1.1.1 1.2.9 2.1 2.1 2.1 3.9v2h7v-2c0-2.7-5.3-4-8-4Z'],
  ['Gerçek sınav provası', 'Dönemindeki derslerin sorularıyla, gerçek sınav düzeninde kendini dene.', 'M19 3H5a2 2 0 0 0-2 2v14l4-4h12a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm-6 9h-2V9H8V7h3V4h2v3h3v2h-3v3Z'],
  ['Tek başına çöz', 'Süreli deneme ya da istediğin konudan serbest çalışma. İşaretlediğin anda doğru cevabı görürsün.', 'M3 17.3V21h3.8L17.8 9.9l-3.7-3.7L3 17.3ZM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.7 3.7L20.7 7Z'],
];
const OZELLIKLER = [
  ['Anında sonuç', 'Deneme bitince doğru, yanlış, boş, net ve puanın; ders ders sonuç tablosuyla eksiklerin görünür; geçmiş denemelerin Raporlarım’da saklanır.'],
  ['Yanlış Defterim', 'Yanlış yaptığın her soru defterine düşer. Defteri tekrar çöz; doğru bildiklerin defterden çıkar.'],
  ['Haftalık lig', 'Her doğru cevap lig puanı kazandırır. Grubunla yarış, Bronz’dan Şampiyon ligine yüksel.'],
  ['Günlük seri', 'Her gün bir deneme ya da çalışma bitir, serin büyüsün. Çalışmadığın gün akşam bir kez hatırlatılır.'],
  ['Sınav geri sayımı', 'Sınav tarihini ekle, kalan günleri ana ekranında takip et.'],
  ['Android ve iOS', 'Android telefonda, iPhone’da ve iPad’de aynı hesapla çalış; denemelerin, serin ve Yanlış Defterin hesabında saklanır.'],
];
const SSS = [
  ['SınavArena ücretsiz mi?', 'Evet, uygulamayı ücretsiz indirip kullanabilirsin. Ücretsiz kullanımda reklam gösterilir. İsteğe bağlı Premium abonelik sınırsız sınavı, reklamsız kullanımı ve detaylı raporu açar.'],
  ['SınavArena resmî bir uygulama mı?', 'Hayır. SınavArena bağımsız bir sınav hazırlık uygulamasıdır; ÖSYM, MEB, Emniyet Genel Müdürlüğü veya üniversitelerle bağlantılı değildir. Sınav tarihleri, başvuru ve sonuçlar için resmî kurumların sitelerini esas al.'],
  ['Hangi sınavlara hazırlanabilirim?', 'Ehliyet (MEB e-Sınav), Anadolu AÖF, ATA AÖF, İÜ AUZEF, Açık Lise, Bursluluk (İOKBS) ve Özel Güvenlik sınavları için denemeler hazır. KPSS, YKS, LGS, ALES, DGS, YDS ve MSÜ için yüzlerce resmî çıkmış sınav kitapçığı uygulamada; bu sınavların deneme düzenleri hazırlanıyor.'],
  ['Çıkmış sorular uygulamada var mı?', `Evet. KPSS, YKS, ALES, DGS, YDS, LGS, MSÜ, ehliyet ve özel güvenlik için ${yuvarla(Object.values(kitapcik).reduce((a, b) => a + b, 0))} resmî çıkmış sınav kitapçığı uygulamada açılıp çözülebilir. Açık Lise, Bursluluk ve Özel Güvenlik denemeleri çıkmış sorulardan hazırlanır; AÖF çıkmış sorular arşivi ders ders büyüyor.`],
  ['Denemeler nasıl hazırlanıyor?', 'Denemeler resmî kaynaklarda açıklanan soru sayısı, süre ve puanlama yapısına göre hazırlanır. Geçmiş yıllara ait resmî kitapçıklar ve cevap anahtarları yayımlandıkları resmî sitelerde açılır; SınavArena bu dosyaların sahibi değildir.'],
  ['Arkadaşlarımla birlikte çözebilir miyim?', 'Herkes sınavını kendi telefonunda çözer. Sonucunu “SınavArena’da bugün” bölümünde paylaşabilir, arkadaşlarının yanlış yaptığı soruları sen de çözebilirsin.'],
  ['iPhone’da (iOS) var mı?', 'SınavArena Android ve iOS için bir uygulamadır; iPhone ve iPad’de de aynı hesapla çalışırsın. Android sürümü Google Play’den indirilebilir, App Store indirme bağlantısı çok yakında burada olacak.'],
  ['Hesabımı silebilir miyim?', 'Evet. Hesabını ve bütün verilerini uygulama içinden dilediğin zaman kalıcı olarak silebilirsin.'],
];
for (const x of Array.isArray(AYAR.ek_sss) ? AYAR.ek_sss : []) if (x?.soru && x?.cevap) SSS.push([x.soru, x.cevap]);
if (APP_STORE) SSS[SSS.findIndex(([q]) => q.startsWith('iPhone'))][1] = 'Evet. SınavArena Android ve iOS için bir uygulamadır; iPhone ve iPad’de App Store’dan, Android’de Google Play’den indirip aynı hesapla çalışabilirsin.';
const faqLd = (liste) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: liste.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const appLd = {
  '@context': 'https://schema.org', '@type': 'MobileApplication', name: 'SınavArena', operatingSystem: 'Android, iOS',
  applicationCategory: 'EducationalApplication', inLanguage: 'tr', url: ALAN + '/', installUrl: PLAY,
  description: 'Ehliyet, açıköğretim (AÖF, AUZEF), Açık Lise, Bursluluk, Özel Güvenlik ve ÖSYM sınavlarına hazırlananlar için online deneme sınavı ve soru çözme uygulaması.',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'TRY' },
};
const sssHtml = (liste) => `<div class="sss">${liste.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>`;
// 12-11 Ana sayfa vitrini: uygulamanın güncel ekran görüntüleri (test telefonundan, src/img/ekran-*.jpg 540x995).
const VITRIN = [
  ['ekran-soru.jpg', 'Bugün 20 soru çöz', 'Şıkkını işaretle, doğru cevabı hemen gör. Neyi bildiğini, neyi tekrar etmen gerektiğini ilk sorudan öğren.'],
  ['ekran-ders.jpg', 'Çıkmış sınavları yıl yıl çöz', 'Dersine gir, geçen yılların sınavlarını gerçek süresiyle çöz. Karışık 20 soruyla bütün yılları tek denemede tekrar et.'],
  ['ekran-anadolu.jpg', 'Her gün bir ders bitir', 'Sınava kalan gün ana ekranında. Her gün bir dersten deneme çöz, hangi derste yüzde kaç doğru yaptığını listende gör.'],
  ['ekran-sonuc.jpg', 'Sonucunu anında gör', 'Sınavı bitir; doğru, yanlış ve boşlarını, puanını ve geçip geçmediğini hemen öğren.'],
  ['ekran-sec.jpg', 'Sınavın ne olursa olsun', 'AÖF, Açık Lise, KPSS, YKS, Ehliyet… Sınavını seç, kalan günü gör, ilk denemeni hemen çöz.'],
  ['ekran-aol.jpg', 'Eksik ders bırakma', 'Açık Lise’de oturumundaki dersleri tek tek çöz; sınav gününe her dersi çalışmış olarak gir.'],
  ['ekran-ehliyet.jpg', 'Ehliyete 50 soruyla hazırlan', 'MEB e-Sınav çıkmış sorularını 45 dakikada çöz. Sınav günü karşına çıkacak düzene şimdiden alış.'],
  ['ekran-kitapcik.jpg', 'Trafik işaretleri resimli', 'Şekilli ve işaretli sorular gerçek sınavdaki gibi resimleriyle karşında.'],
  ['ekran-lgs.jpg', 'LGS sınavları yıl yıl', 'Sözel ve sayısal bölümleri ayrı ayrı, gerçek süresiyle çöz.'],
  ['ekran-kpss.jpg', 'KPSS kitapçıkları tek yerde', 'Genel Yetenek, Genel Kültür ve diğer oturumlar yıl yıl sıralı; seç ve çözmeye başla.'],
].filter(([img]) => fs.existsSync(path.join(__dirname, '..', 'src', 'img', img)));
// 12-07 "Nasıl kullanılır" turu: solda tek telefon, ekran kendiliğinden değişir; yanında/altında adımın anlatımı.
const TUR = [
  ['ekran-sec.jpg', 'Sınavını seç', 'Anadolu AÖF, ATA AÖF, AUZEF, Açık Lise, KPSS, YKS, Ehliyet… Hazırlandığın sınava dokun; soru sayısı ve sınava kalan gün listede yazar.'],
  ['ekran-anadolu.jpg', 'Bölümünü bir kez seç', 'AÖF’de bölümünü seçtiğinde derslerin yarıyıl yarıyıl ana ekranına gelir. Sınava kaç gün kaldığı en üstte, her dersin yanında son çözümün ve doğru oranın.'],
  ['ekran-ders.jpg', 'Dersine gir', 'Geçmiş yılların vize ve final sınavları yıl yıl sıralı. Karışık 20 soru ile dersin bütün yıllarından tek denemede tekrar yap.'],
  ['ekran-soru.jpg', 'Gerçek süreyle soru çöz', 'Süre sayar, sen şıkkını işaretlersin. İstersen doğru cevabı hemen gör; hatalı bulduğun soruyu tek dokunuşla bildir.'],
  ['ekran-defter.jpg', 'Yanlışların deftere düşer', 'Yanlış yaptığın her soru Yanlış Defterine kendiliğinden girer. Defteri çöz; doğru yaptıkça soru defterden düşer, defterin temizlenir.'],
  ['ekran-sonuc.jpg', 'Sonucunu anında gör', 'Sınavı bitir; doğru, yanlış ve boşlarını, puanını ve geçip geçmediğini hemen öğren.'],
  ['ekran-not.jpg', 'Notunu hesapla', 'Vize ve finaldeki doğru, yanlış ve boşlarını gir; geçme notunu ve harf notunu anında gör, dersi kaydet.'],
  ['ekran-kitapcik.jpg', 'Kitapçığı soru soru çöz', 'Ehliyet, KPSS, LGS, YKS… Geçmiş sınavları resimleriyle birlikte, süre tutarak telefonunda tek tek çöz.'],
].filter(([img]) => fs.existsSync(path.join(__dirname, '..', 'src', 'img', img)));
const turHtml = (kok) => `
<section class="tur" id="nasil-kullanilir" aria-labelledby="tur-baslik"><div class="ic">
  <div class="tur-bas"><p class="ust-etiket">Nasıl kullanılır?</p><h2 id="tur-baslik">${TUR.length} adımda SınavArena</h2></div>
  <div class="tur-govde" data-sure="5000">
    <div class="tur-sahne">
      <div class="tur-isik" aria-hidden="true"></div>
      <figure class="tel tur-tel">${TUR.map(([img, b], i) => `<img class="tur-ekran${i ? '' : ' aktif'}" src="${kok}img/${img}" alt="${esc(b)}: SınavArena ekranı" width="540" height="995"${i ? ' loading="lazy"' : ''}>`).join('')}</figure>
    </div>
    <div class="tur-anlatim">
      <div class="tur-cubuk" aria-hidden="true">${TUR.map((_, i) => `<span${i ? '' : ' class="aktif"'}><i></i></span>`).join('')}</div>
      <div class="tur-metinler" aria-live="polite">${TUR.map(([, b, a], i) => `
        <div class="tur-metin${i ? '' : ' aktif'}"${i ? ' hidden' : ''}><span class="tur-no">${String(i + 1).padStart(2, '0')} / ${String(TUR.length).padStart(2, '0')}</span><h3>${esc(b)}</h3><p>${esc(a)}</p></div>`).join('')}
      </div>
      <ol class="tur-adimlar">${TUR.map(([, b], i) => `<li><button type="button" data-i="${i}"${i ? '' : ' aria-current="step"'}><span>${i + 1}</span>${esc(b)}</button></li>`).join('')}</ol>
      <div class="tur-alt">${indirDugme('tur')}<button type="button" class="tur-dur" aria-pressed="false">Durdur</button></div>
    </div>
  </div>
</div></section>`;
const hazirSinavlar = SINAVLAR.filter((s) => kokDeneme[s.slug] || havuz[s.slug]);
const yakindaSinavlar = SINAVLAR.filter((s) => !kokDeneme[s.slug] && !havuz[s.slug]);

yaz('', sayfa({
  yol: '',
  title: 'SınavArena · Çıkmış Sorular ve Online Deneme Sınavı: Ehliyet, AÖF, KPSS',
  desc: 'Ehliyet, Anadolu AÖF, ATA AÖF, AUZEF, Açık Lise, Bursluluk ve Özel Güvenlik sınavlarına Android telefonundan ya da iPhone’undan hazırlan. Gerçek sınav düzeninde deneme çöz, sonucunu anında gör. Ücretsiz.',
  anahtar: ['çıkmış sorular', 'aöf çıkmış sorular', 'kpss çıkmış sorular', 'ehliyet çıkmış sorular', 'deneme sınavı çöz', 'online deneme sınavı', 'ehliyet deneme sınavı', 'aöf deneme sınavı', 'açık lise deneme', 'sınav hazırlık uygulaması', 'iphone sınav uygulaması', 'android deneme sınavı uygulaması'],
  jsonld: [appLd, { '@context': 'https://schema.org', '@type': 'WebSite', name: 'SınavArena', url: ALAN + '/', inLanguage: 'tr' }, faqLd(SSS)],
  govde: (L, kok) => `
<section class="hero"><div class="ic hero-ic">
  <div class="hero-yazi">
    <p class="ust-etiket">Sınav hazırlık uygulaması · Android · iOS</p>
    <h1>${esc(AYAR.hero_baslik || 'Sınavına telefondan hazırlan. Deneme çöz, sonucunu anında gör.')}</h1>
    <p class="hero-alt">${esc(AYAR.hero_alt || 'Ehliyet, açıköğretim, Açık Lise, Bursluluk ve Özel Güvenlik sınavları için gerçek sınav düzeninde denemeler; Android telefonda ve iPhone’da. Çıkmış sınavları çöz, yanlışlarını tekrar et.')}</p>
    <div class="hero-cta">${indirDugme('hero')}${iosDugme()}<a class="ikincil" href="#sinavlar">Sınavları gör</a></div>
    <ul class="hero-sayilar">
      <li><strong>${yuvarla(Math.max(TOPLAM_SORU, Object.values(havuz).reduce((a, b) => a + b, 0)))}</strong><span>soru</span></li>
      <li><strong>${yuvarla(Object.values(kitapcik).reduce((a, b) => a + b, 0))}</strong><span>resmî çıkmış sınav</span></li>
      <li><strong>${programlar.length}</strong><span>AÖF bölümü</span></li>
          </ul>
  </div>
  <div class="telefonlar" aria-hidden="true">
    <figure class="tel tel-arka"><img src="${kok}img/ekran-ehliyet.jpg" alt="" width="540" height="995" loading="lazy"></figure>
    <figure class="tel tel-on"><img src="${kok}img/ekran-anadolu.jpg" alt="" width="540" height="995"></figure>
  </div>
</div></section>
${turHtml(kok)}
<section class="blok vitrin-blok" aria-labelledby="vitrin-baslik"><div class="ic">
  <div class="vitrin">
  <div class="vitrin-ust">
    <div><h2 id="vitrin-baslik">Uygulamadan gerçek ekranlar</h2>
    <p class="blok-alt">Her gün biraz soru çöz, sınava hazır gir. Kaydır, bak, ilk denemeni bugün çöz.</p></div>
    <div class="vitrin-oklar">
      <button class="vitrin-ok onceki" type="button" aria-label="Önceki ekran" hidden><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z"/></svg></button>
      <button class="vitrin-ok sonraki" type="button" aria-label="Sonraki ekran" hidden><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M8.6 16.6 10 18l6-6-6-6-1.4 1.4 4.6 4.6z"/></svg></button>
    </div>
  </div>
    <ul class="vitrin-liste" tabindex="0" aria-label="Uygulama ekranları">${VITRIN.map(([img, b, a], i) => `
      <li class="vitrin-kart">
        <figure class="tel vitrin-tel"><img src="${kok}img/${img}" alt="SınavArena uygulamasından ekran: ${esc(b)}" width="540" height="995"${i > 1 ? ' loading="lazy"' : ''}></figure>
        <div class="vitrin-yazi"><span class="vitrin-no">${String(i + 1).padStart(2, '0')}</span><h3>${esc(b)}</h3><p>${esc(a)}</p></div>
      </li>`).join('')}
    </ul>
    <div class="vitrin-noktalar" aria-hidden="true">${VITRIN.map(() => '<span></span>').join('')}</div>
  </div>
  <div class="vitrin-cta">${indirDugme('vitrin')}${iosDugme()}</div>
</div></section>

<section class="blok" id="sinavlar"><div class="ic">
  <h2>Hangi sınava hazırlanıyorsun?</h2>
  <p class="blok-alt">Sınavına dokun; soru sayısı, süre, sınav tarihi ve uygulamada neler yapabileceğin açılır.</p>
  <p class="grup-baslik">Denemeler hazır</p>
  <ul class="kartlar">${hazirSinavlar.map((s) => sinavKarti(s, L)).join('')}</ul>
  <p class="grup-baslik">Resmî çıkmış sınavlar · denemeler hazırlanıyor</p>
  <ul class="kartlar">${yakindaSinavlar.map((s) => sinavKarti(s, L)).join('')}</ul>
</div></section>

${reklam('ust') ? `<div class="ic">${reklam('ust')}</div>` : ''}
<section class="blok ince"><div class="ic">
  <h2>Çıkmış sorular</h2>
  <p class="blok-alt">Geçmiş yılların resmî çıkmış sınav kitapçıkları ve çıkmış sorulardan hazırlanan denemeler: sınavını seç, çıkmış soruları çöz.</p>
  <ul class="etiketler cikmis-linkler">${SINAVLAR.map((x) => `<li><a href="${L(x.url)}">${esc(cikmisAd(x))} çıkmış sorular</a></li>`).join('')}</ul>
</div></section>
<section class="blok koyu"><div class="ic">
  <h2>Nasıl çözmek istersin?</h2>
  <ul class="modlar">${MODLAR.map(([b, a, d], i) => `<li style="--i:${i}"><span class="mod-ikon"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg></span><div><h3>${b}</h3><p>${a}</p></div></li>`).join('')}</ul>
</div></section>

<section class="blok"><div class="ic">
  <h2>Çalışmanı takip eden araçlar</h2>
  <ul class="ozellikler">${OZELLIKLER.map(([b, a]) => `<li><h3>${b}</h3><p>${a}</p></li>`).join('')}</ul>
</div></section>

<section class="blok ince"><div class="ic">
  <div class="aof-serit">
    <div><h2>${programlar.length} AÖF bölümünün ders listesi</h2>
    <p class="blok-alt">Anadolu AÖF, ATA AÖF ve İÜ AUZEF bölümlerinin resmî ders listeleri yarıyıl yarıyıl. Bölümünü bul, derslerini gör, uygulamada o dersten deneme çöz.</p></div>
    <a class="ikincil koyu-dugme" href="${L('aof-bolumleri')}">Bölümünü bul</a>
  </div>
</div></section>

<section class="blok"><div class="ic dar">
  <h2>Sık sorulan sorular</h2>
  ${sssHtml(SSS)}
</div></section>

<section class="son-cta"><div class="ic">
  <h2>Bugünün denemesini çöz.</h2>
  <div class="cta-satir">${indirDugme('alt')}${iosDugme()}</div>
</div></section>`,
}));

// ---------------------------------------------------------------------------------------------
// 12-13: Özel Güvenlik dönem dönem çıkmış soru sayfaları (EGM'nin yayımladığı her temel eğitim kitapçığı).
const OGG_URL = 'ozel-guvenlik-sinav-sorulari';
const OGG_DONEMLER = okuVarsa('ogg-kitapciklar.json', [])
  .map((k) => {
    const m = /(\d+)\. Dönem Temel Eğitim \(([^)]+)\)/.exec(k.title);
    return m ? { no: Number(m[1]), tarih: m[2], yil: k.year, pdf: k.booklet_url, url: `${OGG_URL}/${m[1]}-donem-temel-egitim` } : null;
  })
  .filter(Boolean)
  .sort((a, b) => b.no - a.no);
const oggListe = (L, haric) => `<ul class="bolum-liste">${OGG_DONEMLER.filter((d) => d.no !== haric).map((d) => `<li><a href="${L(d.url)}">Özel Güvenlik ${d.no}. Dönem çıkmış soruları</a><span>${esc(d.tarih)}</span></li>`).join('')}</ul>`;

// ---------------------------------------------------------------------------------------------
// Sınav sayfaları
for (const s of SINAVLAR) {
  const c = by(s.slug) || {};
  const [kurum, kurumUrl] = kaynak(s.slug);
  const d = durum(s.slug);
  const t = sonrakiTarih(c);
  const toplam = s.yapi ? s.yapi.dersler.reduce((a, [, n]) => a + n, 0) : 0;
  const bolumler = programlar.filter((p) => p.kok === s.slug);
  const altlar = kids(s.slug).filter((k) => !bolumler.some((p) => p.slug === k.slug) && !kids(k.slug).length);
  const ustDuzey = AOF.includes(s.slug) ? [...new Set(bolumler.map((p) => p.duzey).filter(Boolean))] : [];
  const sss = [
    [`${cikmisAd(s)} çıkmış sorular uygulamada var mı?`, cikmisMetin(s)[0]],
    [`${c.name} denemeleri ücretsiz mi?`, 'Uygulamayı ücretsiz indirip denemeleri çözebilirsin; ücretsiz kullanımda reklam gösterilir. İsteğe bağlı Premium reklamları kaldırır ve sınırsız sınav açar.'],
    [`${c.name} sınav tarihi ne zaman?`, c.exam_note ? `${c.exam_note} Kesin tarih ve başvuru bilgisi için ${kurum} sitesini esas al.` : `Resmî tarih açıklandığında uygulamada otomatik görünür. Kesin bilgi için ${kurum} sitesini esas al.`],
    ...(s.yapi ? [[`${c.name} denemesi kaç soru, kaç dakika?`, `Uygulamadaki ${c.name} denemesi ${toplam} soru ve ${s.yapi.sure} dakikadır: ${s.yapi.dersler.map(([a, n]) => `${a} ${n}`).join(', ')}.${s.yapi.not ? ' ' + s.yapi.not : ''}`]] : []),
  ];
  yaz(s.url, sayfa({
    yol: s.url,
    title: `${s.baslik} · SınavArena`,
    desc: s.aciklama,
    anahtar: s.kelimeler,
    jsonld: [
      faqLd(sss),
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'SınavArena', item: ALAN + '/' },
        { '@type': 'ListItem', position: 2, name: c.name, item: `${ALAN}/${s.url}/` }] },
    ],
    govde: (L) => `
<section class="sayfa-bas" style="--r:${s.renk}"><div class="ic">
  <nav class="kirinti" aria-label="Konum"><a href="${L('')}">SınavArena</a><span>›</span><span>${esc(c.name)}</span></nav>
  <div class="bas-satir">${rozet(s, 'buyuk')}<div>
    <h1>${esc(s.h1)}</h1>
    <p class="bas-alt">${esc(c.subtitle)} · <span class="durum ${d.cls}">${d.yazi}</span></p>
  </div></div>
</div></section>
<section class="blok"><div class="ic iki-sutun">
  <div class="metin">
    <p class="giris">${esc(s.giris)}</p>
    <h2>${esc(cikmisAd(s))} çıkmış sorular</h2>${cikmisMetin(s).map((p) => `<p>${esc(p)}</p>`).join('')}
    ${s.slug === 'ogg' && OGG_DONEMLER.length ? `<h2>Dönem dönem özel güvenlik çıkmış soruları</h2>
    <p>Emniyet Genel Müdürlüğü'nün yayımladığı ${OGG_DONEMLER.length} temel eğitim sınavı kitapçığı (${OGG_DONEMLER[OGG_DONEMLER.length - 1].yil}–${OGG_DONEMLER[0].yil}). Her dönemin sayfasında sınav tarihi, resmî kitapçık bağlantısı ve uygulamada nasıl çözüleceği yer alır.</p>
    ${oggListe(L)}` : ''}
    ${(METIN[s.slug]?.bolumler ?? []).map(([h, ps]) => `<h2>${esc(h)}</h2>${ps.map((p) => `<p>${esc(p)}</p>`).join('')}`).join('')}
    ${t || c.exam_note ? `<div class="tarih-kutu"><p class="kutu-etiket">Sıradaki sınav</p>${t ? `<p class="tarih-buyuk">${tarihYaz(t)} <span class="gun">${kalanGun(t)} gün</span></p>` : ''}${c.exam_note ? `<p>${esc(c.exam_note)}</p>` : ''}</div>` : ''}
    ${s.yapi ? `<h2>${esc(s.yapi.baslik ?? 'Deneme düzeni')}</h2>
    <div class="tablo-kap"><table class="tablo"><thead><tr><th scope="col">Ders</th><th scope="col" class="sayi">Soru</th></tr></thead><tbody>
    ${s.yapi.dersler.map(([a, n]) => `<tr><td>${esc(a)}</td><td class="sayi">${n}</td></tr>`).join('')}
    </tbody><tfoot><tr><th scope="row">Toplam · ${s.yapi.sure} dakika</th><td class="sayi">${toplam}</td></tr></tfoot></table></div>
    ${s.yapi.not ? `<p>${esc(s.yapi.not)}</p>` : ''}` : ''}
    ${altlar.length ? `<h2>Bölümler</h2><ul class="etiketler">${altlar.map((a) => `<li>${esc(a.name)}</li>`).join('')}</ul>` : ''}
    ${bolumler.length ? `<h2>${esc(c.name)} bölümleri ve ders listeleri</h2>
    ${(ustDuzey.length ? ustDuzey : ['']).map((duz) => `${duz ? `<h3>${esc(duz)}</h3>` : ''}<ul class="bolum-liste">${bolumler.filter((p) => !duz || p.duzey === duz).map((p) => `<li><a href="${L(p.url)}">${esc(p.name)}</a><span>${p.dersler.length} ders${p.deneme ? ' · deneme var' : ''}</span></li>`).join('')}</ul>`).join('')}` : ''}
    ${reklam('icerik')}
    <h2>Uygulamada ${esc(c.name)} için neler var?</h2>
    <ul class="tik">
      <li>Gerçek sınav düzeninde süreli denemeler ve serbest çalışma</li>
      <li>İşaretlediğin anda doğru cevap ve açıklama (serbest çalışmada)</li>
      <li>Ders ders sonuç tablosu ve Yanlış Defterim</li>
      <li>Sonucunu paylaşma ve yanlışları tekrar çözme</li>
      <li>Sınav tarihine geri sayım</li>
      <li>Android telefonda ve iPhone’da aynı hesapla çalışma</li>
    </ul>
    ${ilgiliYazilar(s.slug).length ? `<h2>${esc(c.name)} rehber yazıları</h2>
    <ul class="yazi-liste">${ilgiliYazilar(s.slug).map((y) => yaziKarti(y, L)).join('')}</ul>` : ''}
    <h2>Sık sorulan sorular</h2>
    ${sssHtml(sss)}
  </div>
  <aside class="yan">
    <div class="yan-kart">
      <p class="kutu-etiket">${esc(cikmisAd(s))} çıkmış sorular ve deneme</p>
      <p>${icerikParcalari(s.slug).length ? `${esc(c.name)} için ${listele(icerikParcalari(s.slug))} uygulamada seni bekliyor.${!kokDeneme[s.slug] && !havuz[s.slug] ? ` ${esc(c.name)} düzeninde denemeler de hazırlanıyor.` : ''}` : 'Bu bölüm hazırlanıyor; yayına girince uygulamada görünür.'}</p>
      ${indirDugme(s.slug)}${iosDugme()}
    </div>
    <div class="yan-kart sade">
      <p class="kutu-etiket">Resmî kaynak</p>
      <p><a href="${kurumUrl}" rel="noopener">${esc(kurum)}</a></p>
      <p class="kucuk">SınavArena bu kurumla bağlantılı değildir. Tarih, başvuru ve sonuçlar için resmî siteyi esas al.</p>
    </div>
  </aside>
</div></section>
<section class="blok ince"><div class="ic">
  ${reklam('alt')}
  <h2>Diğer sınavlar</h2>
  <ul class="kartlar">${SINAVLAR.filter((x) => x !== s).slice(0, 6).map((x) => sinavKarti(x, L)).join('')}</ul>
</div></section>`,
  }));
}

// Özel Güvenlik dönem sayfaları.
{
  const s = SINAVLAR.find((x) => x.slug === 'ogg');
  const c = by('ogg') || {};
  const t = sonrakiTarih(c);
  OGG_DONEMLER.forEach((d, i) => {
    const yeni = OGG_DONEMLER[i - 1];
    const eski = OGG_DONEMLER[i + 1];
    const ad = `Özel Güvenlik ${d.no}. Dönem`;
    const sss = [
      [`${ad} sınavı ne zaman yapıldı?`, `${ad} Temel Eğitim sınavı ${d.tarih} tarihinde Emniyet Genel Müdürlüğü tarafından yapıldı.`],
      [`${ad} çıkmış soruları nereden çözülür?`, `Soru kitapçığı Emniyet Genel Müdürlüğü'nün sitesinde yayımlandı. SınavArena uygulamasında bu kitapçığı soru soru çözebilir, her soruda doğru cevabı anında görebilirsin; uygulama ücretsizdir.`],
      [`${ad} kitapçığında doğru cevaplar var mı?`, `EGM'nin yayımladığı kitapçıklarda doğru seçenek işaretlidir. SınavArena'da cevabını işaretledikten sonra doğru seçeneği görürsün.`],
      ['Özel güvenlik sınavında kaç almak gerekir?', 'Özel güvenlik yazılı sınavında 100 puan üzerinden en az 60 puan alanlar başarılı sayılır. Kesin kurallar için egm.gov.tr/ozelguvenlik esas alınır.'],
    ];
    yaz(d.url, sayfa({
      yol: d.url,
      title: `${ad} Çıkmış Soruları (${d.tarih}) · SınavArena`,
      desc: `${ad} Temel Eğitim sınavı (${d.tarih}) çıkmış soruları: EGM'nin yayımladığı resmî kitapçık, soru soru çöz, doğru cevabı anında gör. Ücretsiz.`,
      anahtar: [`özel güvenlik ${d.no}. dönem soruları`, `ögg ${d.no}. dönem çıkmış sorular`, `${d.no}. dönem özel güvenlik sınav soruları`, 'özel güvenlik çıkmış sorular'],
      jsonld: [
        faqLd(sss),
        { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'SınavArena', item: ALAN + '/' },
          { '@type': 'ListItem', position: 2, name: c.name || 'Özel Güvenlik', item: `${ALAN}/${OGG_URL}/` },
          { '@type': 'ListItem', position: 3, name: `${d.no}. Dönem`, item: `${ALAN}/${d.url}/` }] },
      ],
      govde: (L) => `
<section class="sayfa-bas" style="--r:${s.renk}"><div class="ic">
  <nav class="kirinti" aria-label="Konum"><a href="${L('')}">SınavArena</a><span>›</span><a href="${L(OGG_URL)}">${esc(c.name || 'Özel Güvenlik')}</a><span>›</span><span>${d.no}. Dönem</span></nav>
  <div class="bas-satir">${rozet(s, 'buyuk')}<div>
    <h1>${esc(ad)} Temel Eğitim Sınavı Çıkmış Soruları</h1>
    <p class="bas-alt">Sınav tarihi: ${esc(d.tarih)} · Emniyet Genel Müdürlüğü</p>
  </div></div>
</div></section>
<section class="blok"><div class="ic iki-sutun">
  <div class="metin">
    <p class="giris">${esc(ad)} Temel Eğitim sınavı ${esc(d.tarih)} tarihinde yapıldı. Sınavın soru kitapçığı Emniyet Genel Müdürlüğü tarafından yayımlandı ve SınavArena uygulamasında soru soru çözülebilir.</p>
    <h2>${esc(ad)} çıkmış soruları nasıl çözülür?</h2>
    <p>SınavArena'da Özel Güvenlik bölümünü açıp ${d.no}. Dönem kitapçığını seç. Soruları gerçek sınavdaki gibi süreli çözebilir ya da her soruda cevabını işaretleyip doğru seçeneği hemen görebilirsin. Yanlış yaptığın sorular Yanlış Defterim'e düşer; sınavdan önce yalnız onları tekrar çözebilirsin.</p>
    <ul class="tik">
      <li>EGM'nin yayımladığı resmî ${d.no}. Dönem kitapçığı</li>
      <li>Soru soru çözme, doğru cevabı anında görme</li>
      <li>Süreli deneme ve 60 geçme notuna göre sonuç</li>
      <li>Yanlışlarını tekrar çözme</li>
    </ul>
    ${t ? `<div class="tarih-kutu"><p class="kutu-etiket">Sıradaki özel güvenlik sınavı</p><p class="tarih-buyuk">${tarihYaz(t)} <span class="gun">${kalanGun(t)} gün</span></p>${c.exam_note ? `<p>${esc(c.exam_note)}</p>` : ''}</div>` : ''}
    <h2>Resmî kitapçık</h2>
    <p>${esc(ad)} Temel Eğitim sınavının soru kitapçığı Emniyet Genel Müdürlüğü'nün sitesinde yayımlanmıştır: <a href="${esc(d.pdf)}" rel="noopener nofollow">EGM ${d.no}. Dönem Temel Eğitim kitapçığı (PDF)</a>. SınavArena bu dosyanın sahibi değildir ve EGM ile bağlantılı değildir.</p>
    ${reklam('icerik')}
    <h2>Diğer dönemlerin çıkmış soruları</h2>
    <p>${yeni ? `<a href="${L(yeni.url)}">← ${yeni.no}. Dönem (${esc(yeni.tarih)})</a>` : ''}${yeni && eski ? ' · ' : ''}${eski ? `<a href="${L(eski.url)}">${eski.no}. Dönem (${esc(eski.tarih)}) →</a>` : ''}</p>
    ${oggListe(L, d.no)}
    <h2>Sık sorulan sorular</h2>
    ${sssHtml(sss)}
  </div>
  <aside class="yan">
    <div class="yan-kart">
      <p class="kutu-etiket">${esc(ad)} soruları uygulamada</p>
      <p>Bu kitapçığı ve ${OGG_DONEMLER.length} dönemin tamamını telefonunda soru soru çöz, doğru cevabı anında gör.</p>
      ${indirDugme('ogg-' + d.no)}${iosDugme()}
    </div>
    <div class="yan-kart sade">
      <p class="kutu-etiket">Resmî kaynak</p>
      <p><a href="https://www.egm.gov.tr/ozelguvenlik" rel="noopener">Emniyet Genel Müdürlüğü Özel Güvenlik</a></p>
      <p class="kucuk">SınavArena bu kurumla bağlantılı değildir. Tarih, başvuru ve sonuçlar için resmî siteyi esas al.</p>
    </div>
  </aside>
</div></section>`,
    }));
  });
}

// ---------------------------------------------------------------------------------------------
// AÖF bölüm sayfaları: resmî ders listesi yarıyıl yarıyıl (her sayfanın içeriği kendine özgü).
// 12-07 AdSense "düşük değerli içerik" için bölüm sayfalarına gerçek veriden üretilen, bölüme özel bilgiler.
const TAKVIM_KURUM = { 'anadolu-aof': 'anadolu', 'ata-aof': 'ata', auzef: 'auzef' };
const DONEM_AD = { guz: 'Güz', bahar: 'Bahar', yaz: 'Yaz' };
const TUR_AD = { ara: 'Ara sınav (vize)', final: 'Dönem sonu (final)', but: 'Bütünleme', yaz: 'Yaz okulu sınavı', uc: 'Üç ders sınavı' };
const GUNLER = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const NOT_KURALI = {
  'anadolu-aof': {
    yazi: 'anadolu-aof-not-hesaplama-nasil-yapilir',
    metin: ['Anadolu AÖF’de başarı notu, ara sınavın yüzde 30’u ile dönem sonu sınavının yüzde 70’inin toplamıdır; yaz okulunda tek sınav yapılır. Dört yanlış bir doğruyu götürür. Normal derslerde başarı notunun alt sınırı 35’tir.',
      'Örnek: 20 soruluk vizede 15 doğru 3 yanlış (14,25 net → 71,25 puan), finalde 16 doğru 3 yanlış (15,25 net → 76,25 puan) yapan öğrencinin başarı notu 71,25 × 0,30 + 76,25 × 0,70 = 74,75 olur. 30 ve daha fazla öğrencinin aldığı derslerde harf notu bağıl değerlendirmeyle belirlenir.'],
  },
  'ata-aof': {
    yazi: 'ata-aof-not-hesaplama-ve-sinav-sistemi',
    metin: ['ATA AÖF’de başarı notu, vizenin yüzde 30’u ile final ya da bütünleme notunun yüzde 70’inin toplamıdır; uygulama derslerinde bu oran yüzde 60’a yüzde 40’tır. Dört yanlış bir doğruyu götürür. Harf notları bağıl değerlendirmeyle belirlenir, mezuniyet için AGNO en az 2,00 olmalıdır.',
      'Örnek: Vizeden 60, finalden 70 alan öğrencinin başarı notu 60 × 0,30 + 70 × 0,70 = 67 olur.'],
  },
  auzef: {
    yazi: 'auzef-not-hesaplama-ve-sinav-sistemi',
    metin: ['İÜ AUZEF’te ham başarı notu (HBN), ara sınavın yüzde 30’u ile final ya da bütünlemenin yüzde 70’inin toplamıdır. Açıköğretim programlarında dört yanlış bir doğruyu götürür; uzaktan öğretim programlarında yanlış doğruyu götürmez ama finalden en az 40 almak gerekir. HBN’si 35’in altında olan öğrenci FF alır.',
      'Örnek: Açıköğretimde vizeden 55, finalden 72,5 alan öğrencinin HBN’si 55 × 0,30 + 72,5 × 0,70 = 67,25 olur; 35 ve üstü notlar bağıl değerlendirmeyle harfe çevrilir.'],
  },
};
function takvimSatirlari(kok) {
  const kurum = TAKVIM_KURUM[kok];
  const bugun = BUGUN.toISOString().slice(0, 10);
  return (TAKVIM.aof || []).filter((t) => t.kurum === kurum && t.bitis >= bugun).sort((a, b) => a.baslangic.localeCompare(b.baslangic)).slice(0, 6);
}
const gunAy = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'][m - 1]} ${y}`; };
// Şu anki dönem: Şubat-Temmuz bahar (çift yarıyıllar), diğer aylar güz (tek yarıyıllar).
const BAHAR_MI = BUGUN.getMonth() >= 1 && BUGUN.getMonth() <= 6;
function bolumOzeti(p, kokCat) {
  const yy = [...new Set(p.dersler.map((d) => d.yariyil))].sort((a, b) => a - b);
  const secmeli = p.dersler.filter((d) => d.secmeli).length;
  const cikmisli = p.dersler.filter((d) => cikmis[`${p.slug}|${d.kod}`]);
  const cikmisToplam = cikmisli.reduce((a, d) => a + cikmis[`${p.slug}|${d.kod}`], 0);
  const yogun = yy.map((y) => [y, p.dersler.filter((d) => d.yariyil === y).length]).sort((a, b) => b[1] - a[1])[0];
  const parca = [`${p.name}, ${kokCat.name} bünyesinde${p.duzey ? ` ${p.duzey.toLocaleLowerCase('tr')} düzeyinde` : ''} yürütülen bir programdır. Resmî müfredatta ${p.dersler.length} ders ${yy.length} yarıyıla dağılmıştır${yy.length && yy.length % 2 === 0 ? ` (${yy.length / 2} yıl)` : ''}${secmeli ? `; bunların ${secmeli} tanesi seçmelidir` : ''}.`];
  if (yogun && yy.length > 1) parca.push(`En yoğun dönem ${yogun[0]}. yarıyıldır: bu yarıyılda ${yogun[1]} dersin sınavına hazırlanırsın.`);
  if (cikmisToplam) parca.push(`SınavArena’da bu bölümün ${cikmisli.length} dersi için toplam ${cikmisToplam} geçmiş dönem sınavı çözülebilir durumda; çıkmış sınavı olan dersler aşağıdaki tabloda işaretli.`);
  return parca.join(' ');
}
function haftalikPlan(p) {
  const yy = [...new Set(p.dersler.map((d) => d.yariyil))].sort((a, b) => a - b);
  const y = yy.find((x) => (x % 2 === 0) === BAHAR_MI) ?? yy[0];
  const liste = p.dersler.filter((d) => d.yariyil === y && !d.secmeli);
  if (liste.length < 2) return '';
  const gunler = GUNLER.slice(0, 5).map((g, i) => [g, liste.filter((_, k) => k % 5 === i)]).filter(([, l]) => l.length);
  return `<h2>${esc(p.name)} ${y}. yarıyıl için örnek haftalık çalışma planı</h2>
    <p>${y}. yarıyılda ${liste.length} zorunlu dersin var. Her dersi haftada bir güne vermek, sınav haftasında bütün derslerin birikmesini önler. Her gün o günün dersinden bir ünite oku ve o üniteden 10-15 soru çöz; cumartesi haftanın yanlışlarını tekrar et ve bir geçmiş dönem sınavını süre tutarak çöz.</p>
    <div class="tablo-kap"><table class="tablo"><thead><tr><th scope="col">Gün</th><th scope="col">Çalışılacak ders</th></tr></thead><tbody>
    ${gunler.map(([g, l]) => `<tr><td class="kod">${g}</td><td>${l.map((d) => esc(d.ad)).join(' · ')}</td></tr>`).join('')}
    <tr><td class="kod">Cumartesi</td><td>Yanlış tekrarı ve bir geçmiş dönem sınavı</td></tr>
    </tbody></table></div>`;
}
function bolumRehberleri(kok, L) {
  const l = [...YAZILAR.filter((y) => y.sinav === kok), ...YAZILAR.filter((y) => !y.sinav), ...YAZILAR.filter((y) => y.sinav && y.sinav !== kok && AOF.includes(y.sinav))].slice(0, 5);
  return l.length ? `<h2>İlgili rehberler</h2><ul class="yazi-liste">${l.map((y) => yaziKarti(y, L)).join('')}</ul>` : '';
}

for (const p of programlar) {
  const s = SINAVLAR.find((x) => x.slug === p.kok);
  const kokCat = by(p.kok);
  const [kurum, kurumUrl] = kaynak(p.kok);
  const yariyillar = [...new Set(p.dersler.map((d) => d.yariyil))].sort((a, b) => a - b);
  const kodlar = p.dersler.slice(0, 4).map((d) => d.kod).join(', ');
  const desc = `${kokCat.name} ${p.name}${p.duzey ? ` (${p.duzey})` : ''} bölümünün ${p.dersler.length} dersi yarıyıl yarıyıl: ${p.dersler.slice(0, 3).map((d) => d.ad).join(', ')}… Sınav takvimi ve deneme sınavları.`;
  const sss = [
    [`${cikmisAd(s)} ${p.name} çıkmış sorular nerede?`, `SınavArena uygulamasında ${p.name} bölümünü ve dersini seçince o dersin çıkmış soruları ve denemeleri açılır. Çıkmış soru arşivi ders ders büyüyor; elindeki çıkmış soruları yükleyip puan kazanabilirsin.`],
    [`${kokCat.name} ${p.name} bölümünde hangi dersler var?`, `Resmî müfredatta ${p.dersler.length} ders var${yariyillar.length ? `, ${yariyillar.length} yarıyıla dağılmış` : ''}. Ders listesi bu sayfada yarıyıl yarıyıl yer alıyor.`],
    [`${kokCat.name} sınavı ne zaman?`, kokCat.exam_note ? `${kokCat.exam_note} Kesin bilgi için ${kurum} sitesini esas al.` : `Kesin tarih için ${kurum} sitesini esas al.`],
  ];
  yaz(p.url, sayfa({
    yol: p.url,
    title: `${kokCat.name} ${p.name} Çıkmış Sorular, Dersleri ve Deneme Sınavı · SınavArena`,
    desc,
    anahtar: [`${p.name.toLocaleLowerCase('tr')} çıkmış sorular`, `${cikmisAd(s).toLocaleLowerCase('tr')} ${p.name.toLocaleLowerCase('tr')} çıkmış sorular`, `${kokCat.name.toLowerCase()} ${p.name.toLowerCase()}`, `${p.name.toLowerCase()} dersleri`, `${p.name.toLowerCase()} deneme sınavı`, kodlar.toLowerCase()],
    jsonld: [
      faqLd(sss),
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'SınavArena', item: ALAN + '/' },
        { '@type': 'ListItem', position: 2, name: kokCat.name, item: `${ALAN}/${s.url}/` },
        { '@type': 'ListItem', position: 3, name: p.name, item: `${ALAN}/${p.url}/` }] },
    ],
    govde: (L) => `
<section class="sayfa-bas" style="--r:${s.renk}"><div class="ic">
  <nav class="kirinti" aria-label="Konum"><a href="${L('')}">SınavArena</a><span>›</span><a href="${L(s.url)}">${esc(kokCat.name)}</a><span>›</span><span>${esc(p.name)}</span></nav>
  <div class="bas-satir">${rozet(s, 'buyuk')}<div>
    <h1>${esc(kokCat.name)} ${esc(p.name)} dersleri</h1>
    <p class="bas-alt">${esc([p.duzey, kokCat.subtitle].filter(Boolean).join(' · '))} · ${p.dersler.length} ders${p.deneme ? ` · <span class="durum hazir">${p.deneme} deneme hazır</span>` : ''}</p>
  </div></div>
</div></section>
<section class="blok"><div class="ic iki-sutun">
  <div class="metin">
    <p class="giris">${esc(p.name)} bölümünün resmî müfredatındaki dersler aşağıda yarıyıl yarıyıl. Uygulamada bölümünü seçip dersine dokununca o dersin sınav türleri (ara sınav, dönem sonu, bütünleme, üç ders) ve denemeleri açılır.</p>
    ${kokCat.exam_note ? `<div class="tarih-kutu"><p class="kutu-etiket">Sıradaki sınav</p>${sonrakiTarih(kokCat) ? `<p class="tarih-buyuk">${tarihYaz(kokCat.exam_date)} <span class="gun">${kalanGun(kokCat.exam_date)} gün</span></p>` : ''}<p>${esc(kokCat.exam_note)}</p></div>` : ''}
    <h2>${esc(p.name)} bölümü hakkında</h2>
    <p>${esc(bolumOzeti(p, kokCat))}</p>
    ${takvimSatirlari(p.kok).length ? `<h2>${esc(kokCat.name)} sınav takvimi</h2>
    <p>${esc(kokCat.name)} öğrencilerinin girdiği yaklaşan sınav dönemleri aşağıda. Oturum saatin ve sınav yerin sınav giriş belgende yazar; tarihler değişebileceği için ${esc(kurum)} duyurularını esas al.</p>
    <div class="tablo-kap"><table class="tablo"><thead><tr><th scope="col">Dönem</th><th scope="col">Sınav</th><th scope="col">Tarih</th></tr></thead><tbody>
    ${takvimSatirlari(p.kok).map((t) => `<tr><td class="kod">${DONEM_AD[t.donem] || esc(t.donem)}</td><td>${TUR_AD[t.tur] || esc(t.tur)}</td><td>${gunAy(t.baslangic)}${t.bitis !== t.baslangic ? ` – ${gunAy(t.bitis)}` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : ''}
    ${NOT_KURALI[p.kok] ? `<h2>${esc(kokCat.name)} not hesaplama</h2>${NOT_KURALI[p.kok].metin.map((m) => `<p>${esc(m)}</p>`).join('')}
    ${YAZILAR.some((y) => y.slug === NOT_KURALI[p.kok].yazi) ? `<p><a href="${L('yazilar/' + NOT_KURALI[p.kok].yazi)}">Not hesaplamanın adım adım anlatımı ve harf notu tablosu</a></p>` : ''}` : ''}
    ${haftalikPlan(p)}
    <h2>${esc(p.name)} çıkmış sorular</h2>
    <p>${esc(`${cikmisAd(s)} ${p.name} çıkmış sorular, bu bölümün derslerinin vize, final ve bütünleme sınavlarına hazırlanmanın en etkili yoludur. Uygulamada bölümünü seçip dersine dokununca o dersin çıkmış soruları ve denemeleri açılır; arşiv ders ders büyüyor.`)}${Object.keys(cikmis).some((k) => k.startsWith(p.slug + '|')) ? ' Aşağıda çıkmış sınavı olan dersler işaretli.' : ''}</p>
    <p>${esc(`Elinde ${p.name} çıkmış sorular varsa uygulamadan yükleyebilirsin; onaylanan her yükleme puan kazandırır.`)}</p>
    ${yariyillar.map((y) => `<h2>${y}. yarıyıl</h2><div class="tablo-kap"><table class="tablo"><thead><tr><th scope="col">Kod</th><th scope="col">Ders</th></tr></thead><tbody>
      ${p.dersler.filter((d) => d.yariyil === y).map((d) => `<tr><td class="kod">${esc(d.kod)}</td><td>${esc(d.ad)}${d.secmeli ? ' <span class="secmeli">Seçmeli</span>' : ''}${cikmis[`${p.slug}|${d.kod}`] ? ` <span class="secmeli cikmis">${cikmis[`${p.slug}|${d.kod}`]} çıkmış sınav</span>` : ''}</td></tr>`).join('')}
    </tbody></table></div>`).join('')}
    ${reklam('icerik')}
    <h2>Sık sorulan sorular</h2>
    ${sssHtml(sss)}
    ${bolumRehberleri(p.kok, L)}
  </div>
  <aside class="yan">
    <div class="yan-kart">
      <p class="kutu-etiket">${esc(p.name)} için deneme çöz</p>
      <p>${p.deneme ? `Bu bölümde ${p.deneme} deneme yayında.` : 'Bu bölümün denemeleri hazırlanıyor. Uygulamada çıkmış soru yükleyerek katkı verebilir, puan kazanabilirsin.'}</p>
      ${indirDugme('bolum')}${iosDugme()}
    </div>
    <div class="yan-kart sade">
      <p class="kutu-etiket">Resmî kaynak</p>
      <p><a href="${kurumUrl}" rel="noopener">${esc(kurum)}</a></p>
      <p class="kucuk">Ders listesi resmî müfredattan alınmıştır; değişiklikler için üniversitenin sitesini esas al.</p>
    </div>
  </aside>
</div></section>
<section class="blok ince"><div class="ic">
  <h2>${esc(kokCat.name)} diğer bölümler</h2>
  <ul class="bolum-liste">${programlar.filter((x) => x.kok === p.kok && x !== p).slice(0, 12).map((x) => `<li><a href="${L(x.url)}">${esc(x.name)}</a><span>${esc(x.duzey || '')}</span></li>`).join('')}</ul>
  <p><a href="${L(s.url)}">Bütün ${esc(kokCat.name)} bölümleri</a></p>
</div></section>`,
  }));
}

// ---------------------------------------------------------------------------------------------
// AÖF bölümleri arama sayfası ve SSS
yaz('aof-bolumleri', sayfa({
  yol: 'aof-bolumleri',
  title: 'AÖF Bölümleri ve Ders Listeleri: Anadolu, ATA, AUZEF · SınavArena',
  desc: `Anadolu AÖF, ATA AÖF ve İÜ AUZEF'in ${programlar.length} bölümünün resmî ders listeleri. Bölümünü ya da dersini ara, derslerini yarıyıl yarıyıl gör.`,
  anahtar: ['aöf bölümleri', 'aöf ders listesi', 'auzef bölümleri', 'ata aöf bölümleri'],
  govde: (L) => `
<section class="sayfa-bas"><div class="ic">
  <nav class="kirinti" aria-label="Konum"><a href="${L('')}">SınavArena</a><span>›</span><span>AÖF bölümleri</span></nav>
  <h1>AÖF bölümleri ve ders listeleri</h1>
  <p class="bas-alt">${programlar.length} bölüm · ${dersler.length.toLocaleString('tr-TR')} ders</p>
</div></section>
<section class="blok"><div class="ic">
  <label class="ara" for="bolum-ara"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M9.5 3a6.5 6.5 0 0 1 5.2 10.4l5.4 5.4-1.4 1.4-5.4-5.4A6.5 6.5 0 1 1 9.5 3Zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z"/></svg>
  <input id="bolum-ara" type="search" placeholder="Bölüm ya da ders ara (ör. halkla ilişkiler, İKT103U)" autocomplete="off"></label>
  <p class="ara-sonuc" id="ara-sonuc" aria-live="polite"></p>
  ${AOF.map((k) => {
    const s = SINAVLAR.find((x) => x.slug === k);
    return `<h2 class="uni-baslik">${rozet(s)} ${esc(by(k).name)}</h2><ul class="bolum-liste aranir">${programlar.filter((p) => p.kok === k).map((p) => `<li data-ara="${esc((p.name + ' ' + p.dersler.map((d) => d.kod + ' ' + d.ad).join(' ')).toLocaleLowerCase('tr'))}"><a href="${L(p.url)}">${esc(p.name)}</a><span>${esc(p.duzey || '')} · ${p.dersler.length} ders</span></li>`).join('')}</ul>`;
  }).join('')}
</div></section>`,
}));

yaz('sss', sayfa({
  yol: 'sss',
  title: 'Sık Sorulan Sorular · SınavArena',
  desc: 'SınavArena hakkında sık sorulan sorular: ücretsiz mi, hangi sınavlar var, denemeler nasıl hazırlanıyor, arkadaşlarla birlikte çözme.',
  jsonld: [faqLd(SSS)],
  govde: (L) => `
<section class="sayfa-bas"><div class="ic">
  <nav class="kirinti" aria-label="Konum"><a href="${L('')}">SınavArena</a><span>›</span><span>Sık sorulan sorular</span></nav>
  <h1>Sık sorulan sorular</h1>
</div></section>
<section class="blok"><div class="ic dar">${sssHtml(SSS)}<div class="yan-kart">${indirDugme('sss')}${iosDugme()}</div></div></section>`,
}));

// ---------------------------------------------------------------------------------------------
// 12-03: Destek sayfası (App Store 1.5: Support URL'nin iletişim/destek bilgisi göstermesi gerekiyor).
yaz('destek', sayfa({
  yol: 'destek',
  title: 'Destek ve İletişim · SınavArena',
  desc: 'SınavArena destek: sorun bildirme, iletişim e-postası, hesap silme ve sık karşılaşılan sorunların çözümü.',
  jsonld: [],
  govde: (L) => `
<section class="sayfa-bas"><div class="ic">
  <nav class="kirinti" aria-label="Konum"><a href="${L('')}">SınavArena</a><span>›</span><span>Destek</span></nav>
  <h1>Destek ve iletişim</h1>
  <p class="bas-alt">Bir sorun mu yaşıyorsun, sorunun mu var? Bize yaz, en geç 2 iş günü içinde dönüş yaparız.</p>
</div></section>
<section class="blok"><div class="ic dar">
  <h2>Bize ulaş</h2>
  <ul>
    <li><strong>E-posta:</strong> <a href="mailto:rotasepeti@gmail.com?subject=S%C4%B1navArena%20destek">rotasepeti@gmail.com</a> — telefon modelini, uygulama sürümünü ve sorunu kısaca yazman çözümü hızlandırır.</li>
    <li><strong>Uygulama içinden:</strong> Yan menü › <em>İletişim</em> bölümünden bize yazabilirsin.</li>
    <li><strong>Hatalı soru bildirimi:</strong> Sınav ekranında sorunun altındaki <em>Hatalı soru bildir</em> bağlantısıyla yanlış cevap ya da yazım hatasını iletebilirsin.</li>
  </ul>
  <h2>Hesap ve veriler</h2>
  <ul>
    <li><strong>Hesabını silmek:</strong> Uygulamada Hesabım › <em>Hesabımı sil</em> ile hesabını ve verilerini kalıcı olarak silebilirsin. Ayrıntılar: <a href="https://rotasepeti-pixel.github.io/sinavarena/hesap-silme.html">hesap silme</a>.</li>
    <li><a href="https://rotasepeti-pixel.github.io/sinavarena/">Gizlilik politikası</a> · <a href="https://rotasepeti-pixel.github.io/sinavarena/kullanim-kosullari.html">Kullanım koşulları</a></li>
  </ul>
  <h2>Sık karşılaşılan sorunlar</h2>
  ${sssHtml([
    ['Giriş yapamıyorum.', 'İnternet bağlantını kontrol et ve uygulamayı güncelle. Google ya da Apple ile girişte hesabın değişmez; daha önce hangi yolla girdiysen aynı yolla gir. Sorun sürerse bize e-posta gönder.'],
    ['Sorular ya da sınavlar yüklenmiyor.', 'Aşağı çekerek sayfayı yenile. Uygulamayı kapatıp yeniden açmak çoğu zaman yeterlidir; olmazsa uygulamayı güncelle.'],
    ['Bir sorunun cevabı yanlış görünüyor.', 'Soru ekranındaki Hatalı soru bildir bağlantısıyla bize ilet; inceleyip düzeltiriz.'],
    ['Bildirim gelmiyor.', 'Telefonunun Ayarlar › Bildirimler bölümünden SınavArena bildirimlerine izin verdiğinden emin ol.'],
  ])}
  <p><a href="${L('sss')}">Tüm sık sorulan sorular</a></p>
</div></section>`,
}));

// ---------------------------------------------------------------------------------------------
// 12-17: İçerik kullanımı ve güvenlik (robots.txt'teki kuralların okunur hâli).
yaz('icerik-kullanimi', sayfa({
  yol: 'icerik-kullanimi',
  title: 'İçerik Kullanımı ve Güvenlik · SınavArena',
  desc: 'SınavArena sitesinde ve uygulamasında otomatik veri çekme, toplu kopyalama ve yapay zekâ eğitimi için kullanım kuralları.',
  jsonld: [],
  govde: (L) => `
<section class="sayfa-bas"><div class="ic">
  <nav class="kirinti" aria-label="Konum"><a href="${L('')}">SınavArena</a><span>›</span><span>İçerik kullanımı ve güvenlik</span></nav>
  <h1>İçerik kullanımı ve güvenlik</h1>
  <p class="bas-alt">Öğrenciler için serbest, toplu kopyalama için kapalı.</p>
</div></section>
<section class="blok"><div class="ic dar">
  <h2>Serbest olanlar</h2>
  <ul>
    <li>Sayfaları okumak, bağlantısını paylaşmak ve kendi çalışman için kullanmak.</li>
    <li>Arama motorlarının sayfaları dizine eklemesi ve kısa alıntıyla göstermesi.</li>
  </ul>
  <h2>İzin verilmeyenler</h2>
  <ul>
    <li>Bot, betik ya da benzeri araçlarla siteden, uygulamadan veya sunucularımızdan toplu veri çekmek.</li>
    <li>Soru arşivini, notları ve kartları toplu hâlde kopyalayıp başka bir site ya da uygulamada yayımlamak.</li>
    <li>İçeriği yazılı iznimiz olmadan yapay zekâ modeli eğitmek için kullanmak.</li>
    <li>Güvenlik önlemlerini aşmaya çalışmak.</li>
  </ul>
  <p>Otomatik araçlar için kurallar <a href="/robots.txt">robots.txt</a> dosyamızda da yazılıdır.</p>
  <h2>Resmî sınav soruları</h2>
  <p>Resmî kurumların hazırladığı soruların hakları ilgili kurumlara aittir; SınavArena bu sorular üzerinde mülkiyet iddiasında bulunmaz. Yukarıdaki kurallar, hizmetimizin ve kendi hazırladığımız içeriğin kötüye kullanılmasını önlemek içindir.</p>
  <h2>İzin ve bildirim</h2>
  <p>İçerik kullanım izni, hak ihlali ya da güvenlik açığı bildirimi için <a href="${L('destek')}">Destek ve iletişim</a> sayfasından bize yazabilirsin.</p>
</div></section>`,
}));

// ---------------------------------------------------------------------------------------------
// 12-01: Sınav takvimi sayfası (son açıklanan sonuçlar + yaklaşan sınavlar).
{
  const sinavLink = (x, L) => {
    const sv = x.sayfa ? SINAVLAR.find((k) => k.slug === x.sayfa) : null;
    return sv ? `<a href="${L(sv.url)}">${esc(x.ad)}</a>` : esc(x.ad);
  };
  const aralik = (x) => (x.bitis && x.bitis !== x.tarih ? `${tarihYaz(x.tarih)} – ${tarihYaz(x.bitis)}` : tarihYaz(x.tarih));
  const kalan = (x) => { const f = gunFark(x.tarih); return f <= 0 ? 'Bugün / sürüyor' : f === 1 ? 'Yarın' : `${f} gün`; };
  const yil = new Date().getFullYear();
  const takvimSss = [
    ['Sınav tarihleri nereden geliyor?', 'ÖSYM sınavlarının tarihleri ÖSYM’nin yayımladığı sınav takviminden her gece otomatik olarak güncellenir. Açıköğretim tarihleri üniversitelerin akademik takvimlerinden, Açık Lise ve Özel Güvenlik tarihleri ilgili kurumların duyurularından alınır.'],
    ['Tarihler kesin mi?', 'Kurumlar tarihleri sonradan değiştirebilir. Başvuru ve sınav işlemlerinden önce daima ilgili kurumun resmî sitesindeki güncel takvimi esas al.'],
    ['Sonuçlar açıklanınca nasıl haberdar olurum?', 'Bu sayfadaki “Son açıklanan sonuçlar” bölümü ve sitenin üstündeki kayan duyuru bandı sonuç tarihleri geldiğinde güncellenir. SınavArena uygulaması da takip ettiğin sınavın sonuç günü bildirim gönderir.'],
  ];
  yaz('sinav-takvimi', sayfa({
    yol: 'sinav-takvimi',
    title: `Sınav Takvimi ${yil}–${yil + 1}: Güncel Sınav ve Sonuç Tarihleri · SınavArena`,
    desc: 'KPSS, YKS, ALES, DGS, YDS, MSÜ ve diğer ÖSYM sınavları ile AÖF, Açık Lise ve Özel Güvenlik sınavlarının güncel sınav ve sonuç tarihleri. Son açıklanan sonuçlar.',
    anahtar: ['sınav takvimi', 'ösym sınav takvimi', 'kpss sınav tarihi', 'yks sınav tarihi', 'ales sonuçları', 'aöf sınav tarihleri', 'sınav sonuçları açıklandı'],
    jsonld: [faqLd(takvimSss)],
    govde: (L) => `
<section class="sayfa-bas"><div class="ic">
  <nav class="kirinti" aria-label="Konum"><a href="${L('')}">SınavArena</a><span>›</span><span>Sınav takvimi</span></nav>
  <h1>Güncel sınav takvimi ve sonuç tarihleri</h1>
  <p class="bas-alt">ÖSYM, açıköğretim, Açık Lise ve Özel Güvenlik sınavlarının yaklaşan tarihleri. Son güncelleme: ${tarihYaz(BUGUN)}.</p>
</div></section>
<section class="blok"><div class="ic dar">
  <div class="acik-panel" aria-labelledby="son-aciklanan">
    <h2 id="son-aciklanan">🔔 Son açıklanan sonuçlar</h2>
    ${SON_ACIKLANAN.length ? `<ul class="acik-liste">${SON_ACIKLANAN.map((x) => `<li><span class="acik-rozet">Açıklandı</span><strong>${sinavLink(x, L)} sonuçları</strong><span>${tarihYaz(x.tarih)}${gunFark(x.tarih) === 0 ? ' · bugün' : ` · ${-gunFark(x.tarih)} gün önce`}</span></li>`).join('')}</ul>` : '<p>Son 30 günde sonucu açıklanan sınav yok.</p>'}
    <p class="kucuk">Sonucunu öğrenmek için ilgili kurumun sonuç sistemine giriş yap (ÖSYM sınavları için ais.osym.gov.tr).</p>
  </div>
  ${reklam('icerik')}
  <h2>Yaklaşan sınavlar</h2>
  <div class="tablo-sar"><table class="takvim">
    <thead><tr><th>Sınav</th><th>Kurum</th><th>Sınav tarihi</th><th>Kalan</th><th>Sonuç tarihi</th></tr></thead>
    <tbody>${YAKLASAN.map((x) => `<tr><td>${sinavLink(x, L)}</td><td>${esc(x.kurum)}</td><td>${aralik(x)}</td><td>${kalan(x)}</td><td>${x.sonuc ? tarihYaz(x.sonuc) : '—'}</td></tr>`).join('')}</tbody>
  </table></div>
  <p class="kucuk">SınavArena resmî bir kurum değildir. Tarihler bilgilendirme amaçlıdır; kesin bilgi için <a href="https://www.osym.gov.tr" rel="noopener">osym.gov.tr</a> ve ilgili kurumların sitelerini esas al.</p>
  <h2>Sık sorulan sorular</h2>
  ${sssHtml(takvimSss)}
</div></section>`,
  }));
}

// ---------------------------------------------------------------------------------------------
// Yazılar (admin panelinden): düz metin gövde; boş satır paragraf, "## " ara başlık, "- " madde.
const govdeHtml = (t) => String(t || '').replace(/\r/g, '').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean).map((b) => {
  if (b.startsWith('## ')) return `<h2>${esc(b.slice(3))}</h2>`;
  const satir = b.split('\n');
  if (satir.every((x) => x.startsWith('- '))) return `<ul class="tik">${satir.map((x) => `<li>${esc(x.slice(2))}</li>`).join('')}</ul>`;
  return `<p>${esc(b).replace(/\n/g, '<br>')}</p>`;
}).join('\n');
function yaziKarti(y, L) { return `<li><a href="${L('yazilar/' + y.slug)}"><strong>${esc(y.baslik)}</strong></a><span>${tarihYaz(y.yayin_tarihi)}${y.ozet ? ' · ' + esc(y.ozet) : ''}</span></li>`; }
if (YAZILAR.length) {
  yaz('yazilar', sayfa({
    yol: 'yazilar',
    title: 'Sınav Rehberi Yazıları · SınavArena',
    desc: 'Ehliyet, AÖF, Açık Lise, KPSS ve diğer sınavlar için hazırlık rehberleri ve güncel bilgiler.',
    govde: (L) => `
<section class="sayfa-bas"><div class="ic">
  <nav class="kirinti" aria-label="Konum"><a href="${L('')}">SınavArena</a><span>›</span><span>Yazılar</span></nav>
  <h1>Sınav rehberi yazıları</h1>
</div></section>
<section class="blok"><div class="ic dar"><ul class="yazi-liste">${YAZILAR.map((y) => yaziKarti(y, L)).join('')}</ul></div></section>`,
  }));
  for (const y of YAZILAR) {
    const ilgili = SINAVLAR.find((x) => x.slug === y.sinav);
    const yol = 'yazilar/' + y.slug;
    yaz(yol, sayfa({
      yol,
      title: `${y.baslik} · SınavArena`,
      desc: y.ozet || y.baslik,
      jsonld: [{ '@context': 'https://schema.org', '@type': 'Article', headline: y.baslik, description: y.ozet || undefined, datePublished: y.yayin_tarihi, dateModified: y.guncellendi, inLanguage: 'tr', mainEntityOfPage: `${ALAN}/${yol}/`, image: `${ALAN}/img/og.png`, author: { '@type': 'Organization', name: 'SınavArena' }, publisher: { '@type': 'Organization', name: 'SınavArena', logo: { '@type': 'ImageObject', url: `${ALAN}/img/ikon-192.png` } } }],
      govde: (L) => `
<section class="sayfa-bas"${ilgili ? ` style="--r:${ilgili.renk}"` : ''}><div class="ic">
  <nav class="kirinti" aria-label="Konum"><a href="${L('')}">SınavArena</a><span>›</span><a href="${L('yazilar')}">Yazılar</a><span>›</span><span>${esc(y.baslik)}</span></nav>
  <h1>${esc(y.baslik)}</h1>
  <p class="bas-alt">${tarihYaz(y.yayin_tarihi)}</p>
</div></section>
<section class="blok"><div class="ic iki-sutun">
  <article class="metin">
    ${y.ozet ? `<p class="giris">${esc(y.ozet)}</p>` : ''}
    ${govdeHtml(y.govde)}
    ${reklam('icerik')}
  </article>
  <aside class="yan">
    <div class="yan-kart">
      <p class="kutu-etiket">${ilgili ? esc(by(ilgili.slug)?.name ?? ilgili.kisa) + ' denemesi çöz' : 'Deneme çöz'}</p>
      ${ilgili ? `<p><a href="${L(ilgili.url)}">${esc(cikmisAd(ilgili))} çıkmış sorular ve denemeler</a></p>` : `<p><a href="${L('')}#sinavlar">Bütün sınavların çıkmış soruları</a></p>`}
      ${indirDugme('yazi')}${iosDugme()}
    </div>
  </aside>
</div></section>
<section class="blok ince"><div class="ic dar">
  <h2>Diğer yazılar</h2>
  <ul class="yazi-liste">${YAZILAR.filter((x) => x !== y).slice(0, 5).map((x) => yaziKarti(x, L)).join('')}</ul>
</div></section>`,
    }));
  }
}

// ---------------------------------------------------------------------------------------------
// Sabit dosyalar
fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });
for (const f of fs.readdirSync(path.join(KOK, 'src/img'))) fs.copyFileSync(path.join(KOK, 'src/img', f), path.join(OUT, 'img', f));
fs.copyFileSync(path.join(KOK, 'src/style.css'), path.join(OUT, 'style.css'));
fs.copyFileSync(path.join(KOK, 'src/site.js'), path.join(OUT, 'site.js'));
// 12-23: uygulama bağlantıları (Android App Links + iOS Universal Links) — davet linki siteyi açmadan uygulamada açılır.
fs.mkdirSync(path.join(OUT, '.well-known'), { recursive: true });
for (const f of fs.readdirSync(path.join(KOK, 'src/well-known'))) fs.copyFileSync(path.join(KOK, 'src/well-known', f), path.join(OUT, '.well-known', f));
// 12-23 Birlikte Çöz davet sayfası: sinavarena.tr/m/?k=KOD (anon anahtar ortamdan; depoya yazılmaz).
{
  const envDosya = path.join(KOK, '../sinav-arena/.env');
  const env = process.env.EXPO_PUBLIC_SUPABASE_URL ? process.env : (fs.existsSync(envDosya) ? Object.fromEntries(fs.readFileSync(envDosya, 'utf8').split(/\r?\n/).filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])) : {});
  if (env.EXPO_PUBLIC_SUPABASE_URL && env.EXPO_PUBLIC_SUPABASE_ANON_KEY) {
    fs.mkdirSync(path.join(OUT, 'm'), { recursive: true });
    fs.writeFileSync(path.join(OUT, 'm/index.html'), fs.readFileSync(path.join(KOK, 'src/m.html'), 'utf8').replace('__API__', env.EXPO_PUBLIC_SUPABASE_URL.replace(/\/$/, '')).replace('__ANON__', env.EXPO_PUBLIC_SUPABASE_ANON_KEY));
  } else console.warn('m/ davet sayfası üretilmedi: Supabase ortamı yok');
}
if (!ONIZLEME) {
  const yollar = ['', ...SINAVLAR.map((s) => s.url), ...OGG_DONEMLER.map((d) => d.url), 'aof-bolumleri', 'sss', 'sinav-takvimi', 'icerik-kullanimi', ...programlar.map((p) => p.url), ...(YAZILAR.length ? ['yazilar', ...YAZILAR.map((y) => 'yazilar/' + y.slug)] : [])];
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${yollar.map((y) => `  <url><loc>${ALAN}/${y ? y + '/' : ''}</loc><lastmod>${GUNCELLEME}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  // 12-17: yapay zekâ eğitimi/toplu toplama botlarına kapalı; Google, Bing ve diğer arama botlarına (AdSense dâhil) açık.
  const KAPALI = ['GPTBot', 'ClaudeBot', 'CCBot', 'Google-Extended', 'Applebot-Extended', 'Amazonbot', 'Bytespider', 'meta-externalagent', 'Diffbot', 'omgili', 'cohere-ai'];
  const ROBOTS = `# SınavArena: arama motorlarına açık; toplu veri çekmeye ve yapay zekâ eğitimine kapalı.\n# Kurallar: ${ALAN}/icerik-kullanimi/\n\nUser-agent: *\nContent-Signal: search=yes, ai-train=no\nAllow: /\n\n${KAPALI.map((b) => `User-agent: ${b}`).join('\n')}\nDisallow: /\n\nSitemap: ${ALAN}/sitemap.xml\n`;
  fs.writeFileSync(path.join(OUT, 'robots.txt'), ROBOTS);
  fs.writeFileSync(path.join(OUT, '404.html'), sayfa({ yol: '404', title: 'Sayfa bulunamadı · SınavArena', desc: 'Aradığın sayfa bulunamadı.', govde: (L) => `<section class="sayfa-bas"><div class="ic"><h1>Bu sayfa bulunamadı</h1><p class="bas-alt"><a href="/">Ana sayfaya dön</a></p></div></section>` }).replaceAll('../', '/'));
  fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
  // AdSense satıcı beyanı (admin panelinde yayıncı kimliği girilince).
  if (ADSENSE) fs.writeFileSync(path.join(OUT, 'ads.txt'), `google.com, ${ADSENSE.replace('ca-', '')}, DIRECT, f08c47fec0942fa0
`);
  // 12-14: AdMob app-ads.txt — App Store kaydındaki geliştirici sitesi sinavarena.tr (iOS doğrulaması buradan okur).
  fs.writeFileSync(path.join(OUT, 'app-ads.txt'), 'google.com, pub-7987001678572034, DIRECT, f08c47fec0942fa0\n');
  if (process.argv.includes('--alan')) fs.writeFileSync(path.join(OUT, 'CNAME'), 'sinavarena.tr\n');
}
console.log(`${OUT}: ${2 + SINAVLAR.length + programlar.length + 2 + (YAZILAR.length ? YAZILAR.length + 1 : 0)} sayfa`);
