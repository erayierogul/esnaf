import { useEffect, useRef, useState } from "react";
import { D, ISLER, K, MAHALLE, SEZON_AY, ayiKapat, kurulumMaliyeti, tur, yeniOyun } from "../engine/oyun";
import { isverenMaliyeti } from "../engine/vergi";
import type { IsTuruId, Kararlar as KararTipi, Mod, OyunDurumu, PaketId, PersonelTipi, SirketTuru } from "../engine/types";
import { Dunya, YERLER, type DukkanBilgisi, type DukkanGorunum, type Yer } from "../dunya/dunya";
import { DukkanPaneli, LoncaPaneli, VARSAYILAN_GORUNUM } from "./esnaf";
import { ALTLAR, SACLAR, TENLER, USTLER, type Gorunum } from "../dunya/karakter";
import { Gecmis, Kararlar, Rapor, Sayac, SezonSonu, Tablo, ayAdi, tl } from "./paneller";

const ANAHTAR = "esnaf-sim-faz0";
const PROFIL = "esnaf-sim-profil";

interface Profil { ad: string; kafeAdi: string; gorunum: Gorunum; dukkan?: DukkanGorunum }
interface Kayit { oyun: OyunDurumu | null; profil: Profil | null }

declare global { interface Window { claude?: { hot?: { data?: Kayit; snapshot: (f: () => unknown) => void } }; dunya?: Dunya } }

function oku<T>(k: string): T | null { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch { return null; } }
function yaz(k: string, v: unknown) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* depolama yok */ } }

const varsayilanProfil: Profil = { ad: "", kafeAdi: "", gorunum: { ten: TENLER[1], sac: SACLAR[0], ust: USTLER[1], alt: ALTLAR[0], sacTipi: "kisa" } };

function dukkanBilgisi(s: OyunDurumu, p: Profil): DukkanBilgisi {
  const son = s.raporlar.at(-1);
  return {
    yerId: s.dukkanId,
    isTuru: s.isTuru ?? "kafe",
    davranis: tur(s).davranis,
    ad: p.kafeAdi || "Dükkânım",
    sandalye: s.sandalye,
    personel: s.personel.length,
    gunlukMusteri: son ? son.musteri / 30 : 40,
    pazarPayi: son?.pazarPayi ?? 0.05,
    menu: tur(s).urunler.map((u) => ({ ad: u.ad.split(" /")[0].split(",")[0], fiyat: s.kararlar.fiyatlar[u.id] ?? u.refFiyat })),
    yeniRakip: s.rakipler.some((r) => r.yerId === "r-yeni"),
    yeniRakipAd: tur(s).yeniRakip.ad,
    gorunum: p.dukkan ?? VARSAYILAN_GORUNUM,
  };
}

type Panel = null | "kararlar" | "rapor" | "gecmis" | "bilgi" | "dukkan" | "lonca";

