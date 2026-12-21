/**
 * Online katman: Supabase ile konuşan her şey burada. Oyunun hesabı sunucuda yapılır;
 * istemci yalnızca karar gönderir, kendi durumunu ve sokaktaki diğer dükkânları okur.
 */
import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import type { IsTuruId, Kararlar, OyunDurumu, PaketId, PersonelTipi, SirketTuru } from "../engine/types";
import type { Gorunum } from "../dunya/karakter";
import type { DukkanGorunum, UzakOyuncu } from "../dunya/dunya";

const URL = import.meta.env.VITE_SUPABASE_URL ?? "https://nlasomeygxxyblckjznm.supabase.co";
const ANAHTAR = import.meta.env.VITE_SUPABASE_ANON_KEY ?? "sb_publishable_sCKNc2FrqX5Jm4EeYZcMPw_0QQRut3k";
/** Artifact sayfası dış sunucuya bağlanamaz; orada tek kişilik mod çalışır. */
export const ONLINE = import.meta.env.VITE_ONLINE !== "0";

export const sb = createClient(URL, ANAHTAR, { auth: { persistSession: true, autoRefreshToken: true } });

export interface Sezon { id: number; ad: string; ay: number; aktif: boolean; kapaniyor: boolean; son_kapanis: string | null }
export interface Sokak { id: string; ad: string; mahalle: string; sira: number }
export interface SokakSirketi { id: string; owner: string; street_id: string; yer_id: string; ad: string; is_turu: IsTuruId; gorunum: DukkanGorunum | Record<string, never>; ozet: { ay?: number; itibar?: number; musteri?: number; memnuniyet?: number; bitti?: boolean; iflas?: boolean; rozet?: number } }
export interface BenimSirketim { id: string; street_id: string; yer_id: string; ad: string; is_turu: IsTuruId; gorunum: DukkanGorunum | Record<string, never>; durum: OyunDurumu; sezon_ay: number }

export async function girisYap(): Promise<string> {
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: d, error } = await sb.auth.signInAnonymously();
  if (error || !d.user) throw new Error(error?.message.includes("disabled") || error?.message.includes("Anonymous")
    ? "Misafir girişi henüz açık değil. Biraz sonra tekrar dene."
    : "Sunucuya bağlanılamadı: " + (error?.message ?? "bilinmeyen hata"));
  return d.user.id;
}

export async function sezonGetir(): Promise<Sezon | null> {
  const { data } = await sb.from("seasons").select("*").eq("aktif", true).maybeSingle();
  return data as Sezon | null;
}

export async function sokaklar(): Promise<Sokak[]> {
  const { data } = await sb.from("streets").select("*").order("sira");
  return (data ?? []) as Sokak[];
}

export async function sokakSirketleri(sezonId: number, sokakId?: string): Promise<SokakSirketi[]> {
  let q = sb.from("companies").select("id, owner, street_id, yer_id, ad, is_turu, gorunum, ozet").eq("season_id", sezonId);
  if (sokakId) q = q.eq("street_id", sokakId);
  const { data } = await q;
  return (data ?? []) as SokakSirketi[];
}

export async function benimSirketim(): Promise<BenimSirketim | null> {
  const { data } = await sb.rpc("benim_sirketim");
  return ((data as BenimSirketim[] | null) ?? [])[0] ?? null;
}

export async function profilKaydet(id: string, ad: string, gorunum: Gorunum) {
  await sb.from("profiles").upsert({ id, ad: ad.slice(0, 24).padEnd(2, "."), gorunum });
}

export async function sirketKur(b: { street_id: string; yer_id: string; ad: string; is_turu: IsTuruId; paket: PaketId; personel: PersonelTipi[]; sirket_turu: SirketTuru; gorunum: DukkanGorunum }) {
  const { data, error } = await sb.functions.invoke("oyun/kur", { body: b });
  if (error) {
    let mesaj = error.message;
    try { mesaj = (await (error as { context?: Response }).context?.json())?.hata ?? mesaj; } catch { /* gövde yok */ }
    throw new Error(mesaj);
  }
  return data as { id: string; durum: OyunDurumu; sezon_ay: number };
}

