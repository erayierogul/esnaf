import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { cikisYap, dogrulamaTekrar, epostaGecerli, girisYap, kayitOl, misafirGir, sifreGucu, sifreSifirla, yeniSifre, type Oyuncu } from "./hesap";

export type GirisModu = "giris" | "kayit" | "unuttum" | "dogrula" | "yeniSifre";

interface Props {
  ilkMod?: GirisModu;
  /** Misafir hesabını kalıcı yapmak için açıldıysa */
  misafirdenKayit?: boolean;
  onGirdi: (o: Oyuncu) => void;
  onKapat?: () => void;
}

const GUC = [["Zayıf", "#b3261e"], ["Orta", "#c77700"], ["İyi", "#2a7fb8"], ["Güçlü", "#1e7a46"]] as const;

function Alan({ etiket, hata, children, ipucu }: { etiket: string; hata?: string; ipucu?: ReactNode; children: ReactNode }) {
  return (
    <label className={"alan" + (hata ? " hatali" : "")}>
      <span>{etiket}</span>
      {children}
      {hata ? <em className="alan-hata">{hata}</em> : ipucu}
    </label>
  );
}

function SifreKutusu({ deger, setDeger, yeni, id }: { deger: string; setDeger: (s: string) => void; yeni?: boolean; id: string }) {
  const [goster, setGoster] = useState(false);
  return (
    <div className="sifre-kutu">
      <input id={id} type={goster ? "text" : "password"} value={deger} onChange={(e) => setDeger(e.target.value)} autoComplete={yeni ? "new-password" : "current-password"} minLength={yeni ? 8 : undefined} required />
      <button type="button" className="goster" onClick={() => setGoster(!goster)} aria-label={goster ? "Şifreyi gizle" : "Şifreyi göster"}>{goster ? "Gizle" : "Göster"}</button>
    </div>
  );
}