export function Uygulama() {
  const ilk = window.claude?.hot?.data;
  const [oyun, setOyun] = useState<OyunDurumu | null>(ilk?.oyun ?? oku<OyunDurumu>(ANAHTAR));
  const [profil, setProfil] = useState<Profil | null>(ilk?.profil ?? oku<Profil>(PROFIL));
  const [panel, setPanel] = useState<Panel>(null);
  const [secAy, setSecAy] = useState<number | null>(null);
  const [k, setK] = useState<KararTipi | null>(oyun ? { ...oyun.kararlar } : null);
  const [iceride, setIceride] = useState(false);
  const [bilgiYer, setBilgiYer] = useState<Yer | null>(null);
  const [kurulumDukkan, setKurulumDukkan] = useState("kose");
  const kapRef = useRef<HTMLDivElement>(null);
  const etiketRef = useRef<HTMLDivElement>(null);
  const dunyaRef = useRef<Dunya | null>(null);
  const kurulumRef = useRef<(id: string) => void>(() => {});

  useEffect(() => {
    window.claude?.hot?.snapshot(() => ({ oyun, profil }));
    yaz(ANAHTAR, oyun); yaz(PROFIL, profil);
  }, [oyun, profil]);

  // 3D dünya bir kez kurulur
  useEffect(() => {
    const d = new Dunya(kapRef.current!, etiketRef.current!, {
      dukkanTik: (y) => {
        if (MAHALLE.dukkanlar.some((x) => x.id === y.id) && !oyunRef.current) { kurulumRef.current(y.id); return; }
        if (oyunRef.current && y.id === oyunRef.current.dukkanId) return;
        setBilgiYer(y); setPanel("bilgi");
      },
      iceriGirdi: (ic) => setIceride(ic),
    }, (profil ?? varsayilanProfil).gorunum);
    dunyaRef.current = d;
    window.dunya = d;
    return () => d.yokEt();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const oyunRef = useRef(oyun);
  oyunRef.current = oyun;

  useEffect(() => {
    const d = dunyaRef.current; if (!d) return;
    d.dukkanAyarla(oyun && profil ? dukkanBilgisi(oyun, profil) : null);
    d.secimVurgula(oyun ? null : kurulumDukkan);
  }, [oyun, profil, kurulumDukkan]);

  const kapat = () => {
    if (!oyun || !k) return;
    const yeni = ayiKapat(oyun, k);
    setOyun(yeni);
    setK({ ...yeni.kararlar });
    const r = yeni.raporlar.at(-1)!;
    dunyaRef.current?.yaziUcur(`${r.nakitAkisi >= 0 ? "+" : "−"}${tl(Math.abs(r.nakitAkisi))}`, r.nakitAkisi >= 0);
    setSecAy(null);
    setPanel("rapor");
  };

  const yeniOyunaBasla = () => { setOyun(null); setK(null); setPanel(null); dunyaRef.current?.disariCik(); };

  if (!oyun || !profil) {
    return (
      <div className="sahne">
        <div className="dunya" ref={kapRef} /><div className="etiketler" ref={etiketRef} />
        <Kurulum profil={profil ?? varsayilanProfil} secili={kurulumDukkan} setSecili={setKurulumDukkan} kurulumRef={kurulumRef}
          gorunumDegisti={(g) => dunyaRef.current?.gorunumDegistir(g)}
          basla={(p, s) => { setProfil(p); setOyun(s); setK({ ...s.kararlar }); }} />
      </div>
    );
  }

  const rapor = secAy ? oyun.raporlar[secAy - 1] : oyun.raporlar.at(-1);
  const borc = oyun.krediler.reduce((a, x) => a + x.kalanAnapara, 0);
  return (
    <div className="sahne">
      <div className="dunya" ref={kapRef} /><div className="etiketler" ref={etiketRef} />
      <div className="hud">
        <div className="hud-kart">
          <small>{profil.kafeAdi}</small>
          <b>{oyun.ay < SEZON_AY && !oyun.bitti ? ayAdi(oyun.ay + 1) : "Sezon bitti"}</b>
          <small>{oyun.ay}/{SEZON_AY}. ay</small>
        </div>
        <div className="hud-kart">
          <small>Kasa</small>
          <b className={oyun.kmh > 0 ? "kirmizi" : ""}>{oyun.kmh > 0 ? "−" + tl(oyun.kmh) : tl(oyun.nakit)}</b>
          <small>{oyun.kmh > 0 ? "ek hesap" : borc > 0 ? `kredi ${tl(borc)}` : oyun.raporlar.length ? `geçen ay ${oyun.raporlar.at(-1)!.musteri.toLocaleString("tr-TR")} müşteri` : "kepenk yeni açıldı"}</small>
        </div>
      </div>
      <div className="zoom">
        <button aria-label="Yakınlaş" onClick={() => dunyaRef.current?.yakinlas(1.2)}>+</button>
        <button aria-label="Uzaklaş" onClick={() => dunyaRef.current?.yakinlas(1 / 1.2)}>−</button>
      </div>
      {!panel && (
        <div className="yonlendirme">{iceride ? "Dükkânındasın. Çıkmak için kapıdaki paspasa dokun." : "Yürümek için yere, girmek için dükkânına dokun."}</div>
      )}

      {panel && (
        <div className="sayfa" role="dialog">
          <div className="sayfa-ust">
            <b>{{ kararlar: "Bu ayın kararları", rapor: "Ay sonu raporu", gecmis: "Geçmiş", dukkan: "Dükkânım ve şirketim", lonca: "Ahi Ocağı" }[panel as string] ?? bilgiYer?.ad}</b>
            {(panel === "rapor" || panel === "gecmis") && <button className="bag" onClick={() => setPanel(panel === "rapor" ? "gecmis" : "rapor")}>{panel === "rapor" ? "Geçmiş aylar →" : "← Son rapor"}</button>}
            <button className="kapat" aria-label="Kapat" onClick={() => setPanel(null)}>×</button>
          </div>
          <div className="sayfa-ic">
            {oyun.bitti && panel !== "bilgi" && <SezonSonu s={oyun} />}
            {panel === "kararlar" && !oyun.bitti && k && <Kararlar s={oyun} k={k} setK={setK} />}
            {panel === "rapor" && (rapor ? <Rapor r={rapor} s={oyun} /> : <section className="kart"><p>Henüz rapor yok. Kararlarını verip ilk ayı kapat.</p></section>)}
            {panel === "gecmis" && <Gecmis s={oyun} sec={(a) => { setSecAy(a); setPanel("rapor"); }} />}
            {panel === "bilgi" && bilgiYer && <YerBilgisi y={bilgiYer} s={oyun} />}
            {panel === "dukkan" && k && <DukkanPaneli s={oyun} k={k} setK={setK} gorunum={profil.dukkan ?? VARSAYILAN_GORUNUM} setGorunum={(g) => setProfil({ ...profil, dukkan: g })} />}
            {panel === "lonca" && k && !oyun.bitti && <LoncaPaneli s={oyun} k={k} setK={setK} />}
            {oyun.bitti && <button className="ana" onClick={yeniOyunaBasla}>Yeni sezona başla</button>}
          </div>
        </div>
      )}

      <nav className="alt-menu">
        {([["kararlar", "Kararlar"], ["dukkan", "Dükkân"], ["lonca", "Lonca"], ["rapor", "Rapor"]] as [Panel, string][]).map(([id, ad]) => (
          <button key={id} className={panel === id || (id === "rapor" && panel === "gecmis") ? "aktif" : ""} onClick={() => { setSecAy(null); setPanel(panel === id ? null : id); }}>{ad}</button>
        ))}
        {!oyun.bitti
          ? <button className="ay-kapat" onClick={kapat}>{ayAdi(oyun.ay + 1).split(" ")[0]} ayını kapat →</button>
          : <button className="ay-kapat" onClick={yeniOyunaBasla}>Yeni sezon</button>}
      </nav>
    </div>
  );
}

function YerBilgisi({ y, s }: { y: Yer; s: OyunDurumu }) {
  const r = s.rakipler.find((x) => x.yerId === y.id);
  if (r) {
    const fark = Math.round((r.fiyatEndeksi - 1) * 100);
    return (
      <section className="kart">
        <h2>{r.ad} <small className="soluk">rakibin ({tur(s).ad.toLocaleLowerCase("tr-TR")})</small></h2>
        <Tablo satirlar={[
          ["Durum", r.acik ? "Açık" : "Kepenk kapattı"],
          ["Fiyatları", `mahalle ortalamasının ${fark >= 0 ? "%" + fark + " üstünde" : "%" + -fark + " altında"}`],
          ["Kalite", r.kalite > 0.62 ? "Yüksek" : r.kalite > 0.5 ? "Orta" : "Sade"],
          ["Bilinirlik", `%${Math.round(r.bilinirlik * 100)}`],
          ["Müşteri memnuniyeti", `%${Math.round(r.memnuniyet * 100)}`],
        ]} />
        <p className="soluk">Rakipler fiyatlarını birkaç ayda bir enflasyona göre günceller. Arada fiyatları erir, o aylarda senden ucuz kalabilirler.</p>
      </section>
    );
  }
  if (y.tip === "kiralik") return <section className="kart"><h2>Kiralık dükkân</h2><p className="soluk">Bu yer şimdilik boş. İkinci şube ilerideki adımlarda gelecek.</p></section>;
  return <section className="kart"><h2>{y.ad}</h2><p className="soluk">Mahallenin esnafı. Senin işinle aynı türde olmadığı için rakibin değil.</p></section>;
}

// ---------------- Kurulum ----------------

function Kurulum({ profil, basla, secili, setSecili, kurulumRef, gorunumDegisti }: {
  profil: Profil; basla: (p: Profil, s: OyunDurumu) => void; secili: string; setSecili: (id: string) => void;
  kurulumRef: React.MutableRefObject<(id: string) => void>; gorunumDegisti: (g: Gorunum) => void;
}) {
  const [adim, setAdim] = useState(0);
  const [p, setP] = useState<Profil>(profil);
  const [mod, setMod] = useState<Mod>("normal");
  const [isTuru, setIsTuru] = useState<IsTuruId>("kafe");
  const [sirket, setSirket] = useState<SirketTuru>("sahis");
  const T = ISLER[isTuru];
  const [paket, setPaket] = useState<PaketId>("standart");
  const [cirak, setCirak] = useState(1);
  const [deneyimli, setDeneyimli] = useState(0);
  kurulumRef.current = (id) => { setSecili(id); setAdim(3); };
  const g = p.gorunum;
  const setG = (x: Partial<Gorunum>) => { const yeni = { ...g, ...x }; setP({ ...p, gorunum: yeni }); gorunumDegisti(yeni); };
  const kur = kurulumMaliyeti(secili, paket, isTuru, sirket);
  const sermaye = MAHALLE.modlar[mod].sermaye;
  const kalan = sermaye - kur.toplam;
  const dk = MAHALLE.dukkanlar.find((d) => d.id === secili)!;
  const personelAylik = cirak * isverenMaliyeti(K.asgariUcret.brut, K) + deneyimli * isverenMaliyeti(K.asgariUcret.brut * D.personel.deneyimli.maasCarpani, K);
  const kabaSabit = dk.netKira / (1 - K.kiraStopaji) + personelAylik + K.asgariUcret.brut * K.bagkur.oran + 30000;
  const renkler = (liste: string[], deger: string, f: (c: string) => void) => (
    <div className="renkler">{liste.map((c) => <button key={c} aria-label={c} className={c === deger ? "aktif" : ""} style={{ background: c }} onClick={() => f(c)} />)}</div>
  );

  return (
    <div className="sayfa kurulum">
      <div className="adimlar">{["Sen", "Birikim", "İş", "Dükkân", "Kurulum"].map((a, i) => <span key={a} className={i === adim ? "aktif" : i < adim ? "tamam" : ""}>{a}</span>)}</div>
      <div className="sayfa-ic">
        {adim === 0 && (
          <section className="kart">
            <h1>Bahçelievler'e hoş geldin</h1>
            <p className="soluk">Ocak 2026. Birikimini alıp kendi dükkânını açacaksın. Önce kendini tanıt.</p>
            <label className="alan">Adın<input value={p.ad} maxLength={18} onChange={(e) => setP({ ...p, ad: e.target.value })} placeholder="Örn. Eray" /></label>
            <div className="alan"><span>Ten</span>{renkler(TENLER, g.ten, (c) => setG({ ten: c }))}</div>
            <div className="alan"><span>Saç</span>{renkler(SACLAR, g.sac, (c) => setG({ sac: c }))}
              <div className="segment">{(["kisa", "uzun", "topuz", "kel"] as const).map((t) => <button key={t} className={g.sacTipi === t ? "aktif" : ""} onClick={() => setG({ sacTipi: t })}>{{ kisa: "Kısa", uzun: "Uzun", topuz: "Topuz", kel: "Kel" }[t]}</button>)}</div>
            </div>
            <div className="alan"><span>Üst</span>{renkler(USTLER, g.ust, (c) => setG({ ust: c }))}</div>
            <div className="alan"><span>Alt</span>{renkler(ALTLAR, g.alt, (c) => setG({ alt: c }))}</div>
            <button className="ana" onClick={() => setAdim(1)}>Devam</button>
          </section>
        )}
        {adim === 1 && (
          <section className="kart">
            <h2>Ne kadar birikimin var?</h2>
            <div className="liste">
              {(Object.keys(MAHALLE.modlar) as Mod[]).map((m) => (
                <button key={m} className={m === mod ? "sec satir aktif" : "sec satir"} onClick={() => setMod(m)}>
                  <b>{MAHALLE.modlar[m].ad}: {tl(MAHALLE.modlar[m].sermaye)}</b>
                  <span>{{ zor: "Gerçekçi küçük esnaf. Krediye ihtiyacın olacak.", normal: "Varsayılan.", rahat: "Öğrenmek için rahat başlangıç." }[m]}</span>
                </button>
              ))}
            </div>
            <div className="satirbtn"><button className="bag" onClick={() => setAdim(0)}>← Geri</button><button className="ana" onClick={() => setAdim(2)}>Devam</button></div>
          </section>
        )}
        {adim === 2 && (
          <section className="kart">
            <h2>Ne iş yapacaksın?</h2>
            <div className="liste">
              {(Object.keys(ISLER) as IsTuruId[]).map((x) => {
                const en = Math.min(...Object.values(ISLER[x].paketler).map((p) => p.maliyet));
                return (
                  <button key={x} className={x === isTuru ? "sec satir aktif" : "sec satir"} onClick={() => { setIsTuru(x); setPaket("standart"); }}>
                    <b>{ISLER[x].ad}</b>
                    <span>{ISLER[x].aciklama}</span>
                    <small className="soluk">Kurulum {tl(en)}'den başlar · {ISLER[x].rakipler.length} rakip</small>
                  </button>
                );
              })}
            </div>
            <div className="satirbtn"><button className="bag" onClick={() => setAdim(1)}>← Geri</button><button className="ana" onClick={() => setAdim(3)}>Devam</button></div>
          </section>
        )}
        {adim === 3 && (
          <section className="kart">
            <h2>Dükkânını seç</h2>
            <p className="soluk">Sokaktaki kırmızı “KİRALIK” tabelalı dükkânlara dokun ya da listeden seç.</p>
            <div className="liste">
              {MAHALLE.dukkanlar.map((d) => (
                <button key={d.id} className={d.id === secili ? "sec satir aktif" : "sec satir"} onClick={() => setSecili(d.id)}>
                  <b>{d.ad}</b>
                  <span>Net kira {tl(d.netKira)} · stopajla {tl(d.netKira / (1 - K.kiraStopaji))} · yaya {"●".repeat(Math.round(d.konum * 4) + 1)}</span>
                </button>
              ))}
            </div>
            <div className="satirbtn"><button className="bag" onClick={() => setAdim(2)}>← Geri</button><button className="ana" onClick={() => setAdim(4)}>Devam</button></div>
          </section>
        )}
        {adim === 4 && (
          <>
            <section className="kart">
              <label className="alan">{T.ad} adı<input value={p.kafeAdi} maxLength={20} onChange={(e) => setP({ ...p, kafeAdi: e.target.value })} placeholder={{ kafe: "Örn. Kahve Durağı", firin: "Örn. Taş Fırın", berber: "Örn. Usta Berber", bakkal: "Örn. Güven Market", bufe: "Örn. Durak Büfe" }[isTuru]} /></label>
              <h2>Tadilat ve demirbaş</h2>
              <div className="secenekler">
                {(Object.keys(T.paketler) as PaketId[]).map((x) => (
                  <button key={x} className={x === paket ? "sec aktif" : "sec"} onClick={() => setPaket(x)}>
                    <b>{T.paketler[x].ad}</b><span>{tl(T.paketler[x].maliyet)}</span>
                    <small>{T.paketler[x].sandalye} {T.yerAdi}</small>
                  </button>
                ))}
              </div>
              <h2 style={{ marginTop: 14 }}>Şirket türü</h2>
              <div className="secenekler iki">
                <button className={sirket === "sahis" ? "sec aktif" : "sec"} onClick={() => setSirket("sahis")}><b>Şahıs şirketi</b><span>Kuruluş ucuz, gelir vergisi %15-40</span></button>
                <button className={sirket === "limited" ? "sec aktif" : "sec"} onClick={() => setSirket("limited")}><b>Limited</b><span>+{tl(K.limited.kurulusMasrafi)} kuruluş, kurumlar vergisi %25, kâr payında %15 stopaj</span></button>
              </div>
              <h2 style={{ marginTop: 14 }}>Personel</h2>
              <Sayac ad={`${T.personel.cirak} (${tl(isverenMaliyeti(K.asgariUcret.brut, K))}/ay)`} deger={cirak} set={setCirak} />
              <Sayac ad={`${T.personel.deneyimli} (${tl(isverenMaliyeti(K.asgariUcret.brut * 1.3, K))}/ay)`} deger={deneyimli} set={setDeneyimli} />
            </section>
            <section className="kart">
              <Tablo satirlar={[
                ["Birikimin", tl(sermaye)],
                [`Depozito (${D.giderler.depozitoKira} kira)`, "−" + tl(kur.depozito)],
                ["Ruhsat ve harçlar", "−" + tl(kur.ruhsat)],
                ["Tadilat ve demirbaş", "−" + tl(kur.tadilat)],
                ...(kur.sirket ? [["Limited şirket kuruluşu", "−" + tl(kur.sirket)] as [string, string]] : []),
              ]} toplam={["Kepenk açarken kasanda", tl(kalan)]} negatif={kalan < 0} />
              <p className="soluk">Aylık sabit giderin kabaca {tl(kabaSabit)}. Kasandaki para bunun {kalan > 0 ? (kalan / kabaSabit).toFixed(1) : 0} katı.</p>
              <div className="satirbtn"><button className="bag" onClick={() => setAdim(3)}>← Geri</button>
                <button className="ana" disabled={kalan < 0} onClick={() => {
                  const pr = { ...p, ad: p.ad.trim() || "Esnaf", kafeAdi: p.kafeAdi.trim() || { kafe: "Kahve Durağı", firin: "Taş Fırın", berber: "Usta Berber", bakkal: "Güven Market", bufe: "Durak Büfe" }[isTuru] };
                  basla(pr, yeniOyun({ isTuru, sirketTuru: sirket, mod, dukkanId: secili, paket, personel: [...Array(cirak).fill("cirak"), ...Array(deneyimli).fill("deneyimli")] as PersonelTipi[] }));
                }}>{kalan < 0 ? "Birikimin yetmiyor" : "Kepenk aç"}</button></div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export { YERLER };
