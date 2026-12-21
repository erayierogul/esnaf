// Esnaf Simülasyonu sunucusu. Tek fonksiyon, iki yol:
//   POST /oyun/kur      oyuncu sezona dükkân açar (oyuncunun oturum anahtarı gerekir)
//   POST /oyun/ay-kapat her gece 03:00'te (İstanbul) pg_cron çağırır, kasadaki sırla doğrulanır
import { createClient } from "npm:@supabase/supabase-js@2";
import { sezonaKatil, sezonAyiniKapat, herkeseAcikOzet, SOKAK_YERLERI, ISLER } from "./motor.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const yanit = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

async function kur(req: Request) {
  if (req.method !== "POST") return yanit({ hata: "POST bekleniyor" }, 405);

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u, error: ue } = await admin.auth.getUser(jwt);
  if (ue || !u.user) return yanit({ hata: "Giriş gerekli" }, 401);

  let b: any;
  try { b = await req.json(); } catch { return yanit({ hata: "Geçersiz istek" }, 400); }
  const yer = SOKAK_YERLERI.find((y: any) => y.yerId === b.yer_id);
  if (!yer) return yanit({ hata: "Böyle bir dükkân yeri yok" }, 400);
  if (!(b.is_turu in ISLER)) return yanit({ hata: "Geçersiz iş türü" }, 400);
  const T = ISLER[b.is_turu as keyof typeof ISLER];
  const paket = b.paket in T.paketler ? b.paket : "standart";
  const personel = (Array.isArray(b.personel) ? b.personel : ["cirak"]).filter((p: unknown) => p === "cirak" || p === "deneyimli").slice(0, 4);
  const sirketTuru = b.sirket_turu === "limited" ? "limited" : "sahis";
  const ad = String(b.ad ?? "").trim().slice(0, 32);
  if (ad.length < 2) return yanit({ hata: "Dükkân adı en az 2 harf olmalı" }, 400);

  const { data: sezon } = await admin.from("seasons").select("id, ay, kapaniyor").eq("aktif", true).maybeSingle();
  if (!sezon) return yanit({ hata: "Açık sezon yok" }, 409);
  if (sezon.kapaniyor) return yanit({ hata: "Ay kapanıyor, birkaç dakika sonra dene" }, 409);
  if (sezon.ay >= 33) return yanit({ hata: "Sezonun son aylarındayız, yeni sezonu bekle" }, 409);

  const durum = sezonaKatil({ mod: "normal", dukkanId: yer.dukkanId, paket, personel, isTuru: b.is_turu, sirketTuru }, sezon.ay);
  if (durum.nakit < 0) return yanit({ hata: "Bu kurulum birikimini aşıyor, daha küçük paket seç" }, 400);

  const { data, error } = await admin.from("companies").insert({
    season_id: sezon.id, owner: u.user.id, street_id: String(b.street_id), yer_id: yer.yerId,
    ad, is_turu: b.is_turu, gorunum: b.gorunum && typeof b.gorunum === "object" ? b.gorunum : {},
    ozet: herkeseAcikOzet(durum), durum,
  }).select("id").single();
  if (error) {
    if (error.code === "23505") return yanit({ hata: error.message.includes("owner") ? "Bu sezon zaten bir dükkânın var" : "Bu yer az önce kiralandı" }, 409);
    if (error.code === "23503") return yanit({ hata: "Böyle bir sokak yok" }, 400);
    return yanit({ hata: error.message }, 500);
  }
  return yanit({ id: data.id, durum, sezon_ay: sezon.ay });
}

async function ayKapat(req: Request) {
  const sir = req.headers.get("x-ay-kapat-sirri") ?? "";
  const { data: dogru } = await admin.rpc("ay_kapat_sirri_dogru", { sir });
  if (!dogru) return yanit({ hata: "yetkisiz" }, 401);

  const { data: kilit, error: ke } = await admin.rpc("sezon_kilitle");
  if (ke) return yanit({ hata: ke.message }, 500);
  const sezon = kilit?.[0];
  if (!sezon) return yanit({ bilgi: "Kapanacak sezon yok ya da başka bir kapanış sürüyor" });
  const ay = sezon.ay + 1;
  let islenen = 0, kararVeren = 0;
  try {
    const { data: sokaklar, error: se } = await admin.from("streets").select("id");
    if (se) throw se;
    // Sokak sokak işle: her sokak kendi piyasası, bellek sınırlı kalır
    for (const sk of sokaklar ?? []) {
      const { data: sirketler, error: ce } = await admin.from("companies")
        .select("id, street_id, ad, is_turu, durum").eq("season_id", sezon.id).eq("street_id", sk.id);
      if (ce) throw ce;
      if (!sirketler?.length) continue;
      const { data: kararlar, error: de } = await admin.from("decisions")
        .select("company_id, ay, kararlar").eq("ay", ay).in("company_id", sirketler.map((c) => c.id));
      if (de) throw de;
      const { sonuc } = sezonAyiniKapat(sirketler as any, (kararlar ?? []) as any, ay);
      for (const r of sonuc) {
        const { error: ue } = await admin.from("companies").update({ durum: r.durum, ozet: herkeseAcikOzet(r.durum) }).eq("id", r.id);
        if (ue) throw ue;
        islenen++; if (r.kararVerdi) kararVeren++;
      }
    }
    await admin.from("seasons").update({ ay, kapaniyor: false, son_kapanis: new Date().toISOString(), aktif: ay < 36 }).eq("id", sezon.id);
    return yanit({ ay, islenen, kararVeren });
  } catch (e) {
    await admin.from("seasons").update({ kapaniyor: false }).eq("id", sezon.id);
    return yanit({ hata: String((e as any)?.message ?? e) }, 500);
  }
}

Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const yol = new URL(req.url).pathname;
  if (yol.endsWith("/kur")) return kur(req);
  if (yol.endsWith("/ay-kapat")) return ayKapat(req);
  return yanit({ hata: "bilinmeyen yol" }, 404);
});