export async function kararKaydet(companyId: string, ay: number, kararlar: Kararlar) {
  const { error } = await sb.from("decisions").upsert({ company_id: companyId, ay, kararlar, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export async function gorunumKaydet(companyId: string, gorunum: DukkanGorunum) {
  await sb.from("companies").update({ gorunum }).eq("id", companyId);
}

/** Bir sonraki ay kapanışı: her gece 03:00 (İstanbul) = 00:00 UTC. */
export function sonrakiKapanis(simdi = new Date()) {
  const k = new Date(Date.UTC(simdi.getUTCFullYear(), simdi.getUTCMonth(), simdi.getUTCDate() + 1));
  return k;
}

// ---------- Canlı sokak: diğer oyuncuların karakterleri ----------

const ODA_KAPASITE = 50;

export interface OdaOlaylari {
  guncelle: (o: UzakOyuncu) => void;
  sil: (id: string) => void;
}

/**
 * Sokak odasına katılır. Bir oda dolunca (50 kişi) aynı sokağın bir sonraki kopyasına geçer,
 * böylece binlerce oyuncu aynı sokağı kalabalıklaşmadan paylaşır.
 */
export async function sokakOdasi(sokakId: string, ben: { id: string; ad: string; gorunum: Gorunum }, konum: () => { x: number; z: number; ic: boolean }, olay: OdaOlaylari) {
  const bilinen = new Map<string, UzakOyuncu>();
  const isle = (id: string, v: Partial<UzakOyuncu>) => {
    if (id === ben.id) return;
    const o = { ...(bilinen.get(id) ?? { id, ad: "Esnaf", gorunum: ben.gorunum, x: 0, z: 3, ic: false }), ...v, id } as UzakOyuncu;
    bilinen.set(id, o);
    olay.guncelle(o);
  };
  let kanal: RealtimeChannel | null = null;
  for (let kopya = 1; kopya <= 40 && !kanal; kopya++) {
    const k = sb.channel(`sokak:${sokakId}:${kopya}`, { config: { presence: { key: ben.id }, broadcast: { self: false } } });
    let karar: ((dolu: boolean) => void) | null = null;
    let secildi = false;
    // Bütün dinleyiciler abone olmadan önce eklenmeli
    k.on("presence", { event: "sync" }, () => {
      if (!karar) return;
      const digerleri = Object.keys(k.presenceState()).filter((x) => x !== ben.id).length;
      const c = karar; karar = null; c(digerleri >= ODA_KAPASITE);
    });
    k.on("presence", { event: "join" }, ({ key, newPresences }) => {
      const p = newPresences[0] as unknown as Partial<UzakOyuncu> | undefined;
      if (secildi && p) isle(key, { ad: p.ad, gorunum: p.gorunum, x: p.x, z: p.z, ic: p.ic });
    });
    k.on("presence", { event: "leave" }, ({ key }) => {
      // Aynı oyuncu yeniden bağlandıysa eski bağlantının ayrılışı onu silmesin
      if (secildi && !k.presenceState()[key]?.length) { bilinen.delete(key); olay.sil(key); }
    });
    k.on("broadcast", { event: "hareket" }, ({ payload }) => {
      const p = payload as { id: string; x: number; z: number; ic: boolean };
      if (secildi && bilinen.has(p.id)) isle(p.id, { x: p.x, z: p.z, ic: p.ic });
    });
    const dolu = await new Promise<boolean>((coz) => {
      karar = coz;
      k.subscribe((durum) => {
        if (durum === "SUBSCRIBED") void k.track({ ad: ben.ad, gorunum: ben.gorunum, ...konum() });
        else if ((durum === "CHANNEL_ERROR" || durum === "TIMED_OUT") && karar) { karar = null; coz(false); }
      });
      setTimeout(() => { if (karar) { karar = null; coz(false); } }, 6000);
    });
    if (dolu) { await sb.removeChannel(k); continue; }
    secildi = true;
    kanal = k;
    for (const [key, liste] of Object.entries(k.presenceState())) {
      const p = (liste as unknown as Partial<UzakOyuncu>[])[0];
      if (p) isle(key, { ad: p.ad, gorunum: p.gorunum, x: p.x, z: p.z, ic: p.ic });
    }
  }
  if (!kanal) return { hareket: () => {}, benGuncelle: () => {}, ayril: async () => {} };
  const ch = kanal;
  const benim = { ad: ben.ad, gorunum: ben.gorunum };
  let son = 0, sonIz = 0;
  let izZamanlayici: ReturnType<typeof setTimeout> | undefined;
  return {
    hareket: (x: number, z: number, ic: boolean) => {
      const t = Date.now();
      if (t - son < 150) return; // saniyede en fazla ~7 mesaj
      son = t;
      void ch.send({ type: "broadcast", event: "hareket", payload: { id: ben.id, x, z, ic } });
      // Yeni gelenler doğru yerde görsün diye konum, seyrek olarak varlık bilgisine de yazılır
      clearTimeout(izZamanlayici);
      const iz = () => { sonIz = Date.now(); void ch.track({ ...benim, x, z, ic }); };
      if (t - sonIz > 5000) iz(); else izZamanlayici = setTimeout(iz, 5000);
    },
    /** Ad ya da kıyafet değişince odadan çıkmadan diğerlerine bildir. */
    benGuncelle: (ad: string, gorunum: Gorunum) => { benim.ad = ad; benim.gorunum = gorunum; void ch.track({ ...benim, ...konum() }); },
    ayril: async () => { await sb.removeChannel(ch); },
  };
}

export async function kararGetir(companyId: string, ay: number): Promise<Kararlar | null> {
  const { data } = await sb.from("decisions").select("kararlar").eq("company_id", companyId).eq("ay", ay).maybeSingle();
  return (data?.kararlar as Kararlar | undefined) ?? null;
}
