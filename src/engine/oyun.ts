import kurallar2026 from "../kurallar/2026.json";
import dengeJson from "../ayarlar/denge.json";
import kafeJson from "../ayarlar/isler/kafe.json";
import firinJson from "../ayarlar/isler/firin.json";
import berberJson from "../ayarlar/isler/berber.json";
import bakkalJson from "../ayarlar/isler/bakkal.json";
import bufeJson from "../ayarlar/isler/bufe.json";
import mahalleJson from "../ayarlar/mahalle.json";
import { monthRng } from "./rng";
import { bagkurPrimi, cikisTazminati, gelirVergisi, isverenMaliyeti, kiraBrut } from "./vergi";
import type {
  AyRaporu, GiderSatiri, HedefTuru, IsTuru, IsTuruId, Kararlar, Lonca, Mod, Olay, SirketTuru, OyunDurumu, PaketId, Personel, PersonelTipi, Rakip, RakipAyar,
} from "./types";

export const K = kurallar2026;
export const D = dengeJson;
export const ISLER: Record<IsTuruId, IsTuru> = {
  kafe: kafeJson as IsTuru, firin: firinJson as IsTuru, berber: berberJson as IsTuru, bakkal: bakkalJson as IsTuru, bufe: bufeJson as IsTuru,
};
/** Eski kayıtlarda iş türü yoktur: kafe sayılır. */
export const tur = (s: { isTuru?: IsTuruId }) => ISLER[s.isTuru ?? "kafe"];
export const MAHALLE = mahalleJson;

export const SEZON_AY = 36;
export const BASLANGIC_YILI = 2026;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export interface KurulumSecimi {
  mod: Mod;
  dukkanId: string;
  paket: PaketId;
  personel: PersonelTipi[];
  isTuru?: IsTuruId;
  sirketTuru?: SirketTuru;
  tohum?: number;
}

export const fiyatYuvarla = (x: number) => (x < 60 ? Math.round(x) : Math.round(x / 5) * 5);

export function varsayilanFiyatlar(fiyatSeviyesi = 1, isTuru: IsTuruId = "kafe"): Record<string, number> {
  const f: Record<string, number> = {};
  for (const u of ISLER[isTuru].urunler) f[u.id] = fiyatYuvarla(u.refFiyat * fiyatSeviyesi);
  return f;
}

/** Kepenk açmadan önceki tek seferlik masraflar. */
export function kurulumMaliyeti(dukkanId: string, paket: PaketId, isTuru: IsTuruId = "kafe", sirketTuru: SirketTuru = "sahis") {
  const dk = MAHALLE.dukkanlar.find((d) => d.id === dukkanId)!;
  const p = ISLER[isTuru].paketler[paket];
  const depozito = dk.netKira * D.giderler.depozitoKira;
  const ruhsat = D.giderler.ruhsatHarci;
  const sirket = sirketTuru === "limited" ? K.limited.kurulusMasrafi : 0;
  return { depozito, ruhsat, tadilat: p.maliyet, sirket, toplam: depozito + ruhsat + p.maliyet + sirket };
}

const personelAdlari = ["Elif", "Mert", "Zeynep", "Burak", "Ayşe", "Emre", "Selin", "Can", "Deniz", "Kaan", "Ece", "Onur"];

function yeniPersonel(s: OyunDurumu, tip: PersonelTipi, ay: number): Personel {
  const t = D.personel[tip];
  const ad = personelAdlari[(s.sonrakiPersonelId * 7 + s.tohum) % personelAdlari.length];
  return {
    id: s.sonrakiPersonelId++,
    ad: `${ad} (${tur(s).personel[tip].toLocaleLowerCase("tr-TR")})`,
    tip,
    brutMaas: Math.round(s.asgariBrut * t.maasCarpani),
    beceri: t.beceri,
    baslangicAyi: ay,
  };
}

export function yeniOyun(secim: KurulumSecimi): OyunDurumu {
  const tohum = secim.tohum ?? Math.floor(Math.random() * 2 ** 31);
  const dk = MAHALLE.dukkanlar.find((d) => d.id === secim.dukkanId)!;
  const isTuru = secim.isTuru ?? "kafe";
  const T = ISLER[isTuru];
  const paket = T.paketler[secim.paket];
  const sermaye = MAHALLE.modlar[secim.mod].sermaye;
  const sirketTuru = secim.sirketTuru ?? "sahis";
  const kur = kurulumMaliyeti(secim.dukkanId, secim.paket, isTuru, sirketTuru);
  const s: OyunDurumu = {
    surum: 1,
    tohum,
    isTuru,
    mod: secim.mod,
    baslangicSermaye: sermaye,
    dukkanId: secim.dukkanId,
    paket: secim.paket,
    ay: 0,
    nakit: sermaye - kur.toplam,
    kmh: 0,
    krediler: [],
    personel: [],
    sonrakiPersonelId: 1,
    netKira: dk.netKira,
    sandalye: Math.round(paket.sandalye * dk.sandalyeCarpani),
    dekor: paket.dekor,
    dekorTaban: paket.dekor,
    ekipman: false,
    sahipBeceri: D.personel.sahipBeceri,
    bilinirlik: D.bilinirlik.baslangic,
    memnuniyet: 0.6,
    fiyatSeviyesi: 1,
    toptanCarpani: 1,
    aylikEnflasyon: D.enflasyon.aylikBaz,
    asgariBrut: K.asgariUcret.brut,
    asgariNet: K.asgariUcret.net,
    // Tadilat faturası KDV dahil; içindeki KDV indirilecek KDV olarak devreder.
    devredenKdv: kur.tadilat - kur.tadilat / (1 + K.kdv.genel),
    yilKari: -kur.ruhsat - kur.sirket,
    zararlar: [],
    vergiTaksitleri: [],
    odenenGelirVergisi: 0,
    sirketTuru,
    itibar: D.itibar.baslangic,
    lonca: yeniLonca(),
    sahibeCekilenNet: 0,
    odenenKarPayiStopaji: 0,
    setupAmortisman: kur.tadilat / (1 + K.kdv.genel) / (K.amortismanYili * 12),
    rakipler: T.rakipler.map((n, i) => ({
      ...n, tabanEndeks: n.fiyatEndeksi, fiyatlamaPeriyodu: 3 + (i % 3), acik: true, dusukPayAy: 0, sonFiyatAyi: 0,
    })),
    bekleyenOlaylar: [],
    aktifEtkiler: [],
    kararlar: { fiyatlar: varsayilanFiyatlar(1, isTuru), stok: "normal", acikSaat: T.varsayilanSaat, pazarlama: 15000 },
    raporlar: [],
    iflas: false,
    bitti: false,
  };
  for (const tip of secim.personel) s.personel.push(yeniPersonel(s, tip, 1));
  return s;
}

export function yeniLonca(): Lonca {
  return { uye: false, uyelikAyi: 0, sandik: D.lonca.aidat * D.lonca.npcUye * 6, borc: null, hedef: null, rozet: 0, mesajlar: [] };
}

/** Kredi faizi itibara bağlı: itibar 100 → %25 ucuz, 0 → %25 pahalı. */
export function krediOrani(itibar: number) {
  return D.faiz.krediAylik * (1 + D.itibar.faizEtkisi * (0.5 - itibar / 100));
}

