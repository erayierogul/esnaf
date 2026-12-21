import kurallar2026 from "../kurallar/2026.json";
import dengeJson from "../ayarlar/denge.json";
import kafeJson from "../ayarlar/kafe.json";
import mahalleJson from "../ayarlar/mahalle.json";
import { monthRng } from "./rng";
import { bagkurPrimi, cikisTazminati, gelirVergisi, isverenMaliyeti, kiraBrut } from "./vergi";
import type {
  AyRaporu, GiderSatiri, Kararlar, Kredi, Mod, Olay, OyunDurumu, PaketId, Personel, PersonelTipi, Rakip,
} from "./types";

export const K = kurallar2026;
export const D = dengeJson;
export const KAFE = kafeJson;
export const MAHALLE = mahalleJson;

export const SEZON_AY = 36;
export const BASLANGIC_YILI = 2026;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export interface KurulumSecimi {
  mod: Mod;
  dukkanId: string;
  paket: PaketId;
  personel: PersonelTipi[];
  tohum?: number;
}

export function varsayilanFiyatlar(fiyatSeviyesi = 1): Record<string, number> {
  const f: Record<string, number> = {};
  for (const u of KAFE.urunler) f[u.id] = Math.round((u.refFiyat * fiyatSeviyesi) / 5) * 5;
  return f;
}

/** Kepenk açmadan önceki tek seferlik masraflar. */
export function kurulumMaliyeti(dukkanId: string, paket: PaketId) {
  const dk = MAHALLE.dukkanlar.find((d) => d.id === dukkanId)!;
  const p = KAFE.paketler[paket];
  const depozito = dk.netKira * D.giderler.depozitoKira;
  const ruhsat = D.giderler.ruhsatHarci;
  return { depozito, ruhsat, tadilat: p.maliyet, toplam: depozito + ruhsat + p.maliyet };
}

const personelAdlari = ["Elif", "Mert", "Zeynep", "Burak", "Ayşe", "Emre", "Selin", "Can", "Deniz", "Kaan", "Ece", "Onur"];

function yeniPersonel(s: OyunDurumu, tip: PersonelTipi, ay: number): Personel {
  const t = D.personel[tip];
  const ad = personelAdlari[(s.sonrakiPersonelId * 7 + s.tohum) % personelAdlari.length];
  return {
    id: s.sonrakiPersonelId++,
    ad: `${ad} (${t.ad.toLowerCase()})`,
    tip,
    brutMaas: Math.round(s.asgariBrut * t.maasCarpani),
    beceri: t.beceri,
    baslangicAyi: ay,
  };
}

export function yeniOyun(secim: KurulumSecimi): OyunDurumu {
  const tohum = secim.tohum ?? Math.floor(Math.random() * 2 ** 31);
  const dk = MAHALLE.dukkanlar.find((d) => d.id === secim.dukkanId)!;
  const paket = KAFE.paketler[secim.paket];
  const sermaye = MAHALLE.modlar[secim.mod].sermaye;
  const kur = kurulumMaliyeti(secim.dukkanId, secim.paket);
  const s: OyunDurumu = {
    surum: 1,
    tohum,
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
    yilKari: -kur.ruhsat,
    zararlar: [],
    vergiTaksitleri: [],
    odenenGelirVergisi: 0,
    setupAmortisman: kur.tadilat / (1 + K.kdv.genel) / (K.amortismanYili * 12),
    rakipler: MAHALLE.npc.map((n, i) => ({
      ...n, tabanEndeks: n.fiyatEndeksi, fiyatlamaPeriyodu: 3 + (i % 3), acik: true, dusukPayAy: 0, sonFiyatAyi: 0,
    })),
    bekleyenOlaylar: [],
    aktifEtkiler: [],
    kararlar: { fiyatlar: varsayilanFiyatlar(), stok: "normal", acikSaat: 12, pazarlama: 15000 },
    raporlar: [],
    iflas: false,
    bitti: false,
  };
  for (const tip of secim.personel) s.personel.push(yeniPersonel(s, tip, 1));
  return s;
}

