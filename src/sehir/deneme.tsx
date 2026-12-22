import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { haritaUret, type DukkanYeri, type YerDurumu } from "./harita";
import { Sehir } from "./sehir";
import { Giris, OyuncuMenusu, type GirisModu } from "./Giris";
import { oturumdakiOyuncu, type Oyuncu } from "./hesap";
import { sb } from "../online/sunucu";
import { rngFrom } from "../engine/rng";
import "../ui/stil.css";
import "./sehir.css";

const tl = (x: number) => Math.round(x).toLocaleString("tr-TR") + " TL";
const OYUNCU_ADLARI = ["Kahve Durağı", "Usta Berber", "Taş Fırın", "Güven Market", "Durak Büfe", "Simit Sarayım", "Lezzet Lokantası", "Çınar Kafe", "Yıldız Market", "Ahenk Berber"];
type Sekme = "ozet" | "kararlar" | "dukkan" | "lonca";

function Deneme() {
  const harita = useMemo(() => haritaUret(), []);
  const kap = useRef<HTMLDivElement>(null), etiket = useRef<HTMLDivElement>(null);
  const sehir = useRef<Sehir | null>(null);
  const [secili, setSecili] = useState<DukkanYeri | null>(null);
  const [ilce, setIlce] = useState("Bahçelievler");
  const [benim, setBenim] = useState<string | null>(null);
  const [sekme, setSekme] = useState<Sekme>("ozet");
  const [oyuncu, setOyuncu] = useState<Oyuncu | null>(null);
  const [hazir, setHazir] = useState(false);
  const [giris, setGiris] = useState<{ mod: GirisModu; misafirden?: boolean } | null>(null);

  // Oturum: açık oturum varsa doğrudan şehre, yoksa giriş ekranı
  useEffect(() => {
    oturumdakiOyuncu().then((o) => { setOyuncu(o); if (!o) setGiris({ mod: "giris" }); setHazir(true); }).catch(() => { setGiris({ mod: "giris" }); setHazir(true); });
    const { data } = sb.auth.onAuthStateChange((olay, s) => {
      if (olay === "PASSWORD_RECOVERY") setGiris({ mod: "yeniSifre" });
      else if (olay === "SIGNED_IN" && s && location.hash.includes("access_token")) {
        // E-posta doğrulama bağlantısından dönüş
        history.replaceState(null, "", location.pathname);
        setTimeout(() => oturumdakiOyuncu(s).then((o) => { if (o) { setOyuncu(o); setGiris(null); } }), 0);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  // Denemede sahte oyuncular: kiralık yerlerin bir kısmını başka oyuncular tutmuş gibi göster
  const oyuncular = useMemo(() => {
    const r = rngFrom(5), m = new Map<string, string>();
    for (const d of harita.dukkanlar) if (!d.esnaf && r() < 0.18) m.set(d.id, OYUNCU_ADLARI[Math.floor(r() * OYUNCU_ADLARI.length)]);
    return m;
  }, [harita]);

  useEffect(() => {
    const s = new Sehir(kap.current!, etiket.current!, harita, { yerSecildi: (d) => { setSecili(d); setSekme("ozet"); }, bosaDokundu: () => setSecili(null), ilceDegisti: setIlce });
    sehir.current = s;
    (window as unknown as { sehir: Sehir }).sehir = s;
    return () => s.yokEt();
  }, [harita]);

  useEffect(() => {
    const liste: { id: string; durum: YerDurumu; isaret?: string }[] = [...oyuncular.keys()].map((id) => ({ id, durum: "oyuncu" as const, isaret: oyuncular.get(id)![0] }));
    if (benim) liste.push({ id: benim, durum: "benim" });
    sehir.current?.durumlar(liste);
  }, [oyuncular, benim]);

  const durum: YerDurumu | null = !secili ? null : secili.id === benim ? "benim" : oyuncular.has(secili.id) ? "oyuncu" : secili.esnaf ? "esnaf" : "kiralik";

  return (
    <div className="sahne">
      <div className="dunya" ref={kap} /><div className="etiketler" ref={etiket} />
      <div className="hud">
        <div className="hud-kart"><small>Ankara</small><b>{ilce}</b><small>{harita.dukkanlar.length.toLocaleString("tr-TR")} dükkân yeri</small></div>
        {benim && <button className="hud-kart dugme" onClick={() => sehir.current?.odakla(benim)}><small>Dükkânım</small><b>★ Git</b></button>}
      </div>
      <div className="zoom">
        <button aria-label="Yakınlaş" onClick={() => sehir.current?.yakinlas(1.4)}>+</button>
        <button aria-label="Uzaklaş" onClick={() => sehir.current?.yakinlas(1 / 1.4)}>−</button>
      </div>
      <div className="lejant">
        <span><i style={{ background: "#d64541" }} />Kiralık</span>
        <span><i style={{ background: "#7d8590" }} />Esnaf</span>
        <span><i style={{ background: "#2f6fb3" }} />Oyuncu</span>
        <span><i style={{ background: "#1f9d6b" }} />Senin</span>
      </div>
      {oyuncu && !giris && <OyuncuMenusu oyuncu={oyuncu} onKaydet={() => setGiris({ mod: "kayit", misafirden: true })} onCikti={() => { setOyuncu(null); setBenim(null); setSecili(null); setGiris({ mod: "giris" }); }} />}
      {hazir && giris && (
        <Giris key={giris.mod + (giris.misafirden ? "m" : "")} ilkMod={giris.mod} misafirdenKayit={giris.misafirden}
          onGirdi={(o) => { setOyuncu(o); setGiris(null); }}
          onKapat={oyuncu && giris.mod !== "yeniSifre" ? () => setGiris(null) : undefined} />
      )}
      {!secili && !giris && <div className="yonlendirme">Kaydırmak için sürükle, simgeye dokun.</div>}
      {secili && durum && (
        <div className="sayfa" role="dialog">
          <div className="sayfa-ust">
            <b>{durum === "benim" ? "Dükkânın" : durum === "oyuncu" ? oyuncular.get(secili.id) : durum === "esnaf" ? secili.esnaf!.ad : "Kiralık dükkân"}</b>
            <button className="kapat" aria-label="Kapat" onClick={() => { setSecili(null); sehir.current?.sec(null); }}>×</button>
          </div>
          {durum === "benim" && (
            <div className="sekmeler">
              {([["ozet", "Özet"], ["kararlar", "Kararlar"], ["dukkan", "Dükkân"], ["lonca", "Lonca"]] as [Sekme, string][]).map(([id, ad]) => (
                <button key={id} className={sekme === id ? "aktif" : ""} onClick={() => setSekme(id)}>{ad}</button>
              ))}
            </div>
          )}
          <div className="sayfa-ic">
            {(durum !== "benim" || sekme === "ozet") && (
              <section className="kart">
                <p className="soluk">{secili.ilce}, {secili.cadde} No {secili.no}</p>
                <table className="tablo"><tbody>
                  <tr><td>Büyüklük</td><td>{secili.boyut === "buyuk" ? "Büyük dükkân (120 m²)" : "Küçük dükkân (55 m²)"}</td></tr>
                  <tr><td>Net kira</td><td>{tl(secili.netKira)}</td></tr>
                  <tr><td>Yaya trafiği</td><td>{"●".repeat(Math.round(secili.konum * 4) + 1)}{"○".repeat(4 - Math.round(secili.konum * 4))}</td></tr>
                  {durum === "esnaf" && <tr><td>İşletme</td><td>{secili.esnaf!.ad} (mahallenin eski esnafı)</td></tr>}
                  {durum === "oyuncu" && <tr><td>Sahibi</td><td>Gerçek bir oyuncu</td></tr>}
                </tbody></table>
                {durum === "kiralik" && <button className="ana" onClick={() => { setBenim(secili.id); setSekme("kararlar"); }}>Bu dükkânı kirala</button>}
                {(durum === "esnaf" || durum === "oyuncu") && <p className="soluk">Aynı işi yapıyorsanız aynı müşteriye talipsiniz. İleride buradan devir teklifi verebilir ya da loncaya davet edebilirsin.</p>}
              </section>
            )}
            {durum === "benim" && sekme !== "ozet" && (
              <section className="kart">
                <h2>{{ kararlar: "Kararlar", dukkan: "Dükkân ve şirket", lonca: "Ahi Ocağı" }[sekme]}</h2>
                <p className="soluk">Denemede bu sayfalar boş. Asıl oyunda bugünkü kararlar, dükkân ve lonca sayfaları burada, daha ayrıntılı hâlleriyle açılacak.</p>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Deneme />);