/** Loncadan alınabilecek en yüksek faizsiz borç. */
export function loncaBorcLimiti(s: OyunDurumu) {
  const l = s.lonca;
  if (!l?.uye || l.borc) return 0;
  return Math.max(0, Math.min(l.sandik, D.lonca.aidat * s.fiyatSeviyesi * D.lonca.maxBorcCarpani * 10 * ((s.itibar ?? 50) / 50)));
}

const HEDEFLER: { tur: HedefTuru; metin: string }[] = [
  { tur: "memnuniyet", metin: "Bu ay müşteri memnuniyetini %70'in üstünde tut." },
  { tur: "pazarlama", metin: "Mahalle tanıtım günü: bu ay pazarlamaya en az 10.000 TL (bugünün parasıyla) ayır." },
  { tur: "adilFiyat", metin: "Ahilik ilkesi: bu ay fiyatların mahalle ortalamasının %5 altı ile %10 üstü arasında olsun." },
  { tur: "adilMaas", metin: "Çırağını gözet: bu ay hiçbir çalışanın maaşı piyasanın altında olmasın." },
];

export function takvim(ay: number) {
  return { yil: BASLANGIC_YILI + Math.floor((ay - 1) / 12), takvimAyi: ((ay - 1) % 12) + 1 };
}

export const AY_ADLARI = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

export function urunFiyatEndeksleri(fiyatlar: Record<string, number>, fiyatSeviyesi: number, T: IsTuru = ISLER.kafe) {
  const r: Record<string, number> = {};
  let toplam = 0;
  for (const u of T.urunler) {
    r[u.id] = (fiyatlar[u.id] ?? u.refFiyat) / (u.refFiyat * fiyatSeviyesi);
    toplam += r[u.id] * u.pay;
  }
  return { urun: r, ortalama: toplam };
}

function kalite(s: OyunDurumu) {
  const beceriler = [s.sahipBeceri, ...s.personel.map((p) => p.beceri)];
  const ort = beceriler.reduce((a, b) => a + b, 0) / beceriler.length;
  return clamp(0.6 * s.dekor + 0.4 * ort + (s.ekipman ? tur(s).ekipman.kaliteArtisi : 0));
}

export function kapasiteHesapla(s: OyunDurumu, acikSaat: number) {
  const c = { ...D.kapasite, ...tur(s).kapasite };
  const kisiSaat = (s.personel.length + 1) * c.aylikCalismaSaati;
  const acikSaatAy = acikSaat * c.acikGun;
  const karsilama = clamp(kisiSaat / acikSaatAy);
  const etkinSaat = acikSaatAy * karsilama;
  const servis = Math.min(kisiSaat, etkinSaat * 3) * c.kisiSaatBasiMusteri;
  const oturma = s.sandalye * etkinSaat * c.yerSaatBasiMusteri;
  return { kapasite: Math.floor(Math.min(servis, oturma)), karsilama, etkinSaat, servis, oturma };
}

const fmt = (n: number) => Math.round(n).toLocaleString("tr-TR") + " TL";

// ---------- Olaylar ----------

function olaylariIsle(s: OyunDurumu, ay: number, olaylar: Olay[]) {
  const rng = monthRng(s.tohum, ay, 1);
  const { takvimAyi } = takvim(ay);

  // Önceden haber verilmiş olayları gerçekleştir
  const kalan: typeof s.bekleyenOlaylar = [];
  for (const b of s.bekleyenOlaylar) {
    if (b.ay !== ay) { kalan.push(b); continue; }
    if (b.id === "kur") {
      // Toptan fiyatlar hemen sıçrar; perakende fiyatlar ve rakipler 4 ayda yetişir (enflasyon hızlanır, toptan fark kapanır).
      s.toptanCarpani *= 1.12;
      s.aktifEtkiler.push({ id: "enflasyon", bitisAy: ay + 4, carpan: 0.028 });
      olaylar.push({ id: "kur", baslik: "Kur şoku", tur: "kotu", metin: "Döviz yükseldi. Toptancı fiyatları bir anda %12 arttı. Rakipler fiyatlarını birkaç ayda yükseltecek; marjını korumak için sen de fiyatlarını güncelle." });
    } else if (b.id === "rakip") {
      const y: RakipAyar = tur(s).yeniRakip;
      const r: Rakip = { ...y, yerId: "r-yeni", tabanEndeks: y.fiyatEndeksi, fiyatlamaPeriyodu: 4, acik: true, dusukPayAy: 0, sonFiyatAyi: ay };
      s.rakipler.push(r);
      olaylar.push({ id: "rakip", baslik: "Karşına rakip açıldı", tur: "kotu", metin: `${r.ad} kepenk açtı. Açılışa özel fiyatlarla müşteri çekmeye çalışacak.` });
    } else if (b.id === "altyapi") {
      s.aktifEtkiler.push({ id: "talep", bitisAy: ay + 1, carpan: 0.8 });
      olaylar.push({ id: "altyapi", baslik: "Sokakta altyapı çalışması", tur: "kotu", metin: "Doğalgaz kazısı başladı. İki ay boyunca yaya trafiği %20 azalacak." });
    } else if (b.id === "dalga") {
      s.aktifEtkiler.push({ id: "talep", bitisAy: ay + 2, carpan: 1.18 });
      olaylar.push({ id: "dalga", baslik: "Talep patlaması", tur: "iyi", metin: "Mahalleye yeni bir ofis binası taşındı. Üç ay boyunca talep yüksek olacak." });
    }
  }
  s.bekleyenOlaylar = kalan;
  const bekliyor = (id: string) => s.bekleyenOlaylar.some((b) => b.id === id);
  const sayi = (id: string) => s.raporlar.reduce((n, r) => n + r.olaylar.filter((o) => o.id === id).length, 0);

  // Sezon ortası ekonomik dalga (18. ay), bir ay önceden haber verilir
  if (ay === 17) {
    const kur = rng() < 0.5;
    s.bekleyenOlaylar.push({ id: kur ? "kur" : "dalga", ay: 18 });
    olaylar.push(kur
      ? { id: "uyari-kur", baslik: "Toptancılar zam bekliyor", tur: "uyari", metin: "Piyasada kur hareketi konuşuluyor. Önümüzdeki ay toptan fiyatlar artabilir." }
      : { id: "uyari-dalga", baslik: "Mahallede yeni ofis", tur: "uyari", metin: "Mahalledeki boş binaya büyük bir şirket taşınıyor. Önümüzdeki ay talep artabilir." });
  }

  // Rastgele olaylar, hep bir ay önceden işaret verir
  if (ay < SEZON_AY - 1 && ay !== 17) {
    if (!bekliyor("kur") && sayi("kur") < 2 && rng() < 0.035) {
      s.bekleyenOlaylar.push({ id: "kur", ay: ay + 1 });
      olaylar.push({ id: "uyari-kur", baslik: "Toptancılar zam bekliyor", tur: "uyari", metin: "Piyasada kur hareketi konuşuluyor. Önümüzdeki ay toptan fiyatlar artabilir. Fiyat listeni gözden geçir." });
    } else if (!bekliyor("rakip") && sayi("rakip") < 1 && ay >= 4 && rng() < 0.05) {
      s.bekleyenOlaylar.push({ id: "rakip", ay: ay + 1 });
      olaylar.push({ id: "uyari-rakip", baslik: "Karşı dükkâna tadilat başladı", tur: "uyari", metin: "Karşıdaki boş dükkâna tadilat başladı, tabelası senin işine benziyor. Önümüzdeki ay bir rakip açılabilir." });
    } else if (!bekliyor("altyapi") && rng() < 0.03) {
      s.bekleyenOlaylar.push({ id: "altyapi", ay: ay + 1 });
      olaylar.push({ id: "uyari-altyapi", baslik: "Belediye duyurusu", tur: "uyari", metin: "Sokağında önümüzdeki ay altyapı çalışması yapılacak." });
    }
  }

  // Sosyal medya
  const r = rng();
  if (s.memnuniyet > 0.72 && r < 0.08) {
    s.bilinirlik = clamp(s.bilinirlik + 0.08);
    olaylar.push({ id: "ovgu", baslik: "Sosyal medyada övgü", tur: "iyi", metin: "Bir müşterinin paylaşımı mahalle gruplarında yayıldı. Bilinirliğin arttı." });
  } else if (s.memnuniyet < 0.45 && r < 0.1) {
    s.bilinirlik = clamp(s.bilinirlik - 0.05);
    s.memnuniyet = clamp(s.memnuniyet - 0.04);
    olaylar.push({ id: "sikayet", baslik: "Kötü yorum yayıldı", tur: "kotu", metin: "Haritalardaki puanın düştü, mahalle grubunda şikâyet paylaşıldı." });
  }

  // Ocak: asgari ücret zammı ve Bağ-Kur artışı
  if (takvimAyi === 1 && ay > 1 && s.sirketTuruGelecek && s.sirketTuruGelecek !== s.sirketTuru) {
    s.sirketTuru = s.sirketTuruGelecek;
    olaylar.push({ id: "limited", baslik: "Artık limited şirketsin", tur: "bilgi", metin: "Bu yıldan itibaren kârın %25 kurumlar vergisine tabi. Kendine para çektiğinde %15 kâr payı stopajı kesilecek." });
  }
  if (takvimAyi === 1 && ay > 1) {
    const z = D.enflasyon.yeniYilAsgariUcretZammi;
    s.asgariBrut *= 1 + z;
    s.asgariNet *= 1 + z;
    let zamlanan = 0;
    for (const p of s.personel) if (p.brutMaas < s.asgariBrut) { p.brutMaas = Math.round(s.asgariBrut); zamlanan++; }
    olaylar.push({ id: "asgari", baslik: "Asgari ücret zammı", tur: "bilgi", metin: `Yeni brüt asgari ücret ${fmt(s.asgariBrut)} (tahmini %${Math.round(z * 100)} zam). ${zamlanan} çalışanın maaşı yasal olarak yükseltildi, Bağ-Kur primin de arttı.` });
  }

  // Kira yenilemesi (12 ayda bir, son 12 ayın enflasyonu kadar)
  if (ay > 1 && (ay - 1) % 12 === 0) {
    const onceki = s.raporlar[s.raporlar.length - 12];
    const tufe = onceki ? s.fiyatSeviyesi / onceki.fiyatSeviyesi - 1 : 0.3;
    const ekstra = rng() < 0.35 ? 0.1 : 0;
    const artis = Math.max(0.2, tufe) + ekstra;
    s.netKira *= 1 + artis;
    olaylar.push({ id: "kira", baslik: "Kira sözleşmesi yenilendi", tur: ekstra ? "kotu" : "bilgi", metin: `Ev sahibi kirayı %${Math.round(artis * 100)} artırdı. Yeni net kira ${fmt(s.netKira)}.${ekstra ? " Enflasyonun üstünde bir artış istedi." : ""}` });
  }
}