export function takvim(ay: number) {
  return { yil: BASLANGIC_YILI + Math.floor((ay - 1) / 12), takvimAyi: ((ay - 1) % 12) + 1 };
}

export const AY_ADLARI = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

export function urunFiyatEndeksleri(fiyatlar: Record<string, number>, fiyatSeviyesi: number) {
  const r: Record<string, number> = {};
  let toplam = 0;
  for (const u of KAFE.urunler) {
    r[u.id] = (fiyatlar[u.id] ?? u.refFiyat) / (u.refFiyat * fiyatSeviyesi);
    toplam += r[u.id] * u.pay;
  }
  return { urun: r, ortalama: toplam };
}

function kalite(s: OyunDurumu) {
  const beceriler = [s.sahipBeceri, ...s.personel.map((p) => p.beceri)];
  const ort = beceriler.reduce((a, b) => a + b, 0) / beceriler.length;
  return clamp(0.6 * s.dekor + 0.4 * ort + (s.ekipman ? KAFE.ekipman.kaliteArtisi : 0));
}

export function kapasiteHesapla(s: OyunDurumu, acikSaat: number) {
  const c = D.kapasite;
  const kisiSaat = (s.personel.length + 1) * c.aylikCalismaSaati;
  const acikSaatAy = acikSaat * c.acikGun;
  const karsilama = clamp(kisiSaat / acikSaatAy);
  const etkinSaat = acikSaatAy * karsilama;
  const servis = Math.min(kisiSaat, etkinSaat * 3) * c.kisiSaatBasiMusteri;
  const oturma = s.sandalye * etkinSaat * c.sandalyeSaatBasiMusteri;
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
      s.toptanCarpani *= 1.12;
      s.aktifEtkiler.push({ id: "enflasyon", bitisAy: ay + 3, carpan: 0.012 });
      olaylar.push({ id: "kur", baslik: "Kur şoku", tur: "kotu", metin: "Döviz yükseldi. Toptan kahve, süt ve şeker fiyatları %12 arttı, enflasyon üç ay hızlanacak." });
    } else if (b.id === "rakip") {
      const r: Rakip = { ad: "Yeni Nesil Kahveci", kalite: 0.68, bilinirlik: 0.3, memnuniyet: 0.65, konum: 0.85, fiyatEndeksi: 0.95, tabanEndeks: 0.95, fiyatlamaPeriyodu: 4, kapasite: 6500, acik: true, dusukPayAy: 0, sonFiyatAyi: ay };
      s.rakipler.push(r);
      olaylar.push({ id: "rakip", baslik: "Karşına rakip açıldı", tur: "kotu", metin: `${r.ad} kepenk açtı. Açılışa özel fiyatlarla müşteri çekmeye çalışacak.` });
    } else if (b.id === "altyapi") {
      s.aktifEtkiler.push({ id: "talep", bitisAy: ay + 1, carpan: 0.8 });
      olaylar.push({ id: "altyapi", baslik: "Sokakta altyapı çalışması", tur: "kotu", metin: "Doğalgaz kazısı başladı. İki ay boyunca yaya trafiği %20 azalacak." });
    } else if (b.id === "dalga") {
      s.aktifEtkiler.push({ id: "talep", bitisAy: ay + 2, carpan: 1.18 });
      olaylar.push({ id: "dalga", baslik: "Talep patlaması", tur: "iyi", metin: "Mahalleye yeni bir ofis binası taşındı. Üç ay boyunca kafe talebi yüksek olacak." });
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
      olaylar.push({ id: "uyari-rakip", baslik: "Karşı dükkâna tadilat başladı", tur: "uyari", metin: "Karşıdaki boş dükkâna kafe ekipmanı taşınıyor. Önümüzdeki ay bir rakip açılabilir." });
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

// ---------- Ay sonu işlemi ----------

export function ayiKapat(onceki: OyunDurumu, kararlar: Kararlar): OyunDurumu {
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

  olaylariIsle(s, ay, olaylar);
  const fs = s.fiyatSeviyesi; // bu ayın fiyat seviyesi; enflasyon ay sonunda işler

  // --- Tek seferlik kararlar ---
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
    const r = D.faiz.krediAylik, n = 12, P = kararlar.krediCek;
    const taksit = (P * r) / (1 - (1 + r) ** -n);
    s.krediler.push({ anapara: P, kalanAnapara: P, taksit, kalanTaksit: n });
    s.nakit += P;
    olaylar.push({ id: "kredi", baslik: "Kredi kullandın", tur: "bilgi", metin: `${fmt(P)} kredi, 12 ay vadeli, aylık taksit ${fmt(taksit)} (aylık faiz %${(r * 100).toFixed(1)}).` });
  }
  if (kararlar.tadilatYenile) {
    const tutar = KAFE.paketler[s.paket].maliyet * KAFE.yenilemeOrani * fs;
    gider("tadilat", "Tadilat yenileme", tutar, "Dekor eski haline döndü. Gider 5 yılda amortismanla vergiden düşülür.");
    indirilecekKdv += tutar - tutar / (1 + K.kdv.genel);
    s.setupAmortisman += tutar / (1 + K.kdv.genel) / (K.amortismanYili * 12);
    s.dekor = s.dekorTaban;
  }
  if (kararlar.ekipmanAl && !s.ekipman) {
    const tutar = KAFE.ekipman.maliyet * fs;
    gider("ekipman", KAFE.ekipman.ad, tutar, "Kaliteyi kalıcı olarak artırır. 5 yılda amortismanla vergiden düşülür.");
    indirilecekKdv += tutar - tutar / (1 + K.kdv.genel);
    s.setupAmortisman += tutar / (1 + K.kdv.genel) / (K.amortismanYili * 12);
    s.ekipman = true;
  }

  // --- Talep ---
  const acikSaat = clamp(kararlar.acikSaat, 8, 16);
  const fe = urunFiyatEndeksleri(kararlar.fiyatlar, fs);
  const q = kalite(s);
  const kap = kapasiteHesapla(s, acikSaat);
  const t = D.talep;
  const c = t.katsayi;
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
  const rakipU = s.rakipler.map((r) => (r.acik ? fayda(r.kalite, r.bilinirlik, r.memnuniyet, r.konum, r.fiyatEndeksi, 12) : -Infinity));
  const payda = Math.exp(t.disariSecenekFaydasi) + Math.exp(oyuncuU) + rakipU.reduce((a, u) => a + Math.exp(u), 0);
  const pay = Math.exp(oyuncuU) / payda;
  const stok = D.stok[kararlar.stok];
  const talepEden = potansiyel * pay * ilkAy;
  const stokKaybi = talepEden * stok.kayipTalep;
  const kapasite = kap.kapasite * ilkAy;
  const musteri = Math.min(talepEden - stokKaybi, kapasite);
  const kapasiteKaybi = Math.max(0, talepEden - stokKaybi - kapasite);

  // Rakiplerin payı: çok düşük kalan rakip zamanla kapanır
  s.rakipler.forEach((r, i) => {
    if (!r.acik) return;
    const rp = Math.exp(rakipU[i]) / payda;
    r.dusukPayAy = rp < 0.06 ? r.dusukPayAy + 1 : 0;
    if (r.dusukPayAy >= 6) {
      r.acik = false;
      olaylar.push({ id: "rakip-kapandi", baslik: `${r.ad} kapandı`, tur: "iyi", metin: "Mahalledeki bir rakip müşteri bulamayınca kepenk indirdi." });
    }
  });

  // --- Gelir ---
  let ciroKdvDahil = 0;
  let malMaliyetiNet = 0;
  for (const u of KAFE.urunler) {
    const adet = musteri * u.pay * t.kisiBasiUrun * fe.urun[u.id] ** -u.esneklik;
    ciroKdvDahil += adet * (kararlar.fiyatlar[u.id] ?? u.refFiyat);
    malMaliyetiNet += adet * u.maliyet * fs * s.toptanCarpani * (1 + stok.fire);
  }
  const ciroNet = ciroKdvDahil / (1 + K.kdv.yiyecekIcecekSatis);
  const hesaplananKdv = ciroKdvDahil - ciroNet;

  // --- Giderler ---
  const malOdeme = malMaliyetiNet * (1 + K.kdv.gidaAlis);
  indirilecekKdv += malOdeme - malMaliyetiNet;
  matrahGider += malMaliyetiNet;
  gider("mal", "Mal alışı (toptancı)", malOdeme, `Kahve, süt, şeker, tatlı. Fire payı %${Math.round(stok.fire * 100)} dahil, %${Math.round(K.kdv.gidaAlis * 100)} KDV dahil.`);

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

  const faturaNet = (D.giderler.faturaSabit + D.giderler.faturaSaatBasi * acikSaat * D.kapasite.acikGun + D.giderler.faturaMusteriBasi * musteri) * fs;
  gider("fatura", "Elektrik, su, doğalgaz, internet", faturaNet * (1 + K.kdv.genel), "Açık saatlere ve müşteri sayısına göre değişir.");
  indirilecekKdv += faturaNet * K.kdv.genel;
  matrahGider += faturaNet;

  const sarfNet = D.giderler.sarfMusteriBasi * musteri * fs;
  gider("sarf", "Sarf malzeme ve temizlik", sarfNet * (1 + K.kdv.genel), "Karton bardak, peçete, paket, temizlik malzemesi.");
  indirilecekKdv += sarfNet * K.kdv.genel;
  matrahGider += sarfNet;

  const muhasebeNet = D.giderler.muhasebe * fs;
  gider("muhasebe", "Mali müşavir", muhasebeNet * (1 + K.kdv.genel), "Defter, beyanname ve bordro hizmeti.");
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
    const f = kr.kalanAnapara * D.faiz.krediAylik;
    faiz += f; anaparaOdeme += kr.taksit - f;
    kr.kalanAnapara -= kr.taksit - f; kr.kalanTaksit--;
  }
  s.krediler = s.krediler.filter((k) => k.kalanTaksit > 0);
  if (faiz + anaparaOdeme > 0) gider("kredi", "Kredi taksiti", faiz + anaparaOdeme, `Faiz ${fmt(faiz)}, anapara ${fmt(anaparaOdeme)}. Yalnızca faiz gider yazılır.`);
  const kmhFaiz = s.kmh * D.faiz.kmhAylik;
  if (kmhFaiz > 0) gider("kmh", "Ek hesap (KMH) faizi", kmhFaiz, `Eksi bakiye için banka aylık %${(D.faiz.kmhAylik * 100).toFixed(1)} faiz işletir.`);
  matrahGider += faiz + kmhFaiz;

  // KDV beyanı (basitleştirme: ay sonunda ödenir)
  const kdvFark = hesaplananKdv - indirilecekKdv - s.devredenKdv;
  const odenecekKdv = Math.max(0, kdvFark);
  s.devredenKdv = Math.max(0, -kdvFark);
  gider("kdv", "KDV ödemesi", odenecekKdv, odenecekKdv > 0
    ? `Müşteriden tahsil ettiğin KDV (${fmt(hesaplananKdv)}) eksi alışlarda ödediğin KDV. Senin paran değil, devletin emanetiydi.`
    : `Bu ay ödenecek KDV yok. ${fmt(s.devredenKdv)} sonraki aya devrediyor.`);

  // Gelir vergisi taksiti
  const taksit = s.vergiTaksitleri.filter((v) => v.ay === ay).reduce((a, v) => a + v.tutar, 0);
  s.vergiTaksitleri = s.vergiTaksitleri.filter((v) => v.ay !== ay);
  if (taksit > 0) {
    gider("gelirvergisi", "Gelir vergisi taksiti", taksit, "Geçen yılın kazancı üzerinden yıllık beyanname, Mart ve Temmuz'da iki taksit.");
    s.odenenGelirVergisi += taksit;
  }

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
    const vergi = gelirVergisi(matrah, K);
    if (vergi > 0) {
      const [a1, a2] = K.gelirVergisiOdemeAylari;
      s.vergiTaksitleri.push({ ay: ay + a1, tutar: vergi / 2, yil }, { ay: ay + a2, tutar: vergi / 2, yil });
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
  s.dekor = Math.max(0.2, s.dekor - KAFE.dekorAsinma);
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
      olaylar.push({ id: "istifa", baslik: `${p.ad} istifa etti`, tur: "kotu", metin: eksik > 0.02 ? "Maaşını piyasanın altında buldu ve başka bir kafeye geçti." : yuk > 0.95 ? "İş yükünden yoruldu ve ayrıldı." : "Kişisel nedenlerle ayrıldı." });
    } else kalanPersonel.push(p);
  }
  s.personel = kalanPersonel;

  s.aktifEtkiler = s.aktifEtkiler.filter((e) => e.bitisAy > ay);
  // Enflasyon: gelecek ayın fiyat seviyesi
  const ekEnf = s.aktifEtkiler.filter((e) => e.id === "enflasyon").reduce((a, e) => a + e.carpan, 0);
  s.aylikEnflasyon = D.enflasyon.aylikBaz + ekEnf;
  s.fiyatSeviyesi *= 1 + s.aylikEnflasyon;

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
    kalite: q, memnuniyet: s.memnuniyet, bilinirlik: s.bilinirlik, fiyatEndeksi: fe.ortalama,
    kapasite: Math.round(kapasite), olaylar,
    ozet: "", ipucu: "",
    fiyatSeviyesi: fs,
  };
  rapor.ozet = (nakitAkisi >= 0 ? `Bu ay kasaya ${fmt(nakitAkisi)} girdi` : `Bu ay kasadan ${fmt(-nakitAkisi)} eksildi`)
    + (s.iflas ? "." : s.kmh > 0 ? `, ek hesabın ${fmt(s.kmh)} eksiye düştü.` : `, nakitin yaklaşık ${ayYeter >= 24 ? "2 yılı aşkın" : Math.max(0, Math.floor(ayYeter)) + " aylık"} sabit gidere yeter.`);
  rapor.ipucu = ipucuBul(s, rapor, kap.karsilama, kararlar);

  s.ay = ay;
  s.kararlar = { ...kararlar, isAl: [], isCikar: [], maasDegistir: {}, krediCek: 0, tadilatYenile: false, ekipmanAl: false };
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
  const odenecekVergi = s.vergiTaksitleri.reduce((a, v) => a + v.tutar, 0) + Math.max(0, gelirVergisi(s.yilKari, K));
  const depozito = MAHALLE.dukkanlar.find((d) => d.id === s.dukkanId)!.netKira * D.giderler.depozitoKira;
  const netVarlik = s.nakit - s.kmh - borc - odenecekVergi + depozito;
  const kazanc = netVarlik - s.baslangicSermaye;
  const aylikKazanc = kazanc / Math.max(1, rs.length);
  // Sahip maaş çekmedi; aylık kazancı aynı dönemin ortalama net asgari ücretiyle kıyasla
  const ortAsgari = (K.asgariUcret.net + s.asgariNet) / 2;
  let gerceklik: string;
  if (s.iflas) gerceklik = `Bu kararlarla gerçek hayatta ${rs.length}. ayda kepenk kapatırdın.`;
  else if (aylikKazanc < 0) gerceklik = "Bu kararlarla 3 yıl ayakta kaldın ama birikimini eriterek. Gerçek hayatta bu, cebinden para koyarak çalışmak demek.";
  else if (aylikKazanc < ortAsgari) gerceklik = `Bu kararlarla 3 yıl ayakta kalırdın, ama ayda ortalama ${fmt(aylikKazanc)} kazanırdın: asgari ücretin altında.`;
  else if (aylikKazanc < ortAsgari * 3) gerceklik = `Bu kararlarla 3 yıl ayakta kalırdın ve ayda ortalama ${fmt(aylikKazanc)} kazanırdın: asgari ücretin ${(aylikKazanc / ortAsgari).toFixed(1)} katı.`;
  else gerceklik = `Bu kararlarla ayda ortalama ${fmt(aylikKazanc)} kazanırdın. İkinci şubeyi açabilirdin.`;
  return { ay: rs.length, iflas: s.iflas, toplamNakitAkisi, enDusukNakit, netVarlik, kazanc, aylikKazanc, odenenGelirVergisi: s.odenenGelirVergisi, odenecekVergi, gerceklik };
}
