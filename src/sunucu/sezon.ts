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
    const temiz: Kararlar = k ? { ...c.durum.kararlar, ...k } : c.durum.kararlar;
    const durum = ayiKapat(c.durum, temiz, { oyuncuRakipler: rakipler, npcSiniri });
    sonuc.push({ id: c.id, durum, kararVerdi: !!k });
  }
  return { sonuc, sezonBitti: ay >= SEZON_AY };
}
