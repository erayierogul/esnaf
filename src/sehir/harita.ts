/**
 * Şehrin haritası: ilçeler, caddeler, bloklar, binalar ve dükkân yerleri.
 * Saf ve deterministik: aynı tohumla her istemcide ve sunucuda aynı şehir çıkar.
 * Binaların kendisi veri değil, tohumdan üretilir; sunucu yalnızca dükkân yerlerinin sahiplerini tutar.
 */
import { rngFrom } from "../engine/rng";

export type BinaTuru = "kucuk" | "buyuk" | "apartman" | "gokdelen" | "avm";
export type YerDurumu = "kiralik" | "benim" | "oyuncu" | "esnaf";

export interface Bina {
  id: number;
  tur: BinaTuru;
  x: number; z: number; // merkez
  en: number; boy: number; // x ve z boyu
  kat: number;
  renk: string;
  /** Zemin katında dükkân varsa onun kimliği */
  dukkanId?: string;
  /** Dükkânın vitrininin baktığı yön */
  on?: Yon;
}

export type Yon = "kuzey" | "guney" | "bati" | "dogu";

export interface DukkanYeri {
  id: string; // ör. "bahcelievler-3-12"
  binaId: number;
  ilce: string;
  cadde: string;
  no: number;
  boyut: "kucuk" | "buyuk";
  x: number; z: number; y: number; // simgenin yeri
  /** 0..1, yaya trafiği: cadde üstü yüksek, ara sokak düşük */
  konum: number;
  netKira: number;
  /** Bu yerde şimdilik bilgisayarın yönettiği bir esnaf mı var (iş türüyle) */
  esnaf?: { ad: string; is: string };
}

export interface Ilce {
  id: string; ad: string;
  x0: number; z0: number; x1: number; z1: number; // sınırlar
  karakter: "merkez" | "is" | "konut" | "carsi";
  kiraCarpani: number;
}

export interface Yol { x0: number; z0: number; x1: number; z1: number; genislik: number; ad: string; ana: boolean }

export interface Harita {
  boyut: { en: number; boy: number };
  ilceler: Ilce[];
  yollar: Yol[];
  binalar: Bina[];
  dukkanlar: DukkanYeri[];
  parklar: { x: number; z: number; en: number; boy: number }[];
  bloklar: { x0: number; z0: number }[];
}

export const BLOK = 46; // bir sokak bloğunun boyu
export const YOL = 8; // ara sokak genişliği
export const ANA_YOL = 14; // bulvar genişliği

/** İlçeler 4x3 ızgara: her biri 4x4 blok. Adlar Ankara'dan, yerleşim temsili. */
const ILCE_PLANI: { ad: string; karakter: Ilce["karakter"]; kira: number }[][] = [
  [{ ad: "Emek", karakter: "konut", kira: 0.8 }, { ad: "Bahçelievler", karakter: "carsi", kira: 1 }, { ad: "Kızılay", karakter: "merkez", kira: 1.4 }, { ad: "Kavaklıdere", karakter: "carsi", kira: 1.25 }],
  [{ ad: "Beşevler", karakter: "konut", kira: 0.75 }, { ad: "Balgat", karakter: "carsi", kira: 0.95 }, { ad: "Çukurambar", karakter: "is", kira: 1.35 }, { ad: "Ayrancı", karakter: "konut", kira: 1.05 }],
  [{ ad: "Yenimahalle", karakter: "konut", kira: 0.7 }, { ad: "Söğütözü", karakter: "is", kira: 1.45 }, { ad: "Çayyolu", karakter: "carsi", kira: 1.1 }, { ad: "Dikmen", karakter: "konut", kira: 0.8 }],
];
const ILCE_BLOK = 4;

const CEPHE = ["#f1e2c6", "#e8c9a8", "#d9a98a", "#f3ede2", "#c9d6c3", "#e6b9a6", "#cfdbe3", "#f0d79e", "#d8c3d6", "#bfcfb5", "#e9d1b5", "#c2d3dc"];
const CAM = ["#4f8fb8", "#3f7fa6", "#5aa3b5", "#35688f", "#6a9cc4", "#3d8c8c"];
const ESNAF = [
  { ad: "Bakkal", is: "bakkal" }, { ad: "Fırın", is: "firin" }, { ad: "Berber", is: "berber" }, { ad: "Kafe", is: "kafe" },
  { ad: "Büfe", is: "bufe" }, { ad: "Eczane", is: "diger" }, { ad: "Kırtasiye", is: "diger" }, { ad: "Manav", is: "diger" },
  { ad: "Kasap", is: "diger" }, { ad: "Lokanta", is: "diger" }, { ad: "Terzi", is: "diger" }, { ad: "Çiçekçi", is: "diger" },
];