export function Giris({ ilkMod = "giris", misafirdenKayit, onGirdi, onKapat }: Props) {
  const [mod, setMod] = useState<GirisModu>(ilkMod);
  const [ad, setAd] = useState("");
  const [eposta, setEposta] = useState(() => localStorage.getItem("esnaf-eposta") ?? "");
  const [sifre, setSifre] = useState("");
  const [sifre2, setSifre2] = useState("");
  const [onay, setOnay] = useState(false);
  const [hata, setHata] = useState("");
  const [bilgi, setBilgi] = useState("");
  const [bekle, setBekle] = useState(false);
  const [denendi, setDenendi] = useState(false);
  const [metin, setMetin] = useState<"kosullar" | "kvkk" | null>(null);

  useEffect(() => { setHata(""); setBilgi(""); setDenendi(false); }, [mod]);

  const guc = sifreGucu(sifre);
  const hatalar = {
    ad: mod === "kayit" && ad.trim().length < 2 ? "Oyuncu adın en az 2 harf olmalı." : mod === "kayit" && ad.trim().length > 24 ? "En fazla 24 harf." : "",
    eposta: (mod === "giris" || mod === "kayit" || mod === "unuttum") && !epostaGecerli(eposta) ? "Geçerli bir e-posta yaz." : "",
    sifre: (mod === "kayit" || mod === "yeniSifre") && sifre.length < 8 ? "En az 8 karakter." : mod === "giris" && !sifre ? "Şifreni yaz." : "",
    sifre2: (mod === "kayit" || mod === "yeniSifre") && sifre2 !== sifre ? "Şifreler aynı değil." : "",
    onay: mod === "kayit" && !onay ? "Devam etmek için onaylaman gerekiyor." : "",
  };
  const g = (k: keyof typeof hatalar) => (denendi ? hatalar[k] || undefined : undefined);

  async function calis(f: () => Promise<void>) {
    setHata(""); setBilgi(""); setBekle(true);
    try { await f(); } catch (e) { setHata((e as Error).message); } finally { setBekle(false); }
  }

  async function gonder(e: FormEvent) {
    e.preventDefault();
    setDenendi(true);
    if (Object.values(hatalar).some(Boolean)) return;
    const ep = eposta.trim().toLowerCase();
    localStorage.setItem("esnaf-eposta", ep);
    if (mod === "giris") return calis(async () => onGirdi(await girisYap(ep, sifre)));
    if (mod === "kayit") return calis(async () => {
      const s = await kayitOl(ad.trim(), ep, sifre);
      if (s.durum === "girdi") onGirdi(s.oyuncu); else setMod("dogrula");
    });
    if (mod === "unuttum") return calis(async () => { await sifreSifirla(ep); setBilgi("Şifre yenileme bağlantısını e-postana gönderdik. Gelen kutunu (ve gereksiz klasörünü) kontrol et."); });
    if (mod === "yeniSifre") return calis(async () => {
      await yeniSifre(sifre);
      const { oturumdakiOyuncu } = await import("./hesap");
      const o = await oturumdakiOyuncu();
      if (o) onGirdi(o); else setMod("giris");
    });
  }

  const baslik = { giris: "Tekrar hoş geldin", kayit: misafirdenKayit ? "Hesabını kaydet" : "Esnaflığa başla", unuttum: "Şifreni mi unuttun?", dogrula: "E-postanı kontrol et", yeniSifre: "Yeni şifreni belirle" }[mod];

  return (
    <div className="giris-perde">
      <div className="giris-kart" role="dialog" aria-labelledby="giris-baslik">
        {onKapat && <button className="kapat giris-kapat" aria-label="Kapat" onClick={onKapat}>×</button>}
        <div className="giris-logo"><span className="giris-pin"><i>★</i></span><div><b>Esnaf</b><small>Ankara'da dükkânını aç, mahallenin en iyi esnafı ol.</small></div></div>

        {(mod === "giris" || mod === "kayit") && !misafirdenKayit && (
          <div className="giris-sekme" role="tablist">
            <button role="tab" aria-selected={mod === "giris"} className={mod === "giris" ? "aktif" : ""} onClick={() => setMod("giris")}>Giriş yap</button>
            <button role="tab" aria-selected={mod === "kayit"} className={mod === "kayit" ? "aktif" : ""} onClick={() => setMod("kayit")}>Kayıt ol</button>
          </div>
        )}
        <h1 id="giris-baslik">{baslik}</h1>
        {misafirdenKayit && mod === "kayit" && <p className="soluk giris-not">Misafir olarak kurduğun her şey bu hesaba geçer. Başka cihazdan da girebilirsin.</p>}

        {mod === "dogrula" ? (
          <div className="giris-form">
            <p><b>{eposta}</b> adresine bir doğrulama bağlantısı gönderdik. Bağlantıya dokununca hesabın açılır ve oyuna dönersin.</p>
            <p className="soluk giris-not">Birkaç dakika içinde gelmezse gereksiz (spam) klasörüne bak.</p>
            {bilgi && <p className="giris-bilgi">{bilgi}</p>}
            {hata && <p className="giris-hata" role="alert">{hata}</p>}
            <button className="ikincil genis" disabled={bekle} onClick={() => calis(async () => { await dogrulamaTekrar(eposta.trim().toLowerCase()); setBilgi("Bağlantıyı tekrar gönderdik."); })}>Bağlantıyı tekrar gönder</button>
            <button className="bag" onClick={() => setMod("giris")}>Doğruladım, giriş yap</button>
          </div>
        ) : (
          <form className="giris-form" onSubmit={gonder} noValidate>
            {mod === "kayit" && (
              <Alan etiket="Oyuncu adın" hata={g("ad")} ipucu={<em className="alan-ipucu">Şehirde dükkânının üstünde bu ad görünür.</em>}>
                <input value={ad} onChange={(e) => setAd(e.target.value)} autoComplete="nickname" maxLength={24} placeholder="ör. Kahveci Mehmet" required />
              </Alan>
            )}
            {mod !== "yeniSifre" && (
              <Alan etiket="E-posta" hata={g("eposta")}>
                <input type="email" inputMode="email" value={eposta} onChange={(e) => setEposta(e.target.value)} autoComplete="email" placeholder="ornek@eposta.com" required />
              </Alan>
            )}
            {mod !== "unuttum" && (
              <Alan etiket={mod === "yeniSifre" ? "Yeni şifre" : "Şifre"} hata={g("sifre")}
                ipucu={(mod === "kayit" || mod === "yeniSifre") && sifre ? (
                  <span className="guc"><i style={{ width: `${((guc + 1) / 4) * 100}%`, background: GUC[guc][1] }} /><em>{GUC[guc][0]}</em></span>
                ) : mod === "kayit" || mod === "yeniSifre" ? <em className="alan-ipucu">En az 8 karakter. Harf ve rakam karıştır.</em> : undefined}>
                <SifreKutusu id="sifre" deger={sifre} setDeger={setSifre} yeni={mod !== "giris"} />
              </Alan>
            )}
            {(mod === "kayit" || mod === "yeniSifre") && (
              <Alan etiket="Şifre (tekrar)" hata={g("sifre2")}>
                <SifreKutusu id="sifre2" deger={sifre2} setDeger={setSifre2} yeni />
              </Alan>
            )}
            {mod === "giris" && <button type="button" className="bag sag" onClick={() => setMod("unuttum")}>Şifremi unuttum</button>}
            {mod === "kayit" && (
              <label className={"onay" + (g("onay") ? " hatali" : "")}>
                <input type="checkbox" checked={onay} onChange={(e) => setOnay(e.target.checked)} />
                <span><button type="button" className="bag" onClick={() => setMetin("kosullar")}>Kullanım koşullarını</button> ve <button type="button" className="bag" onClick={() => setMetin("kvkk")}>KVKK aydınlatma metnini</button> okudum, kabul ediyorum.</span>
              </label>
            )}
            {mod === "unuttum" && <p className="soluk giris-not">Hesabının e-postasını yaz, şifreni yenilemen için bir bağlantı gönderelim.</p>}
            {bilgi && <p className="giris-bilgi" role="status">{bilgi}</p>}
            {hata && <p className="giris-hata" role="alert">{hata}</p>}
            <button className="ana" type="submit" disabled={bekle}>
              {bekle ? "Bekle…" : { giris: "Giriş yap", kayit: misafirdenKayit ? "Hesabımı kaydet" : "Hesabımı oluştur", unuttum: "Bağlantıyı gönder", yeniSifre: "Şifremi kaydet", dogrula: "" }[mod]}
            </button>
            {mod === "unuttum" && <button type="button" className="bag" onClick={() => setMod("giris")}>Girişe dön</button>}
          </form>
        )}

        {(mod === "giris" || mod === "kayit") && !misafirdenKayit && (
          <div className="giris-alt">
            <span>ya da</span>
            <button className="ikincil genis" disabled={bekle} onClick={() => calis(async () => onGirdi(await misafirGir()))}>Hesap açmadan dene</button>
            <small className="soluk">Misafir ilerlemen bu cihazda kalır. İstediğin zaman hesaba çevirebilirsin.</small>
          </div>
        )}
      </div>

      {metin && (
        <div className="giris-perde ust-perde" onClick={() => setMetin(null)}>
          <div className="giris-kart metin" onClick={(e) => e.stopPropagation()}>
            <button className="kapat giris-kapat" aria-label="Kapat" onClick={() => setMetin(null)}>×</button>
            {metin === "kosullar" ? (
              <>
                <h1>Kullanım koşulları</h1>
                <p>Esnaf bir simülasyon oyunudur. Oyundaki para, dükkân ve şirketlerin gerçek değeri yoktur, gerçek paraya çevrilemez.</p>
                <p>Oyuncu adın herkese görünür. Hakaret, nefret söylemi, başkasını taklit eden ya da reklam içeren adlar kaldırılır.</p>
                <p>Birden fazla hesapla kendi dükkânlarını desteklemek, hata sömürmek ve otomatik araç kullanmak yasaktır. Bu durumda hesap askıya alınabilir.</p>
                <p>Oyun geliştirme aşamasındadır. Sezonlar sıfırlanabilir, kurallar ve denge değişebilir.</p>
                <p className="soluk">Taslak metindir; yayından önce hukuki olarak gözden geçirilecektir.</p>
              </>
            ) : (
              <>
                <h1>KVKK aydınlatma metni</h1>
                <p><b>Toplanan veriler:</b> e-posta adresin, oyuncu adın ve oyun içi kararların.</p>
                <p><b>Amaç:</b> hesabını oluşturmak, oyuna giriş yapmanı sağlamak, oyunu çalıştırmak ve şifre yenileme gibi hesap e-postaları göndermek.</p>
                <p><b>Saklama:</b> veriler Avrupa Birliği'ndeki (Frankfurt) sunucularda tutulur. Hesabını silmeni istediğinde verilerin silinir.</p>
                <p><b>Hakların:</b> 6698 sayılı Kanun'un 11. maddesi uyarınca verilerine erişme, düzeltilmesini ve silinmesini isteme hakkın vardır.</p>
                <p className="soluk">Taslak metindir; yayından önce hukuki olarak gözden geçirilecektir.</p>
              </>
            )}
            <button className="ana" onClick={() => setMetin(null)}>Tamam</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Sağ üstteki oyuncu düğmesi ve menüsü */
export function OyuncuMenusu({ oyuncu, onKaydet, onCikti }: { oyuncu: Oyuncu; onKaydet: () => void; onCikti: () => void }) {
  const [acik, setAcik] = useState(false);
  return (
    <div className="oyuncu-menu">
      <button className="oyuncu-dugme" onClick={() => setAcik(!acik)} aria-expanded={acik}>
        <span className="avatar">{oyuncu.ad[0]?.toLocaleUpperCase("tr-TR")}</span>
        <span className="oyuncu-ad">{oyuncu.ad}</span>
      </button>
      {acik && (
        <div className="oyuncu-acilir">
          <b>{oyuncu.ad}</b>
          <small className="soluk">{oyuncu.misafir ? "Misafir hesap" : oyuncu.eposta}</small>
          {oyuncu.misafir && <button className="ana" onClick={() => { setAcik(false); onKaydet(); }}>Hesabını kaydet</button>}
          <button className="ikincil genis" onClick={async () => { setAcik(false); await cikisYap(); onCikti(); }}>Çıkış yap</button>
        </div>
      )}
    </div>
  );
}
