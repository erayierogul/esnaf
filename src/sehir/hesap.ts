/**
 * Hesap işlemleri: e-posta ve şifreyle kayıt, giriş, şifre sıfırlama ve misafir girişi.
 * Misafir oyuncu sonradan kayıt olursa aynı hesap korunur (ilerlemesi kaybolmaz).
 */
import type { AuthError, Session, User } from "@supabase/supabase-js";
import { sb } from "../online/sunucu";

export interface Oyuncu { id: string; ad: string; eposta: string | null; misafir: boolean }

const donus = () => location.origin + location.pathname;

/** Supabase hata kodlarını oyuncunun anlayacağı Türkçeye çevirir */
export function hataMetni(e: AuthError | Error | null | undefined): string {
  if (!e) return "";
  const kod = (e as AuthError).code ?? "";
  const m = e.message ?? "";
  const tablo: Record<string, string> = {
    invalid_credentials: "E-posta ya da şifre hatalı.",
    email_not_confirmed: "E-posta adresini henüz doğrulamadın. Gelen kutundaki bağlantıya dokun.",
    user_already_exists: "Bu e-postayla zaten bir hesap var. Giriş yapmayı dene.",
    email_exists: "Bu e-postayla zaten bir hesap var. Giriş yapmayı dene.",
    email_address_invalid: "Bu e-posta adresi geçerli görünmüyor.",
    email_address_not_authorized: "Şu an bu adrese e-posta gönderemiyoruz. Biraz sonra tekrar dene.",
    weak_password: "Şifre çok zayıf. En az 8 karakter, harf ve rakam kullan.",
    over_email_send_rate_limit: "Kısa sürede çok fazla e-posta istendi. Birkaç dakika sonra tekrar dene.",
    over_request_rate_limit: "Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.",
    same_password: "Yeni şifre eskisiyle aynı olamaz.",
    signup_disabled: "Kayıtlar şu an kapalı.",
    anonymous_provider_disabled: "Misafir girişi şu an kapalı.",
    session_not_found: "Oturumun sona ermiş. Tekrar giriş yap.",
  };
  if (tablo[kod]) return tablo[kod];
  if (/fetch|network/i.test(m)) return "Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.";
  if (/already registered/i.test(m)) return tablo.user_already_exists;
  if (/rate limit/i.test(m)) return tablo.over_request_rate_limit;
  return "Bir şeyler ters gitti: " + m;
}

export function oyuncuYap(u: User, ad?: string | null): Oyuncu {
  return {
    id: u.id,
    ad: ad ?? (u.user_metadata?.ad as string | undefined) ?? (u.is_anonymous ? "Misafir" : (u.email?.split("@")[0] ?? "Oyuncu")),
    eposta: u.email ?? null,
    misafir: !!u.is_anonymous,
  };
}

/** Oturum varsa oyuncuyu, profil adıyla birlikte getirir */
export async function oturumdakiOyuncu(s?: Session | null): Promise<Oyuncu | null> {
  const session = s === undefined ? (await sb.auth.getSession()).data.session : s;
  if (!session) return null;
  const u = session.user;
  const { data } = await sb.from("profiles").select("ad").eq("id", u.id).maybeSingle();
  const ad = (data?.ad as string | undefined) ?? (u.user_metadata?.ad as string | undefined);
  if (!data && ad && !u.is_anonymous) await profilYaz(u.id, ad);
  return oyuncuYap(u, ad);
}

async function profilYaz(id: string, ad: string) {
  await sb.from("profiles").upsert({ id, ad: ad.trim().slice(0, 24) });
}

export type KayitSonucu = { durum: "girdi"; oyuncu: Oyuncu } | { durum: "dogrula"; eposta: string };

export async function kayitOl(ad: string, eposta: string, sifre: string): Promise<KayitSonucu> {
  const { data: s } = await sb.auth.getSession();
  // Misafir olarak oynuyorsa aynı hesabı kalıcı yap
  if (s.session?.user.is_anonymous) {
    const { data, error } = await sb.auth.updateUser({ email: eposta, password: sifre, data: { ad } }, { emailRedirectTo: donus() });
    if (error) throw new Error(hataMetni(error));
    await profilYaz(data.user!.id, ad);
    if (data.user && data.user.email === eposta && !data.user.is_anonymous) return { durum: "girdi", oyuncu: oyuncuYap(data.user, ad) };
    return { durum: "dogrula", eposta };
  }
  const { data, error } = await sb.auth.signUp({ email: eposta, password: sifre, options: { data: { ad }, emailRedirectTo: donus() } });
  if (error) throw new Error(hataMetni(error));
  // E-posta doğrulaması kapalıysa oturum hemen açılır
  if (data.session && data.user) { await profilYaz(data.user.id, ad); return { durum: "girdi", oyuncu: oyuncuYap(data.user, ad) }; }
  // Supabase var olan e-posta için hata vermez, kimliksiz kullanıcı döner
  if (data.user && data.user.identities && data.user.identities.length === 0) throw new Error(hataMetni({ code: "user_already_exists", message: "" } as AuthError));
  return { durum: "dogrula", eposta };
}

export async function girisYap(eposta: string, sifre: string): Promise<Oyuncu> {
  const { data, error } = await sb.auth.signInWithPassword({ email: eposta, password: sifre });
  if (error) throw new Error(hataMetni(error));
  return (await oturumdakiOyuncu(data.session))!;
}

export async function misafirGir(): Promise<Oyuncu> {
  const { data, error } = await sb.auth.signInAnonymously();
  if (error || !data.user) throw new Error(hataMetni(error));
  return oyuncuYap(data.user);
}

export async function dogrulamaTekrar(eposta: string) {
  const { error } = await sb.auth.resend({ type: "signup", email: eposta, options: { emailRedirectTo: donus() } });
  if (error) throw new Error(hataMetni(error));
}

export async function sifreSifirla(eposta: string) {
  const { error } = await sb.auth.resetPasswordForEmail(eposta, { redirectTo: donus() });
  if (error) throw new Error(hataMetni(error));
}

export async function yeniSifre(sifre: string) {
  const { error } = await sb.auth.updateUser({ password: sifre });
  if (error) throw new Error(hataMetni(error));
}

export async function cikisYap() { await sb.auth.signOut(); }

/** Şifre gücü: 0 zayıf, 1 orta, 2 iyi, 3 güçlü */
export function sifreGucu(s: string) {
  let p = 0;
  if (s.length >= 8) p++;
  if (/[a-zçğıöşü]/i.test(s) && /\d/.test(s)) p++;
  if (s.length >= 12 || /[^a-z0-9çğıöşü]/i.test(s)) p++;
  return s.length < 8 ? 0 : p;
}

export const epostaGecerli = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());