export function haritaUret(tohum = 2026): Harita {
  const r = rngFrom(tohum);
  const satir = ILCE_PLANI.length, sutun = ILCE_PLANI[0].length;
  const bx = sutun * ILCE_BLOK, bz = satir * ILCE_BLOK; // toplam blok
  // Blok sınırları: her ilçe arasına bulvar, blok aralarına sokak
  const xKenar: number[] = [0], zKenar: number[] = [0];
  const xAna: boolean[] = [true], zAna: boolean[] = [true];
  for (let i = 1; i <= bx; i++) { const ana = i % ILCE_BLOK === 0; xKenar.push(xKenar[i - 1] + BLOK + (ana ? ANA_YOL : YOL)); xAna.push(ana); }
  for (let i = 1; i <= bz; i++) { const ana = i % ILCE_BLOK === 0; zKenar.push(zKenar[i - 1] + BLOK + (ana ? ANA_YOL : YOL)); zAna.push(ana); }
  const en = xKenar[bx], boy = zKenar[bz];
  const ox = -en / 2, oz = -boy / 2;

  const ilceler: Ilce[] = [];
  for (let s = 0; s < satir; s++) for (let c = 0; c < sutun; c++) {
    const p = ILCE_PLANI[s][c];
    ilceler.push({
      id: p.ad.toLocaleLowerCase("tr-TR").replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c"),
      ad: p.ad, karakter: p.karakter, kiraCarpani: p.kira,
      x0: ox + xKenar[c * ILCE_BLOK], x1: ox + xKenar[(c + 1) * ILCE_BLOK], z0: oz + zKenar[s * ILCE_BLOK], z1: oz + zKenar[(s + 1) * ILCE_BLOK],
    });
  }

  const yollar: Yol[] = [];
  let caddeNo = 1;
  for (let i = 0; i <= bx; i++) {
    const g = xAna[i] ? ANA_YOL : YOL;
    const x = ox + xKenar[i] - g / 2;
    yollar.push({ x0: x, x1: x, z0: oz - g, z1: oz + boy, genislik: g, ad: xAna[i] ? `${i / ILCE_BLOK + 1}. Bulvar` : `${caddeNo++}. Cadde`, ana: xAna[i] });
  }
  let sokakNo = 1;
  for (let i = 0; i <= bz; i++) {
    const g = zAna[i] ? ANA_YOL : YOL;
    const z = oz + zKenar[i] - g / 2;
    yollar.push({ x0: ox - g, x1: ox + en, z0: z, z1: z, genislik: g, ad: zAna[i] ? `${["Atatürk", "İnönü", "Mevlana", "Eskişehir"][i / ILCE_BLOK] ?? "Ankara"} Bulvarı` : `${sokakNo++}. Sokak`, ana: zAna[i] });
  }

  const binalar: Bina[] = [];
  const dukkanlar: DukkanYeri[] = [];
  const parklar: Harita["parklar"] = [];
  const bloklar: Harita["bloklar"] = [];
  const ilceNo = new Map<string, number>();

  for (let i = 0; i < bx; i++) for (let j = 0; j < bz; j++) {
    const x0 = ox + xKenar[i], z0 = oz + zKenar[j];
    bloklar.push({ x0, z0 });
    const ilce = ilceler.find((d) => x0 >= d.x0 - 1 && x0 < d.x1 - 1 && z0 >= d.z0 - 1 && z0 < d.z1 - 1)!;
    // Bloğun bulvara bakıp bakmadığı: dükkânlar orada daha değerli
    const anaKenar = { bati: xAna[i], dogu: xAna[i + 1], kuzey: zAna[j], guney: zAna[j + 1] };
    const merkezeYakin = Math.hypot(x0 + BLOK / 2 - (ilce.x0 + ilce.x1) / 2, z0 + BLOK / 2 - (ilce.z0 + ilce.z1) / 2) < BLOK * 1.1;

    if (r() < (ilce.karakter === "konut" ? 0.1 : 0.06) && !merkezeYakin) { parklar.push({ x: x0 + BLOK / 2, z: z0 + BLOK / 2, en: BLOK, boy: BLOK }); continue; }

    if ((ilce.karakter === "is" || ilce.karakter === "merkez") && merkezeYakin) {
      // Gökdelen bloğu: ortada 1-2 kule, önünde büyük dükkânlar
      const kuleSay = ilce.karakter === "is" ? 2 : 1;
      for (let k = 0; k < kuleSay; k++) {
        const kx = x0 + (kuleSay === 1 ? BLOK / 2 : BLOK * (0.3 + 0.4 * k)), kz = z0 + BLOK * 0.55;
        const kat = ilce.karakter === "is" ? 22 + Math.floor(r() * 26) : 14 + Math.floor(r() * 12);
        binalar.push({ id: binalar.length, tur: "gokdelen", x: kx, z: kz, en: kuleSay === 1 ? 22 : 15, boy: kuleSay === 1 ? 22 : 15, kat, renk: CAM[Math.floor(r() * CAM.length)] });
      }
      // Kulenin önünde, bulvar tarafında büyük dükkân sırası
      for (let k = 0; k < 2; k++) {
        const b: Bina = { id: binalar.length, tur: "buyuk", x: x0 + BLOK * (0.27 + 0.46 * k), z: z0 + 6, en: 19, boy: 10, kat: 2, renk: CEPHE[Math.floor(r() * CEPHE.length)] };
        binalar.push(b);
        dukkanEkle(b, ilce, anaKenar.kuzey ? 1 : 0.75, "kuzey");
      }
      continue;
    }

    if (ilce.karakter === "carsi" && r() < 0.12) {
      binalar.push({ id: binalar.length, tur: "avm", x: x0 + BLOK / 2, z: z0 + BLOK / 2, en: BLOK - 6, boy: BLOK - 10, kat: 4, renk: "#d9dde3" });
      const b = binalar[binalar.length - 1];
      dukkanEkle(b, ilce, 1, "kuzey", "buyuk");
      continue;
    }

    // Olağan blok: dört kenar boyunca apartmanlar, zemin katlarda dükkânlar
    const kenarlar: ["kuzey" | "guney" | "bati" | "dogu", boolean][] = [["kuzey", anaKenar.kuzey], ["guney", anaKenar.guney], ["bati", anaKenar.bati], ["dogu", anaKenar.dogu]];
    for (const [yon, ana] of kenarlar) {
      const yatay = yon === "kuzey" || yon === "guney";
      const adet = 3 + (r() < 0.5 ? 1 : 0);
      const dilim = (BLOK - 14) / adet;
      for (let k = 0; k < adet; k++) {
        const t = 7 + dilim * (k + 0.5);
        const derin = 11;
        const cx = yatay ? x0 + t : yon === "bati" ? x0 + derin / 2 + 0.5 : x0 + BLOK - derin / 2 - 0.5;
        const cz = !yatay ? z0 + t : yon === "kuzey" ? z0 + derin / 2 + 0.5 : z0 + BLOK - derin / 2 - 0.5;
        const dukkanli = ana ? r() < 0.9 : ilce.karakter === "konut" ? r() < 0.35 : r() < 0.6;
        const kucukMu = !ana || r() < 0.6;
        const katTaban = ilce.karakter === "merkez" ? 6 : ilce.karakter === "konut" ? 4 : 5;
        const tur: BinaTuru = !dukkanli ? "apartman" : kucukMu && r() < 0.35 ? "kucuk" : "apartman";
        const kat = tur === "kucuk" ? 1 + Math.floor(r() * 2) : katTaban + Math.floor(r() * 4);
        const b: Bina = { id: binalar.length, tur, x: cx, z: cz, en: yatay ? dilim - 1.5 : derin, boy: yatay ? derin : dilim - 1.5, kat, renk: CEPHE[Math.floor(r() * CEPHE.length)] };
        binalar.push(b);
        if (dukkanli) dukkanEkle(b, ilce, ana ? 0.85 + r() * 0.15 : 0.25 + r() * 0.35, yon, kucukMu ? "kucuk" : "buyuk");
      }
    }
    // Köşelerde tek katlı köşe dükkânları
    for (const [kx, kz] of [[x0 + 4, z0 + 4], [x0 + BLOK - 4, z0 + BLOK - 4]]) {
      if (r() < 0.5) continue;
      const b: Bina = { id: binalar.length, tur: "kucuk", x: kx, z: kz, en: 6.5, boy: 6.5, kat: 1, renk: CEPHE[Math.floor(r() * CEPHE.length)] };
      binalar.push(b);
      dukkanEkle(b, ilce, 0.6, kz < z0 + BLOK / 2 ? "kuzey" : "guney", "kucuk");
    }
  }

  function dukkanEkle(b: Bina, ilce: Ilce, konum: number, yon: Yon, boyut: "kucuk" | "buyuk" = b.tur === "buyuk" ? "buyuk" : "kucuk") {
    const no = (ilceNo.get(ilce.id) ?? 0) + 1;
    ilceNo.set(ilce.id, no);
    const id = `${ilce.id}-${no}`;
    b.dukkanId = id;
    // Dükkânın baktığı yol
    const yakin = yollar
      .map((y) => ({ y, d: y.x0 === y.x1 ? Math.abs(b.x - y.x0) : Math.abs(b.z - y.z0) }))
      .sort((a, c) => a.d - c.d)[0].y;
    b.on = yon;
    const taban = boyut === "buyuk" ? 48000 : 26000;
    const esnafVar = r() < 0.55;
    dukkanlar.push({
      id, binaId: b.id, ilce: ilce.ad, cadde: yakin.ad, no: 1 + Math.floor(r() * 120), boyut,
      x: b.x, z: b.z, y: b.kat * 3.1 + 2.2,
      konum: Math.min(1, konum), netKira: Math.round((taban * ilce.kiraCarpani * (0.7 + konum * 0.6)) / 500) * 500,
      esnaf: esnafVar ? ESNAF[Math.floor(r() * ESNAF.length)] : undefined,
    });
  }

  return { boyut: { en, boy }, ilceler, yollar, binalar, dukkanlar, parklar, bloklar };
}