const malOdemeIskontosuz = (x: number) => x / (1 - D.lonca.iskonto);

// ---------- Ay sonu işlemi ----------

/** Online sezonda sunucunun motora verdiği ek bilgi: aynı sokakta aynı işi yapan diğer oyuncular. */
export interface AyEk {
  oyuncuRakipler?: RakipAyar[];
  /** Gerçek oyuncu arttıkça yapay rakip azalır: en fazla bu kadar NPC rakip hesaba katılır. */
  npcSiniri?: number;
}

/** Bu şirketin diğer oyunculara rakip olarak görünen özeti (son ayın değerleri). */
export function rakipOzeti(s: OyunDurumu, ad: string): RakipAyar {
  const r = s.raporlar.at(-1);
  const dk = MAHALLE.dukkanlar.find((d) => d.id === s.dukkanId);
  return {
    ad, kalite: r?.kalite ?? kalite(s), bilinirlik: s.bilinirlik, memnuniyet: s.memnuniyet,
    konum: dk?.konum ?? 0.5, fiyatEndeksi: r?.fiyatEndeksi ?? 1, kapasite: r?.kapasite ?? 1000,
  };
}

export function ayiKapat(onceki: OyunDurumu, kararlar: Kararlar, ek: AyEk = {}): OyunDurumu {
  if (onceki.bitti) return onceki;
  const s: OyunDurumu = structuredClone(onceki);
  const ay = s.ay + 1;
  const { yil, takvimAyi } = takvim(ay);
  const olaylar: Olay[] = [];
  const giderler: GiderSatiri[] = [];
  const gider = (anahtar: string, ad: string, tutar: number, aciklama: string) => {
    if (Math.abs(tutar) >= 0.5) giderler.push({ anahtar, ad, tutar, aciklama });
  };
  let indirilecekKdv = 0;
  let matrahGider = 0; // vergiden düşülebilir giderler (KDV hariç)
  const rng = monthRng(s.tohum, ay, 2);
  const T = tur(s);

  olaylariIsle(s, ay, olaylar);
  const fs = s.fiyatSeviyesi; // bu ayın fiyat seviyesi; enflasyon ay sonunda işler

  // --- Tek seferlik kararlar ---
  const l: Lonca = s.lonca ?? (s.lonca = yeniLonca());
  if (kararlar.loncayaKatil && !l.uye) {
    l.uye = true; l.uyelikAyi = ay;
    olaylar.push({ id: "lonca-katil", baslik: `${D.lonca.ad}'na katıldın`, tur: "iyi", metin: "Ortak alım iskontosu, faizsiz dayanışma sandığı ve aylık ortak hedeflere artık dahilsin." });
  } else if (kararlar.loncadanAyril && l.uye && !l.borc) {
    l.uye = false; l.hedef = null;
    olaylar.push({ id: "lonca-ayril", baslik: "Loncadan ayrıldın", tur: "bilgi", metin: "Aidat ödemeyeceksin ama ortak alım iskontosunu ve sandığı kaybettin." });
  }

  for (const id of kararlar.isCikar ?? []) {
    const p = s.personel.find((x) => x.id === id);
    if (!p) continue;
    const t = cikisTazminati(p.brutMaas, ay - p.baslangicAyi, K);
    s.personel = s.personel.filter((x) => x.id !== id);
    gider("tazminat", "Kıdem / ihbar tazminatı", t.toplam, `${p.ad}: kıdem ${fmt(t.kidem)}, ihbar ${fmt(t.ihbar)}.`);
    matrahGider += t.toplam;
  }
  for (const [id, maas] of Object.entries(kararlar.maasDegistir ?? {})) {
    const p = s.personel.find((x) => x.id === Number(id));
    if (p) p.brutMaas = Math.max(Math.round(s.asgariBrut), Math.round(maas));
  }
  for (const tip of kararlar.isAl ?? []) s.personel.push(yeniPersonel(s, tip, ay));
  if (kararlar.krediCek && kararlar.krediCek > 0) {
    const r = krediOrani(s.itibar ?? 50), n = 12, P = kararlar.krediCek;
    const taksit = (P * r) / (1 - (1 + r) ** -n);
    s.krediler.push({ oran: r, anapara: P, kalanAnapara: P, taksit, kalanTaksit: n });
    s.nakit += P;
    olaylar.push({ id: "kredi", baslik: "Kredi kullandın", tur: "bilgi", metin: `${fmt(P)} kredi, 12 ay vadeli, aylık taksit ${fmt(taksit)} (aylık faiz %${(r * 100).toFixed(1)}).` });
  }
  if (kararlar.tadilatYenile) {
    const tutar = T.paketler[s.paket].maliyet * T.yenilemeOrani * fs;
    gider("tadilat", "Tadilat yenileme", tutar, "Dekor eski haline döndü. Gider 5 yılda amortismanla vergiden düşülür.");
    indirilecekKdv += tutar - tutar / (1 + K.kdv.genel);
    s.setupAmortisman += tutar / (1 + K.kdv.genel) / (K.amortismanYili * 12);
    s.dekor = s.dekorTaban;
  }
  if (kararlar.ekipmanAl && !s.ekipman) {
    const tutar = T.ekipman.maliyet * fs;
    gider("ekipman", T.ekipman.ad, tutar, "Kaliteyi kalıcı olarak artırır. 5 yılda amortismanla vergiden düşülür.");
    indirilecekKdv += tutar - tutar / (1 + K.kdv.genel);
    s.setupAmortisman += tutar / (1 + K.kdv.genel) / (K.amortismanYili * 12);
    s.ekipman = true;
  }

  // --- Talep ---
  const acikSaat = clamp(kararlar.acikSaat, 8, 16);
  const fe = urunFiyatEndeksleri(kararlar.fiyatlar, fs, T);
  const q = kalite(s);
  const kap = kapasiteHesapla(s, acikSaat);
  const t = T.talep;
  const c = D.talep.katsayi;
  const talepCarpani = s.aktifEtkiler.filter((e) => e.id === "talep").reduce((a, e) => a * e.carpan, 1);
  const ilkAy = ay === 1 ? 0.7 : 1; // ruhsat ve açılış süreci: ilk ay ~3 hafta açık
  const potansiyel = MAHALLE.nufus * t.kisiBasiAylikZiyaret * t.sezonsallik[takvimAyi - 1] * talepCarpani;
  const dk = MAHALLE.dukkanlar.find((d) => d.id === s.dukkanId)!;
  const fayda = (kal: number, bil: number, mem: number, kon: number, fi: number, saat: number) =>
    c.kalite * kal + c.bilinirlik * Math.log(Math.max(bil, 0.01)) + c.memnuniyet * mem + c.konum * kon
    - c.fiyat * MAHALLE.fiyatHassasiyeti * (fi - 1) + c.saat * ((saat - 12) / 4);

  // Rakipler fiyatlarını belli aralıklarla enflasyona göre günceller; arada fiyatları erir.
  for (const r of s.rakipler) {
    if (!r.acik) continue;
    if (ay - r.sonFiyatAyi >= r.fiyatlamaPeriyodu) { r.fiyatEndeksi = r.tabanEndeks; r.sonFiyatAyi = ay; }
    else r.fiyatEndeksi /= 1 + s.aylikEnflasyon;
    r.bilinirlik = clamp(r.bilinirlik + 0.01 * (0.75 - r.bilinirlik));
  }
  // Yeni açılan dükkâna ilk aylarda merakla gelinir; etkisi 4 ayda söner.
  const yenilik = D.talep.yenilikBonusu * Math.max(0, 1 - (ay - 1) / 4);
  const oyuncuU = fayda(q, s.bilinirlik, s.memnuniyet, dk.konum, fe.ortalama, acikSaat) + yenilik;
  let npcHak = ek.npcSiniri ?? Infinity;
  const rakipU = s.rakipler.map((r) => (r.acik && npcHak-- > 0 ? fayda(r.kalite, r.bilinirlik, r.memnuniyet, r.konum, r.fiyatEndeksi, 12) : -Infinity));
  const oyuncuRakipU = (ek.oyuncuRakipler ?? []).map((r) => fayda(r.kalite, r.bilinirlik, r.memnuniyet, r.konum, r.fiyatEndeksi, 12));
  const payda = Math.exp(t.disariSecenekFaydasi) + Math.exp(oyuncuU) + [...rakipU, ...oyuncuRakipU].reduce((a, u) => a + Math.exp(u), 0);
  const pay = Math.exp(oyuncuU) / payda;
  const stok = T.stok[kararlar.stok];
  const talepEden = potansiyel * pay * ilkAy;
  const stokKaybi = talepEden * stok.kayipTalep;
  const kapasite = kap.kapasite * ilkAy;
  const musteri = Math.min(talepEden - stokKaybi, kapasite);
  const kapasiteKaybi = Math.max(0, talepEden - stokKaybi - kapasite);

  // Rakiplerin payı: çok düşük kalan rakip zamanla kapanır
  s.rakipler.forEach((r, i) => {
    if (!r.acik || rakipU[i] === -Infinity) return;
    const rp = Math.exp(rakipU[i]) / payda;
    r.dusukPayAy = rp < 0.06 ? r.dusukPayAy + 1 : 0;
    if (r.dusukPayAy >= 6) {
      r.acik = false;
      olaylar.push({ id: "rakip-kapandi", baslik: `${r.ad} kapandı`, tur: "iyi", metin: "Mahalledeki bir rakip müşteri bulamayınca kepenk indirdi." });
    }
  });

  // --- Gelir ---
  // Her ürünün KDV oranı farklı olabilir (ekmek %1, paketli gıda %10, içecek ve temizlik %20).
  let ciroKdvDahil = 0, ciroNet = 0, malMaliyetiNet = 0, malKdv = 0;
  for (const u of T.urunler) {
    const adet = musteri * u.pay * t.kisiBasiUrun * fe.urun[u.id] ** -u.esneklik;
    const satis = adet * (kararlar.fiyatlar[u.id] ?? u.refFiyat);
    ciroKdvDahil += satis;
    ciroNet += satis / (1 + u.kdv);
    const mal = adet * u.maliyet * fs * s.toptanCarpani * (1 + stok.fire) * (s.lonca?.uye ? 1 - D.lonca.iskonto : 1);
    malMaliyetiNet += mal;
    malKdv += mal * u.kdv;
  }
  const hesaplananKdv = ciroKdvDahil - ciroNet;

  // --- Giderler ---
  const malOdeme = malMaliyetiNet + malKdv;
  indirilecekKdv += malKdv;
  matrahGider += malMaliyetiNet;
  if (s.lonca?.uye && (ay - s.lonca.uyelikAyi) % 6 === 0) olaylar.push({ id: "ortak-alim", baslik: "Ahi Ocağı ortak alımı", tur: "iyi", metin: `Lonca toptancıdan birlikte alım yaptı, mal alışında %${Math.round(D.lonca.iskonto * 100)} iskonto aldın (yaklaşık ${fmt(malOdemeIskontosuz(malMaliyetiNet + malKdv) - (malMaliyetiNet + malKdv))}).` });
  gider("mal", T.davranis === "berber" ? "Sarf ve kozmetik (toptancı)" : "Mal alışı (toptancı)", malOdeme, `${T.urunler.map((u) => u.ad.toLocaleLowerCase("tr-TR")).join(", ")}. Fire payı %${Math.round(stok.fire * 100)} ve alış KDV'si dahil.`);

  const kira = kiraBrut(s.netKira, K);
  gider("kira", "Kira (ev sahibine net)", s.netKira, "Ev sahibine yatırılan net kira.");
  gider("stopaj", "Kira stopajı", kira.stopaj, `Kiracı olarak brüt kiranın %${K.kiraStopaji * 100}'sini ev sahibi adına vergi dairesine yatırırsın.`);
  matrahGider += kira.brut;

  let personelToplam = 0, personelBrut = 0;
  for (const p of s.personel) { personelToplam += isverenMaliyeti(p.brutMaas, K); personelBrut += p.brutMaas; }
  gider("maas", "Personel brüt maaşları", personelBrut, `${s.personel.length} çalışan. Net maaş + çalışanın SGK ve vergi kesintileri.`);
  gider("sgk", "İşveren SGK primi", personelToplam - personelBrut, `Brüt maaşın %${((K.sgk.isverenOrani - K.sgk.hazineTesvikPuani) * 100).toFixed(2)}'i (5 puanlık teşvik dahil).`);
  matrahGider += personelToplam;

  const bagkur = bagkurPrimi(s.asgariBrut, K);
  gider("bagkur", "Bağ-Kur primi (senin)", bagkur, "İşletme sahibi olarak kendi sosyal güvenlik primin. En düşük kazanç üzerinden.");
  matrahGider += bagkur;

  const faturaNet = (T.giderler.faturaSabit + T.giderler.faturaSaatBasi * acikSaat * D.kapasite.acikGun + T.giderler.faturaMusteriBasi * musteri) * fs;
  gider("fatura", "Elektrik, su, doğalgaz, internet", faturaNet * (1 + K.kdv.genel), "Açık saatlere ve müşteri sayısına göre değişir.");
  indirilecekKdv += faturaNet * K.kdv.genel;
  matrahGider += faturaNet;

  const sarfNet = T.giderler.sarfMusteriBasi * musteri * fs;
  gider("sarf", "Sarf malzeme ve temizlik", sarfNet * (1 + K.kdv.genel), "Poşet, ambalaj, peçete, havlu, temizlik malzemesi.");
  indirilecekKdv += sarfNet * K.kdv.genel;
  matrahGider += sarfNet;

  const limited = s.sirketTuru === "limited";
  const muhasebeNet = (limited ? K.limited.muhasebe : D.giderler.muhasebe) * fs;
  gider("muhasebe", "Mali müşavir", muhasebeNet * (1 + K.kdv.genel), limited ? "Limited şirket: bilanço esası defter, kurumlar vergisi beyannamesi, bordro." : "İşletme defteri, beyanname ve bordro hizmeti.");
  indirilecekKdv += muhasebeNet * K.kdv.genel;
  matrahGider += muhasebeNet;

  const pos = ciroKdvDahil * D.giderler.posKomisyon;
  gider("pos", "POS komisyonu", pos, "Kartlı satışlardan bankanın kestiği pay.");
  matrahGider += pos;

  const pazarlama = Math.max(0, kararlar.pazarlama);
  gider("pazarlama", "Pazarlama", pazarlama, "El ilanı, sosyal medya reklamı, kampanya.");
  indirilecekKdv += pazarlama - pazarlama / (1 + K.kdv.genel);
  matrahGider += pazarlama / (1 + K.kdv.genel);

  // Kredi ve KMH
  let faiz = 0, anaparaOdeme = 0;
  for (const kr of s.krediler) {
    if (kr.kalanTaksit <= 0) continue;
    const f = kr.kalanAnapara * (kr.oran ?? D.faiz.krediAylik);
    faiz += f; anaparaOdeme += kr.taksit - f;
    kr.kalanAnapara -= kr.taksit - f; kr.kalanTaksit--;
  }
  s.krediler = s.krediler.filter((k) => k.kalanTaksit > 0);
  if (faiz + anaparaOdeme > 0) gider("kredi", "Kredi taksiti", faiz + anaparaOdeme, `Faiz ${fmt(faiz)}, anapara ${fmt(anaparaOdeme)}. Yalnızca faiz gider yazılır.`);
  const kmhFaiz = s.kmh * D.faiz.kmhAylik;
  if (kmhFaiz > 0) gider("kmh", "Ek hesap (KMH) faizi", kmhFaiz, `Eksi bakiye için banka aylık %${(D.faiz.kmhAylik * 100).toFixed(1)} faiz işletir.`);
  matrahGider += faiz + kmhFaiz;

  // Limited şirkete dönüşüm
  if (kararlar.limitedeGec && s.sirketTuru !== "limited" && s.sirketTuruGelecek !== "limited") {
    const t = K.limited.donusumMasrafi * fs;
    gider("donusum", "Limited şirkete dönüşüm", t, "Noter, ticaret sicil, sermaye yatırma ve kuruluş işlemleri. Gelecek Ocak'tan itibaren geçerli olur.");
    matrahGider += t;
    s.sirketTuruGelecek = "limited";
    olaylar.push({ id: "donusum", baslik: "Limited şirket başvurusu", tur: "bilgi", metin: "Şirketin gelecek Ocak'tan itibaren limited şirket olacak." });
  }

  // Ahi Ocağı (lonca)
  // NPC üyeler aidat yatırır, ara sıra sandıktan borç alıp geri öder
  l.sandik += D.lonca.aidat * fs * D.lonca.npcUye * (0.7 + rng() * 0.3);
  l.sandik = Math.max(0, l.sandik - D.lonca.aidat * fs * rng() * 3);
  if (l.uye) {
    const aidat = D.lonca.aidat * fs;
    gider("aidat", "Ahi Ocağı aidatı", aidat, "Loncanın dayanışma sandığına aylık katkın. Gider olarak yazılır.");
    matrahGider += aidat;
    l.sandik += aidat;
    if (kararlar.loncaBorcAl && kararlar.loncaBorcAl > 0 && !l.borc) {
      const P = Math.min(kararlar.loncaBorcAl, loncaBorcLimiti(s));
      if (P > 0) {
        l.sandik -= P; s.nakit += P;
        l.borc = { kalan: P, taksit: P / D.lonca.borcTaksit, kalanTaksit: D.lonca.borcTaksit };
        olaylar.push({ id: "lonca-borc", baslik: "Dayanışma sandığından borç", tur: "bilgi", metin: `${fmt(P)} faizsiz borç aldın. ${D.lonca.borcTaksit} ay boyunca ${fmt(P / D.lonca.borcTaksit)} geri ödeyeceksin.` });
      }
    }
  }
  let loncaTaksit = 0;
  if (l.borc) {
    loncaTaksit = Math.min(l.borc.taksit, l.borc.kalan);
    gider("loncaborc", "Sandık borcu taksiti", loncaTaksit, "Dayanışma sandığından aldığın faizsiz borcun taksiti. Gider değildir, anapara geri ödemesidir.");
    l.borc.kalan -= loncaTaksit; l.borc.kalanTaksit--; l.sandik += loncaTaksit;
    if (l.borc.kalanTaksit <= 0 || l.borc.kalan < 1) l.borc = null;
  }

  // Sahibe para çekme (şahısta vergisiz, limitedde %15 kâr payı stopajı)
  const cek = Math.max(0, Math.min(kararlar.sahibeCek ?? 0, s.nakit + ciroKdvDahil));
  if (cek > 0) {
    const stopaj = limited ? cek * K.limited.karPayiStopaji : 0;
    gider("sahibe", limited ? "Kâr payı (ortağa)" : "Kendine çektiğin para", cek - stopaj, limited ? "Ortak olarak şirketten aldığın net kâr payı. Gider değildir." : "İşletmeden cebine aldığın para. Şahıs şirketinde ayrıca vergilendirilmez, çünkü kâr zaten gelir vergisine tabi.");
    if (stopaj > 0) gider("karpayi", "Kâr payı stopajı", stopaj, `Dağıtılan kârın %${K.limited.karPayiStopaji * 100}'i vergi dairesine.`);
    s.sahibeCekilenNet = (s.sahibeCekilenNet ?? 0) + cek - stopaj;
    s.odenenKarPayiStopaji = (s.odenenKarPayiStopaji ?? 0) + stopaj;
  }

  // KDV beyanı (basitleştirme: ay sonunda ödenir)
  const kdvFark = hesaplananKdv - indirilecekKdv - s.devredenKdv;
  const odenecekKdv = Math.max(0, kdvFark);
  s.devredenKdv = Math.max(0, -kdvFark);
  gider("kdv", "KDV ödemesi", odenecekKdv, odenecekKdv > 0
    ? `Müşteriden tahsil ettiğin KDV (${fmt(hesaplananKdv)}) eksi alışlarda ödediğin KDV. Senin paran değil, devletin emanetiydi.`
    : `Bu ay ödenecek KDV yok. ${fmt(s.devredenKdv)} sonraki aya devrediyor.`);

  // Gelir vergisi taksiti
  const buAy = s.vergiTaksitleri.filter((v) => v.ay === ay);
  const taksit = buAy.reduce((a, v) => a + v.tutar, 0);
  s.vergiTaksitleri = s.vergiTaksitleri.filter((v) => v.ay !== ay);
  for (const v of buAy) {
    if (v.tur === "kurumlar") gider("kurumlar", "Kurumlar vergisi", v.tutar, `${v.yil} yılı şirket kârının %${K.limited.kurumlarVergisi * 100}'i. Beyan ve ödeme Nisan'da.`);
    else gider("gelirvergisi", "Gelir vergisi taksiti", v.tutar, "Geçen yılın kazancı üzerinden yıllık beyanname, Mart ve Temmuz'da iki taksit.");
  }
  s.odenenGelirVergisi += taksit;

  matrahGider += s.setupAmortisman;
  const muhasebeKari = ciroNet - matrahGider;
  s.yilKari += muhasebeKari;

  // --- Nakit ---
  const toplamGider = giderler.reduce((a, g) => a + g.tutar, 0);
  const nakitAkisi = ciroKdvDahil - toplamGider;
  s.nakit += nakitAkisi;
  if (s.nakit < 0) { s.kmh += -s.nakit; s.nakit = 0; }
  else if (s.kmh > 0) { const o = Math.min(s.kmh, s.nakit); s.kmh -= o; s.nakit -= o; }
  const kmhLimit = D.faiz.kmhLimit * fs;
  if (s.kmh > kmhLimit) {
    s.iflas = true; s.bitti = true;
    olaylar.push({ id: "iflas", baslik: "İflas", tur: "kotu", metin: `Ek hesap limitin (${fmt(kmhLimit)}) doldu, kira ve maaşları ödeyemedin. Kepenk kapandı.` });
  }

  // Yıl sonu: gelir vergisi tahakkuku
  if (takvimAyi === 12) {
    let matrah = s.yilKari;
    s.zararlar = s.zararlar.filter((z) => yil - z.yil <= K.zararMahsupYili);
    for (const z of s.zararlar) { if (matrah <= 0) break; const m = Math.min(z.tutar, matrah); z.tutar -= m; matrah -= m; }
    s.zararlar = s.zararlar.filter((z) => z.tutar > 0);
    if (matrah < 0) s.zararlar.push({ yil, tutar: -matrah });
    const vergi = s.sirketTuru === "limited" ? Math.max(0, matrah) * K.limited.kurumlarVergisi : gelirVergisi(matrah, K);
    if (vergi > 0 && s.sirketTuru === "limited") {
      s.vergiTaksitleri.push({ ay: ay + K.limited.kurumlarOdemeAyi, tutar: vergi, yil, tur: "kurumlar" });
      olaylar.push({ id: "beyan", baslik: `${yil} yılı kurumlar vergisi hesaplandı`, tur: "uyari", metin: `Şirketin yıllık kârı ${fmt(matrah)}, kurumlar vergisi ${fmt(vergi)}. Nisan'da tek seferde ödenecek.` });
    } else if (vergi > 0) {
      const [a1, a2] = K.gelirVergisiOdemeAylari;
      s.vergiTaksitleri.push({ ay: ay + a1, tutar: vergi / 2, yil, tur: "gelir" }, { ay: ay + a2, tutar: vergi / 2, yil, tur: "gelir" });
      olaylar.push({ id: "beyan", baslik: `${yil} yılı gelir vergisi hesaplandı`, tur: "uyari", metin: `Yıllık matrah ${fmt(matrah)}, vergi ${fmt(vergi)}. Mart ve Temmuz'da ikiye bölünüp ödenecek. Nakit ayır!` });
    } else {
      olaylar.push({ id: "beyan", baslik: `${yil} yılı gelir vergisi`, tur: "bilgi", metin: s.yilKari < 0 ? `Yılı ${fmt(-s.yilKari)} zararla kapattın. Zarar 5 yıl boyunca sonraki kârlardan düşülebilir.` : "Bu yıl ödenecek gelir vergisi çıkmadı." });
    }
    s.yilKari = 0;
  }

  // --- Dükkân değerleri güncellenir ---
  const adil = clamp(0.8 - 1.3 * (fe.ortalama - 1));
  const hizmet = clamp(1 - (2 * kapasiteKaybi) / Math.max(1, talepEden)) * (0.5 + 0.5 * kap.karsilama);
  const hedef = 0.45 * q + 0.3 * adil + 0.25 * hizmet;
  s.memnuniyet = clamp(s.memnuniyet + 0.4 * (hedef - s.memnuniyet));
  const pzEtki = D.pazarlama.etki * (1 - Math.exp(-pazarlama / (D.pazarlama.olcek * fs)));
  const agiz = D.bilinirlik.agizdanAgiza * s.memnuniyet * Math.min(1, musteri / 3000);
  s.bilinirlik = clamp(s.bilinirlik + (1 - s.bilinirlik) * (agiz + pzEtki) - D.bilinirlik.sonum * s.bilinirlik);
  s.dekor = Math.max(0.2, s.dekor - T.dekorAsinma);
  s.sahipBeceri = clamp(s.sahipBeceri + 0.006, 0, 0.8);

  // Personel: beceri artar, düşük maaş veya fazla yük istifa getirir
  const yuk = musteri / Math.max(1, kap.servis);
  const kalanPersonel: Personel[] = [];
  for (const p of s.personel) {
    p.beceri = clamp(p.beceri + D.personel.beceriArtisi, 0, 0.9);
    const beklenen = s.asgariBrut * D.personel[p.tip].maasCarpani * D.personel.piyasaMaasCarpani;
    const eksik = Math.max(0, (beklenen - p.brutMaas) / beklenen);
    const olasilik = D.personel.istifaTaban + 1.5 * eksik + (yuk > 0.95 ? 0.06 : 0);
    if (ay > p.baslangicAyi && rng() < olasilik) {
      if (T.ustaBagliligi > 0) {
        // Hizmet işlerinde müşteri ustaya bağlıdır: usta giderse müşterisinin bir kısmını götürür.
        const etki = T.ustaBagliligi * (p.beceri / 0.7);
        s.bilinirlik = clamp(s.bilinirlik - etki);
        s.memnuniyet = clamp(s.memnuniyet - etki / 2);
      }
      olaylar.push({ id: "istifa", baslik: `${p.ad} istifa etti`, tur: "kotu", metin: eksik > 0.02 ? "Maaşını piyasanın altında buldu ve başka bir kafeye geçti." : yuk > 0.95 ? "İş yükünden yoruldu ve ayrıldı." : "Kişisel nedenlerle ayrıldı." });
    } else kalanPersonel.push(p);
  }
  s.personel = kalanPersonel;

  s.aktifEtkiler = s.aktifEtkiler.filter((e) => e.bitisAy > ay);
  // Kur şokunun toptan farkı, perakende fiyatlar yetiştikçe kapanır
  if (s.toptanCarpani > 1) s.toptanCarpani = 1 + (s.toptanCarpani - 1) * 0.75;
  // Enflasyon: gelecek ayın fiyat seviyesi
  const ekEnf = s.aktifEtkiler.filter((e) => e.id === "enflasyon").reduce((a, e) => a + e.carpan, 0);
  s.aylikEnflasyon = D.enflasyon.aylikBaz + ekEnf;
  s.fiyatSeviyesi *= 1 + s.aylikEnflasyon;

  // --- İtibar ve lonca hedefi ---
  const I = D.itibar;
  let itibar = s.itibar ?? I.baslangic;
  itibar += s.kmh > 0 ? I.kmh : I.zamanindaOdeme;
  itibar += olaylar.filter((o) => o.id === "istifa").length * I.istifa;
  if (s.memnuniyet > 0.7) itibar += I.memnuniyetYuksek; else if (s.memnuniyet < 0.45) itibar += I.memnuniyetDusuk;
  if (loncaTaksit > 0) itibar += s.kmh > 0 ? I.loncaGecikme : I.loncaOdeme;
  let hedefSonuc: AyRaporu["hedefSonuc"];
  if (l.uye && l.hedef) {
    const h = l.hedef;
    const basari = h.tur === "memnuniyet" ? s.memnuniyet >= 0.7
      : h.tur === "pazarlama" ? pazarlama >= 10000 * fs
      : h.tur === "adilFiyat" ? fe.ortalama >= 0.95 && fe.ortalama <= 1.1
      : s.personel.every((p) => p.brutMaas >= s.asgariBrut * D.personel[p.tip].maasCarpani * D.personel.piyasaMaasCarpani * 0.98);
    hedefSonuc = { metin: h.metin, basari };
    if (basari) {
      l.rozet++; itibar += I.hedef; s.bilinirlik = clamp(s.bilinirlik + 0.03);
      olaylar.push({ id: "hedef", baslik: "Lonca hedefi başarıldı", tur: "iyi", metin: `${h.metin} Rozet kazandın, mahallede adın duyuldu.` });
    }
  }
  s.itibar = clamp(itibar, 0, 100);
  if (l.uye) {
    l.hedef = HEDEFLER[Math.floor(rng() * HEDEFLER.length)];
    // Loncadan haber: bekleyen olaylar konuşulur
    const kim = () => D.lonca.uyeler[Math.floor(rng() * D.lonca.uyeler.length)];
    const b = s.bekleyenOlaylar[0];
    const metin = b?.id === "kur" ? "Toptancı fiyat listesini yarın değiştirecekmiş, stok yapan yapsın."
      : b?.id === "rakip" ? "Karşıdaki dükkânı tutan zincirmiş, haberiniz olsun."
      : b?.id === "altyapi" ? "Belediyeden duydum, sokağı kazacaklar. Müşteri azalır."
      : ["Bu ay kiralar yine konuşuluyor, sözleşmesi yenilenecek olan dikkat etsin.", "Sandıkta para var, sıkışan olursa çekinmesin.", "Fiyat kıranla değil, kaliteyle yarışalım.", "Muhasebeciler beyanname dönemini hatırlatıyor."][Math.floor(rng() * 4)];
    l.mesajlar = [{ kim: kim(), metin, ay }, ...l.mesajlar].slice(0, 8);
  }

  // --- Rapor ---
  const borc = s.krediler.reduce((a, k) => a + k.kalanAnapara, 0);
  const odenecekVergi = s.vergiTaksitleri.reduce((a, v) => a + v.tutar, 0);
  const aylikSabit = toplamGider - malOdeme - odenecekKdv - taksit;
  const ayYeter = aylikSabit > 0 ? s.nakit / aylikSabit : 99;
  const rapor: AyRaporu = {
    ay, yil, takvimAyi,
    ciroKdvDahil, ciroNet, musteri: Math.round(musteri),
    kayipMusteriKapasite: Math.round(kapasiteKaybi), kayipMusteriStok: Math.round(stokKaybi),
    pazarPayi: pay, potansiyelMusteri: Math.round(potansiyel),
    ortalamaFis: musteri > 0 ? ciroKdvDahil / musteri : 0,
    giderler, toplamGider, nakitAkisi, muhasebeKari,
    nakit: s.nakit, krediBorcu: borc, kmh: s.kmh, odenecekVergi,
    itibar: s.itibar, hedefSonuc,
    kalite: q, memnuniyet: s.memnuniyet, bilinirlik: s.bilinirlik, fiyatEndeksi: fe.ortalama,
    kapasite: Math.round(kapasite), olaylar,
    ozet: "", ipucu: "",
    fiyatSeviyesi: fs,
  };
  rapor.ozet = (nakitAkisi >= 0 ? `Bu ay kasaya ${fmt(nakitAkisi)} girdi` : `Bu ay kasadan ${fmt(-nakitAkisi)} eksildi`)
    + (s.iflas ? "." : s.kmh > 0 ? `, ek hesabın ${fmt(s.kmh)} eksiye düştü.` : `, nakitin yaklaşık ${ayYeter >= 24 ? "2 yılı aşkın" : Math.max(0, Math.floor(ayYeter)) + " aylık"} sabit gidere yeter.`);
  rapor.ipucu = ipucuBul(s, rapor, kap.karsilama, kararlar);

  s.ay = ay;
  s.kararlar = { ...kararlar, isAl: [], isCikar: [], maasDegistir: {}, krediCek: 0, tadilatYenile: false, ekipmanAl: false, limitedeGec: false, sahibeCek: 0, loncayaKatil: false, loncadanAyril: false, loncaBorcAl: 0 };
  s.raporlar.push(rapor);
  if (ay >= SEZON_AY) s.bitti = true;
  return s;
}

