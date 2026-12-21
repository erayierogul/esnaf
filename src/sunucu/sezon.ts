/**
 * Online sezonun saf (veritabanından bağımsız) mantığı. Hem Supabase Edge Function'da hem testlerde aynı kod çalışır.
 * Sunucu otoritesi: oyuncu yalnızca karar gönderir, bütün hesap burada yapılır.
 */
import { ayiKapat, D, ISLER, rakipOzeti, SEZON_AY, takvim, yeniOyun, type KurulumSecimi } from "../engine/oyun";
import type { IsTuruId, Kararlar, OyunDurumu } from "../engine/types";

export interface SirketSatiri {
  id: string;
  street_id: string;
  ad: string;
  is_turu: IsTuruId;
  durum: OyunDurumu;
}

export interface KararSatiri { company_id: string; ay: number; kararlar: Kararlar }

/** Sokaktaki kiralanabilir yerler ve kira şablonu (mahalle.json'daki dükkân tipine bağlanır). */
export const SOKAK_YERLERI: { yerId: string; dukkanId: "ana" | "kose" | "ara" }[] = [
  { yerId: "r-kose", dukkanId: "kose" }, { yerId: "firin", dukkanId: "ana" }, { yerId: "r-lale", dukkanId: "ana" },
  { yerId: "berber", dukkanId: "ana" }, { yerId: "ana", dukkanId: "ana" }, { yerId: "eczane", dukkanId: "ana" },
  { yerId: "kose", dukkanId: "kose" }, { yerId: "r-ogrenci", dukkanId: "ara" }, { yerId: "ara", dukkanId: "ara" },
  { yerId: "bakkal", dukkanId: "ara" }, { yerId: "r-zincir", dukkanId: "ara" }, { yerId: "r-yeni", dukkanId: "ara" },
  { yerId: "buufe", dukkanId: "ara" },
];

/** Sezonun ortasında katılan oyuncu, sezonun o anki ekonomisiyle (enflasyon, asgari ücret) başlar. */
export function sezonaKatil(secim: KurulumSecimi, sezonAyi: number): OyunDurumu {
  const s = yeniOyun(secim);
  for (let ay = 1; ay <= sezonAyi; ay++) {
    if (takvim(ay).takvimAyi === 1 && ay > 1) {
      s.asgariBrut *= 1 + D.enflasyon.yeniYilAsgariUcretZammi;
      s.asgariNet *= 1 + D.enflasyon.yeniYilAsgariUcretZammi;
    }
    s.fiyatSeviyesi *= 1 + D.enflasyon.aylikBaz;
  }
  for (const p of s.personel) { p.brutMaas = Math.max(p.brutMaas, Math.round(s.asgariBrut)); p.baslangicAyi = sezonAyi + 1; }
  s.ay = sezonAyi;
  s.netKira *= s.fiyatSeviyesi;
  for (const k in s.kararlar.fiyatlar) s.kararlar.fiyatlar[k] = Math.round(s.kararlar.fiyatlar[k] * s.fiyatSeviyesi);
  return s;
}

/**
 * Sezonun bir ayını herkes için kapatır. Kararını göndermeyen oyuncunun dükkânı son kararlarla çalışır (otomatik pilot).
 * Aynı sokakta aynı işi yapan oyuncular birbirinin rakibidir; oyuncu sayısı arttıkça yapay rakip azalır.
 */
export function sezonAyiniKapat(sirketler: SirketSatiri[], kararlar: KararSatiri[], ay: number) {
  const kararMap = new Map(kararlar.filter((k) => k.ay === ay).map((k) => [k.company_id, k.kararlar]));
  const aktif = sirketler.filter((c) => !c.durum.bitti && c.durum.ay === ay - 1);
  const sonuc: { id: string; durum: OyunDurumu; kararVerdi: boolean }[] = [];
  for (const c of aktif) {
    const rakipler = aktif
      .filter((o) => o.id !== c.id && o.street_id === c.street_id && o.is_turu === c.is_turu)
      .map((o) => rakipOzeti(o.durum, o.ad));
    const npcSiniri = Math.max(0, ISLER[c.is_turu].rakipler.length - rakipler.length);
    const k = kararMap.get(c.id);
    const temiz: Kararlar = k ? kararTemizle(k, c.durum) : c.durum.kararlar;
    const durum = ayiKapat(c.durum, temiz, { oyuncuRakipler: rakipler, npcSiniri });
    sonuc.push({ id: c.id, durum, kararVerdi: !!k });
  }
  return { sonuc, sezonBitti: ay >= SEZON_AY };
}

const sayi = (x: unknown, min: number, max: number, vars = 0) => {
  const n = typeof x === "number" && Number.isFinite(x) ? x : vars;
  return Math.min(max, Math.max(min, n));
};

/** İstemciden gelen kararı güvenli hale getirir: bilinmeyen alanları atar, sayıları makul sınırlara çeker. */
export function kararTemizle(ham: unknown, s: OyunDurumu): Kararlar {
  const k = (ham && typeof ham === "object" ? ham : {}) as Record<string, any>;
  const T = ISLER[s.isTuru ?? "kafe"];
  const fiyatlar: Record<string, number> = {};
  for (const u of T.urunler) {
    const tavan = u.refFiyat * s.fiyatSeviyesi * 10;
    fiyatlar[u.id] = Math.round(sayi(k.fiyatlar?.[u.id], 1, tavan, s.kararlar.fiyatlar[u.id]));
  }
  const personelIdleri = new Set(s.personel.map((p) => p.id));
  const maasDegistir: Record<number, number> = {};
  for (const [id, m] of Object.entries(k.maasDegistir ?? {})) {
    if (personelIdleri.has(Number(id))) maasDegistir[Number(id)] = sayi(m, s.asgariBrut, s.asgariBrut * 5, s.asgariBrut);
  }
  return {
    fiyatlar,
    stok: ["az", "normal", "bol"].includes(k.stok) ? k.stok : s.kararlar.stok,
    acikSaat: Math.round(sayi(k.acikSaat, 8, 16, s.kararlar.acikSaat)),
    pazarlama: Math.round(sayi(k.pazarlama, 0, 500_000 * s.fiyatSeviyesi, s.kararlar.pazarlama)),
    isAl: Array.isArray(k.isAl) ? k.isAl.filter((t: unknown) => t === "cirak" || t === "deneyimli").slice(0, 3) : [],
    isCikar: Array.isArray(k.isCikar) ? k.isCikar.filter((id: unknown) => personelIdleri.has(id as number)) : [],
    maasDegistir,
    krediCek: Math.round(sayi(k.krediCek, 0, 1_000_000 * s.fiyatSeviyesi)),
    limitedeGec: k.limitedeGec === true,
    sahibeCek: Math.round(sayi(k.sahibeCek, 0, 1e9)),
    loncayaKatil: k.loncayaKatil === true,
    loncadanAyril: k.loncadanAyril === true,
    loncaBorcAl: Math.round(sayi(k.loncaBorcAl, 0, 1e9)),
    tadilatYenile: k.tadilatYenile === true,
    ekipmanAl: k.ekipmanAl === true,
  };
}

/** Herkese açık özet: diğer oyuncular bunu görür, kasa ve borç görünmez. */
export function herkeseAcikOzet(s: OyunDurumu) {
  const r = s.raporlar.at(-1);
  return { ay: s.ay, itibar: Math.round(s.itibar ?? 50), musteri: r?.musteri ?? 0, memnuniyet: Math.round(s.memnuniyet * 100), bitti: s.bitti, iflas: s.iflas, rozet: s.lonca?.rozet ?? 0 };
}