function ipucuBul(s: OyunDurumu, r: AyRaporu, karsilama: number, k: Kararlar): string {
  const yaklasanVergi = s.vergiTaksitleri.filter((v) => v.ay <= r.ay + 3).reduce((a, v) => a + v.tutar, 0);
  if (yaklasanVergi > s.nakit) return `Önümüzdeki aylarda ${fmt(yaklasanVergi)} gelir vergisi ödeyeceksin ama kasanda ${fmt(s.nakit)} var. Şimdiden nakit biriktir.`;
  if (s.kmh > 0) return "Ek hesap faizi çok pahalı. Giderleri kıs ya da fiyatları gözden geçir; gerekirse daha ucuz faizli kredi düşün.";
  if (karsilama < 1) return `Personelin çalışma saatleri dükkânın açık kalma saatini karşılamıyor (%${Math.round(karsilama * 100)}). Ya saatleri kısalt ya da eleman al.`;
  if (r.kayipMusteriKapasite > r.musteri * 0.05) return `Kapasite yetmediği için ${r.kayipMusteriKapasite.toLocaleString("tr-TR")} müşteri kapıdan döndü. Eleman almayı ya da saatleri uzatmayı düşün.`;
  if (r.fiyatEndeksi < 0.9) return `Fiyatların piyasanın %${Math.round((1 - r.fiyatEndeksi) * 100)} altında. Enflasyon fiyatını eritiyor olabilir; maliyetlerin her ay artıyor.`;
  if (r.fiyatEndeksi > 1.2 && r.pazarPayi < 0.12) return "Fiyatların mahallenin epey üstünde ve müşteri payın düşük. Kalite bunu taşımıyorsa fiyatı indir.";
  if (s.personel.some((p) => p.brutMaas < s.asgariBrut * D.personel[p.tip].maasCarpani * D.personel.piyasaMaasCarpani * 0.98)) return "Bazı çalışanların maaşı piyasanın altında, istifa riski yüksek.";
  if (r.bilinirlik < 0.35) return "Mahallede seni bilen az. Pazarlamaya biraz daha bütçe ayırmak ilk aylarda en hızlı etkiyi verir.";
  if (k.stok === "bol" && r.musteri > 0) return "Bol stok müşteri kaçırmıyor ama %10 fire veriyor. Talep oturduysa 'normal' stok daha kârlı olabilir.";
  if (s.dekor < s.dekorTaban - 0.1) return "Dükkân yıpranmaya başladı, kalite düşüyor. Tadilat yenilemeyi düşün.";
  return "İşler yolunda. Fiyatlarını enflasyona göre düzenli güncellemeyi unutma.";
}

// ---------- Sezon sonu özeti ----------

export function sezonOzeti(s: OyunDurumu) {
  const rs = s.raporlar;
  const toplamNakitAkisi = rs.reduce((a, r) => a + r.nakitAkisi, 0);
  const enDusukNakit = Math.min(...rs.map((r) => r.nakit - r.kmh));
  const borc = s.krediler.reduce((a, k) => a + k.kalanAnapara, 0);
  const limited = s.sirketTuru === "limited";
  const odenecekVergi = s.vergiTaksitleri.reduce((a, v) => a + v.tutar, 0) + Math.max(0, limited ? s.yilKari * K.limited.kurumlarVergisi : gelirVergisi(s.yilKari, K));
  const depozito = MAHALLE.dukkanlar.find((d) => d.id === s.dukkanId)!.netKira * D.giderler.depozitoKira;
  const loncaBorc = s.lonca?.borc?.kalan ?? 0;
  const netVarlik = s.nakit - s.kmh - borc - loncaBorc - odenecekVergi + depozito;
  // Limitedde şirkette kalan kâr ortağa geçerken %15 stopaj kesilir
  const kalanKar = netVarlik - s.baslangicSermaye;
  const dagitimStopaji = limited && kalanKar > 0 ? kalanKar * K.limited.karPayiStopaji : 0;
  const kazanc = kalanKar - dagitimStopaji + (s.sahibeCekilenNet ?? 0);
  const aylikKazanc = kazanc / Math.max(1, rs.length);
  // Sahip maaş çekmedi; aylık kazancı aynı dönemin ortalama net asgari ücretiyle kıyasla
  const ortAsgari = (K.asgariUcret.net + s.asgariNet) / 2;
  let gerceklik: string;
  if (s.iflas) gerceklik = `Bu kararlarla gerçek hayatta ${rs.length}. ayda kepenk kapatırdın.`;
  else if (aylikKazanc < 0) gerceklik = "Bu kararlarla 3 yıl ayakta kaldın ama birikimini eriterek. Gerçek hayatta bu, cebinden para koyarak çalışmak demek.";
  else if (aylikKazanc < ortAsgari) gerceklik = `Bu kararlarla 3 yıl ayakta kalırdın, ama ayda ortalama ${fmt(aylikKazanc)} kazanırdın: asgari ücretin altında.`;
  else if (aylikKazanc < ortAsgari * 3) gerceklik = `Bu kararlarla 3 yıl ayakta kalırdın ve ayda ortalama ${fmt(aylikKazanc)} kazanırdın: asgari ücretin ${(aylikKazanc / ortAsgari).toFixed(1)} katı.`;
  else gerceklik = `Bu kararlarla ayda ortalama ${fmt(aylikKazanc)} kazanırdın. İkinci şubeyi açabilirdin.`;
  return { ay: rs.length, iflas: s.iflas, toplamNakitAkisi, enDusukNakit, netVarlik, kazanc, aylikKazanc, odenenGelirVergisi: s.odenenGelirVergisi, odenecekVergi, gerceklik,
    sahibeCekilen: s.sahibeCekilenNet ?? 0, dagitimStopaji, karPayiStopaji: s.odenenKarPayiStopaji ?? 0, itibar: s.itibar ?? 50, rozet: s.lonca?.rozet ?? 0, sirketTuru: s.sirketTuru ?? "sahis" };
}
