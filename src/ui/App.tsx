import { useEffect, useMemo, useState } from "react";
import {
  AY_ADLARI, D, K, KAFE, MAHALLE, SEZON_AY, ayiKapat, kapasiteHesapla, kurulumMaliyeti, sezonOzeti, takvim,
  urunFiyatEndeksleri, yeniOyun,
} from "../engine/oyun";
import { isverenMaliyeti } from "../engine/vergi";
import type { AyRaporu, Kararlar, Mod, OyunDurumu, PaketId, PersonelTipi } from "../engine/types";

const ANAHTAR = "esnaf-sim-faz0";
export const tl = (n: number) => `${Math.round(n).toLocaleString("tr-TR")} TL`;
const yuzde = (n: number) => `%${Math.round(n * 100)}`;
const ayAdi = (ay: number) => { const t = takvim(ay); return `${AY_ADLARI[t.takvimAyi - 1]} ${t.yil}`; };

declare global { interface Window { claude?: { hot?: { data?: { oyun?: OyunDurumu }; snapshot: (f: () => unknown) => void } } } }

function yukle(): OyunDurumu | null {
  const hot = window.claude?.hot?.data?.oyun;
  if (hot) return hot;
  try { const s = localStorage.getItem(ANAHTAR); return s ? JSON.parse(s) : null; } catch { return null; }
}

export function App() {
  const [oyun, setOyun] = useState<OyunDurumu | null>(yukle);
  useEffect(() => {
    window.claude?.hot?.snapshot(() => ({ oyun }));
    try { oyun ? localStorage.setItem(ANAHTAR, JSON.stringify(oyun)) : localStorage.removeItem(ANAHTAR); } catch { /* depolama yok */ }
  }, [oyun]);
  return (
    <div className="kap">
      <header className="ust">
        <div>
          <b>Esnaf Simülasyonu</b> <span className="rozet">Faz 0 · prototip</span>
        </div>
        {oyun && <button className="bag" onClick={() => confirmYeni() && setOyun(null)}>Yeni oyun</button>}
      </header>
      {oyun ? <Oyun s={oyun} set={setOyun} /> : <Kurulum basla={setOyun} />}
      <footer className="yasal">
        Bu bir eğitim simülasyonudur; mali müşavirlik, hukuk veya yatırım tavsiyesi değildir. Maliyetler 2026 Türkiye
        değerlerine yakındır, müşteri talebi ise bir modeldir ve gerçek bir işin tutup tutmayacağını tahmin etmez.
      </footer>
    </div>
  );
}
// Sayfa iframe içinde olabileceği için tarayıcı onay penceresi kullanılmaz; ikinci tıkta sıfırlanır.
let sonTik = 0;
function confirmYeni() { const t = Date.now(); const ok = t - sonTik < 2500; sonTik = t; if (!ok) alertKisa("Yeni oyun için tekrar tıkla"); return ok; }
function alertKisa(m: string) {
  const el = document.createElement("div"); el.className = "toast"; el.textContent = m; document.body.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

// ---------------- Kurulum ----------------

function Kurulum({ basla }: { basla: (s: OyunDurumu) => void }) {
  const [mod, setMod] = useState<Mod>("normal");
  const [dukkan, setDukkan] = useState("kose");
  const [paket, setPaket] = useState<PaketId>("standart");
  const [cirak, setCirak] = useState(1);
  const [deneyimli, setDeneyimli] = useState(0);
  const kur = kurulumMaliyeti(dukkan, paket);
  const sermaye = MAHALLE.modlar[mod].sermaye;
  const kalan = sermaye - kur.toplam;
  const dk = MAHALLE.dukkanlar.find((d) => d.id === dukkan)!;
  const personelAylik = cirak * isverenMaliyeti(K.asgariUcret.brut * D.personel.cirak.maasCarpani, K) + deneyimli * isverenMaliyeti(K.asgariUcret.brut * D.personel.deneyimli.maasCarpani, K);
  const kabaSabit = dk.netKira / (1 - K.kiraStopaji) + personelAylik + K.asgariUcret.brut * K.bagkur.oran + 30000;
  return (
    <main>
      <section className="kart">
        <h1>Bahçelievler'de bir kafe aç</h1>
        <p className="soluk">Ocak 2026. Elinde birikimin var, 36 ay (3 yıl) boyunca kafeni işleteceksin. Her ay kararlarını ver,
          “Ayı kapat” de, ay sonu raporunu oku. Kira, maaş, SGK, Bağ-Kur, KDV ve gelir vergisi 2026 kurallarıyla kesilir.</p>
      </section>

      <section className="kart">
        <h2>1. Birikimin (zorluk)</h2>
        <div className="secenekler">
          {(Object.keys(MAHALLE.modlar) as Mod[]).map((m) => (
            <button key={m} className={m === mod ? "sec aktif" : "sec"} onClick={() => setMod(m)}>
              <b>{MAHALLE.modlar[m].ad}</b><span>{tl(MAHALLE.modlar[m].sermaye)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="kart">
        <h2>2. Dükkân</h2>
        <div className="liste">
          {MAHALLE.dukkanlar.map((d) => (
            <button key={d.id} className={d.id === dukkan ? "sec satir aktif" : "sec satir"} onClick={() => setDukkan(d.id)}>
              <b>{d.ad}</b>
              <span>Net kira {tl(d.netKira)} · stopajla {tl(d.netKira / (1 - K.kiraStopaji))} · yaya {"●".repeat(Math.round(d.konum * 4) + 1)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="kart">
        <h2>3. Tadilat ve demirbaş</h2>
        <div className="secenekler">
          {(Object.keys(KAFE.paketler) as PaketId[]).map((p) => (
            <button key={p} className={p === paket ? "sec aktif" : "sec"} onClick={() => setPaket(p)}>
              <b>{KAFE.paketler[p].ad}</b><span>{tl(KAFE.paketler[p].maliyet)}</span>
              <small>{KAFE.paketler[p].sandalye} sandalye · dekor {yuzde(KAFE.paketler[p].dekor)}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="kart">
        <h2>4. Personel</h2>
        <p className="soluk">Sen de tezgâhtasın (ayda ~195 saat). Kafe günde 12 saat açıksa ayda 360 saat eder, yani en az bir yardımcı gerekir.</p>
        <Sayac ad={`Çırak barista (asgari ücret, işverene ${tl(isverenMaliyeti(K.asgariUcret.brut, K))}/ay)`} deger={cirak} set={setCirak} />
        <Sayac ad={`Deneyimli barista (asgari × 1,3, işverene ${tl(isverenMaliyeti(K.asgariUcret.brut * 1.3, K))}/ay)`} deger={deneyimli} set={setDeneyimli} />
      </section>

      <section className="kart">
        <h2>Açılış hesabı</h2>
        <Tablo satirlar={[
          ["Birikimin", tl(sermaye)],
          [`Depozito (${D.giderler.depozitoKira} kira)`, "−" + tl(kur.depozito)],
          ["Ruhsat ve harçlar", "−" + tl(kur.ruhsat)],
          ["Tadilat ve demirbaş (KDV dahil)", "−" + tl(kur.tadilat)],
        ]} toplam={["Kepenk açarken kasanda", tl(kalan)]} negatif={kalan < 0} />
        <p className="soluk">Kabaca aylık sabit giderin (kira, personel, Bağ-Kur, faturalar): <b>{tl(kabaSabit)}</b>. Kasandaki para bunun {kalan > 0 ? (kalan / kabaSabit).toFixed(1) : 0} katı.
          İlk aylarda müşteri az olur; tampon bırak. Gerekirse oyunda kredi çekebilirsin.</p>
        <button className="ana" disabled={kalan < 0}
          onClick={() => basla(yeniOyun({ mod, dukkanId: dukkan, paket, personel: [...Array(cirak).fill("cirak"), ...Array(deneyimli).fill("deneyimli")] as PersonelTipi[] }))}>
          {kalan < 0 ? "Birikimin yetmiyor" : "Kepenk aç"}
        </button>
      </section>
    </main>
  );
}

function Sayac({ ad, deger, set }: { ad: string; deger: number; set: (n: number) => void }) {
  return (
    <div className="sayac">
      <span>{ad}</span>
      <div><button onClick={() => set(Math.max(0, deger - 1))}>−</button><b>{deger}</b><button onClick={() => set(Math.min(4, deger + 1))}>+</button></div>
    </div>
  );
}

function Tablo({ satirlar, toplam, negatif }: { satirlar: [string, string][]; toplam?: [string, string]; negatif?: boolean }) {
  return (
    <table className="tablo"><tbody>
      {satirlar.map(([a, b]) => <tr key={a}><td>{a}</td><td>{b}</td></tr>)}
      {toplam && <tr className="toplam"><td>{toplam[0]}</td><td className={negatif ? "kirmizi" : ""}>{toplam[1]}</td></tr>}
    </tbody></table>
  );
}

// ---------------- Oyun ----------------

type Sekme = "dukkan" | "rapor" | "gecmis";

function Oyun({ s, set }: { s: OyunDurumu; set: (s: OyunDurumu) => void }) {
  const [sekme, setSekme] = useState<Sekme>(s.raporlar.length ? "rapor" : "dukkan");
  const [k, setK] = useState<Kararlar>(() => ({ ...s.kararlar, isAl: [], isCikar: [], maasDegistir: {} }));
  const [secAy, setSecAy] = useState<number | null>(null);
  const kapat = () => {
    const yeni = ayiKapat(s, k);
    set(yeni);
    setK({ ...yeni.kararlar });
    setSecAy(null);
    setSekme("rapor");
    window.scrollTo(0, 0);
  };
  const rapor = secAy ? s.raporlar[secAy - 1] : s.raporlar.at(-1);
  return (
    <>
      <Durum s={s} />
      {s.bitti && <SezonSonu s={s} />}
      <main>
        {sekme === "dukkan" && !s.bitti && <Kararlar s={s} k={k} setK={setK} kapat={kapat} />}
        {sekme === "dukkan" && s.bitti && <section className="kart"><p>Sezon bitti. Yeni bir oyun başlatabilirsin.</p></section>}
        {sekme === "rapor" && (rapor ? <Rapor r={rapor} s={s} /> : <section className="kart"><p>Henüz rapor yok. Kararlarını verip ilk ayı kapat.</p></section>)}
        {sekme === "gecmis" && <Gecmis s={s} sec={(a) => { setSecAy(a); setSekme("rapor"); }} />}
      </main>
      <nav className="alt">
        <button className={sekme === "dukkan" ? "aktif" : ""} onClick={() => setSekme("dukkan")}>Kararlar</button>
        <button className={sekme === "rapor" ? "aktif" : ""} onClick={() => { setSecAy(null); setSekme("rapor"); }}>Ay raporu</button>
        <button className={sekme === "gecmis" ? "aktif" : ""} onClick={() => setSekme("gecmis")}>Geçmiş</button>
      </nav>
    </>
  );
}

function Durum({ s }: { s: OyunDurumu }) {
  const dk = MAHALLE.dukkanlar.find((d) => d.id === s.dukkanId)!;
  const borc = s.krediler.reduce((a, kr) => a + kr.kalanAnapara, 0);
  return (
    <div className="durum">
      <div><small>Tarih</small><b>{s.ay < SEZON_AY ? ayAdi(s.ay + 1) : "Sezon bitti"}</b><small>{s.ay}/{SEZON_AY} ay</small></div>
      <div><small>Nakit</small><b className={s.kmh > 0 ? "kirmizi" : ""}>{s.kmh > 0 ? "−" + tl(s.kmh) : tl(s.nakit)}</b><small>{s.kmh > 0 ? "ek hesap" : borc > 0 ? `kredi borcu ${tl(borc)}` : dk.ad.split(",")[0]}</small></div>
    </div>
  );
}

function Kararlar({ s, k, setK, kapat }: { s: OyunDurumu; k: Kararlar; setK: (k: Kararlar) => void; kapat: () => void }) {
  const fs = s.fiyatSeviyesi;
  const fe = urunFiyatEndeksleri(k.fiyatlar, fs);
  const kap = useMemo(() => {
    const tmp = { ...s, personel: [...s.personel.filter((p) => !(k.isCikar ?? []).includes(p.id)), ...(k.isAl ?? []).map((t, i) => ({ id: -i - 1, ad: "", tip: t, brutMaas: 0, beceri: 0, baslangicAyi: 0 }))] };
    return kapasiteHesapla(tmp, k.acikSaat);
  }, [s, k]);
  const son = s.raporlar.at(-1);
  const up = (p: Partial<Kararlar>) => setK({ ...k, ...p });
  const enfGuncelle = () => {
    const f: Record<string, number> = {};
    for (const u of KAFE.urunler) f[u.id] = Math.round(((k.fiyatlar[u.id] ?? u.refFiyat) * (1 + s.aylikEnflasyon)) / 5) * 5;
    up({ fiyatlar: f });
  };
  return (
    <>
      <section className="kart">
        <h2>Fiyatlar <small className="soluk">(KDV dahil)</small></h2>
        <p className="soluk">Aylık enflasyon {yuzde(s.aylikEnflasyon)}. Mahallede ortalama fiyatlar her ay yükselir; senin fiyatın sabit kalırsa marjın erir.</p>
        {KAFE.urunler.map((u) => {
          const ref = u.refFiyat * fs;
          const e = fe.urun[u.id];
          return (
            <div className="fiyat" key={u.id}>
              <label>{u.ad}<small>mahalle ort. ~{tl(ref)} · maliyet ~{tl(u.maliyet * fs * s.toptanCarpani)}</small></label>
              <input type="number" inputMode="numeric" min={0} value={k.fiyatlar[u.id]}
                onChange={(ev) => up({ fiyatlar: { ...k.fiyatlar, [u.id]: Number(ev.target.value) } })} />
              <span className={e > 1.15 ? "turuncu" : e < 0.88 ? "turuncu" : "soluk"}>{e >= 1 ? "+" : ""}{Math.round((e - 1) * 100)}%</span>
            </div>
          );
        })}
        <button className="bag" onClick={enfGuncelle}>Hepsine enflasyon kadar zam yap (+{yuzde(s.aylikEnflasyon)})</button>
      </section>

      <section className="kart">
        <h2>İşletme</h2>
        <div className="alan">
          <label>Stok seviyesi</label>
          <div className="segment">
            {(["az", "normal", "bol"] as const).map((x) => (
              <button key={x} className={k.stok === x ? "aktif" : ""} onClick={() => up({ stok: x })}>{x}</button>
            ))}
          </div>
          <small className="soluk">Fire {yuzde(D.stok[k.stok].fire)} · ürün bitince kaçan müşteri {yuzde(D.stok[k.stok].kayipTalep)}</small>
        </div>
        <div className="alan">
          <label>Günlük açık saat: <b>{k.acikSaat} saat</b></label>
          <input type="range" min={8} max={16} value={k.acikSaat} onChange={(e) => up({ acikSaat: Number(e.target.value) })} />
          <small className={kap.karsilama < 1 ? "kirmizi" : "soluk"}>
            {kap.karsilama < 1 ? `Personel saatleri yetmiyor, dükkân fiilen ${yuzde(kap.karsilama)} açık kalabilir. ` : ""}
            Aylık kapasite ~{kap.kapasite.toLocaleString("tr-TR")} müşteri{son ? ` · geçen ay ${son.musteri.toLocaleString("tr-TR")} müşteri geldi` : ""}
          </small>
        </div>
        <div className="alan">
          <label>Pazarlama bütçesi (aylık, KDV dahil)</label>
          <input type="number" inputMode="numeric" min={0} step={1000} value={k.pazarlama} onChange={(e) => up({ pazarlama: Number(e.target.value) })} />
          <small className="soluk">Etkisi azalarak artar: ilk 20-30 bin TL en verimli kısım.</small>
        </div>
      </section>

      <section className="kart">
        <h2>Personel</h2>
        {s.personel.length === 0 && <p className="soluk">Şu an tek başınasın.</p>}
        {s.personel.map((p) => {
          const cik = (k.isCikar ?? []).includes(p.id);
          const maas = k.maasDegistir?.[p.id] ?? p.brutMaas;
          return (
            <div className={cik ? "personel cik" : "personel"} key={p.id}>
              <div><b>{p.ad}</b><small>beceri {yuzde(p.beceri)} · {s.ay + 1 - p.baslangicAyi > 0 ? `${s.ay + 1 - p.baslangicAyi} aydır çalışıyor` : "yeni"}</small></div>
              <label>Brüt maaş<input type="number" value={Math.round(maas)} step={500} min={Math.round(s.asgariBrut)}
                onChange={(e) => up({ maasDegistir: { ...k.maasDegistir, [p.id]: Number(e.target.value) } })} /></label>
              <button className="bag" onClick={() => up({ isCikar: cik ? k.isCikar!.filter((x) => x !== p.id) : [...(k.isCikar ?? []), p.id] })}>
                {cik ? "Vazgeç" : "Çıkar"}
              </button>
            </div>
          );
        })}
        {(k.isAl ?? []).length > 0 && <p>Bu ay işe alınacak: {(k.isAl ?? []).map((t) => D.personel[t].ad).join(", ")} <button className="bag" onClick={() => up({ isAl: [] })}>temizle</button></p>}
        <div className="satirbtn">
          <button className="ikincil" onClick={() => up({ isAl: [...(k.isAl ?? []), "cirak"] })}>+ Çırak al ({tl(s.asgariBrut)} brüt)</button>
          <button className="ikincil" onClick={() => up({ isAl: [...(k.isAl ?? []), "deneyimli"] })}>+ Deneyimli al ({tl(s.asgariBrut * 1.3)} brüt)</button>
        </div>
        <small className="soluk">Piyasa maaşının altında ödenen çalışan istifaya meyillidir. Çıkarırken kıdem ve ihbar tazminatı ödenir.</small>
      </section>

      <section className="kart">
        <h2>Yatırım ve finansman</h2>
        <div className="alan">
          <label>Banka kredisi çek (12 ay vadeli, aylık faiz %{(D.faiz.krediAylik * 100).toFixed(1)})</label>
          <input type="number" inputMode="numeric" min={0} step={10000} value={k.krediCek ?? 0} onChange={(e) => up({ krediCek: Number(e.target.value) })} />
        </div>
        {s.dekor < s.dekorTaban - 0.02 && <label className="kutu"><input type="checkbox" checked={!!k.tadilatYenile} onChange={(e) => up({ tadilatYenile: e.target.checked })} />
          Tadilat yenile ({tl(KAFE.paketler[s.paket].maliyet * KAFE.yenilemeOrani * fs)}) · dekor şu an {yuzde(s.dekor)}, yeni hali {yuzde(s.dekorTaban)}</label>}
        {!s.ekipman && <label className="kutu"><input type="checkbox" checked={!!k.ekipmanAl} onChange={(e) => up({ ekipmanAl: e.target.checked })} />
          {KAFE.ekipman.ad} al ({tl(KAFE.ekipman.maliyet * fs)}) · kalite +{yuzde(KAFE.ekipman.kaliteArtisi)}</label>}
      </section>

      <button className="ana yapiskan" onClick={kapat}>{ayAdi(s.ay + 1)} ayını kapat →</button>
    </>
  );
}

// ---------------- Rapor ----------------

function Rapor({ r, s }: { r: AyRaporu; s: OyunDurumu }) {
  const [acik, setAcik] = useState<string | null>(null);
  const maks = Math.max(r.ciroKdvDahil, ...r.giderler.map((g) => g.tutar), 1);
  const giderler = [...r.giderler].sort((a, b) => b.tutar - a.tutar);
  return (
    <>
      <section className="kart">
        <small className="soluk">{ayAdi(r.ay)} raporu · {r.ay}. ay</small>
        <h1 className={r.nakitAkisi >= 0 ? "" : "kirmizi"}>{r.ozet}</h1>
        <div className="ipucu"><b>İpucu:</b> {r.ipucu}</div>
      </section>

      {r.olaylar.length > 0 && (
        <section className="kart">
          <h2>Bu ay olanlar</h2>
          {r.olaylar.map((o, i) => (
            <div key={i} className={"olay " + o.tur}><b>{o.baslik}</b><p>{o.metin}</p></div>
          ))}
        </section>
      )}

      <section className="kart">
        <h2>Kasaya giren ve çıkan</h2>
        <div className="bar-satir">
          <span>Ciro (KDV dahil)</span>
          <div className="bar"><i className="gelir" style={{ width: `${(r.ciroKdvDahil / maks) * 100}%` }} /></div>
          <b>{tl(r.ciroKdvDahil)}</b>
        </div>
        {giderler.map((g) => (
          <div key={g.anahtar}>
            <button className="bar-satir tik" onClick={() => setAcik(acik === g.anahtar ? null : g.anahtar)} title={g.aciklama}>
              <span>{g.ad} <u>bu ne?</u></span>
              <div className="bar"><i className="gider" style={{ width: `${(g.tutar / maks) * 100}%` }} /></div>
              <b>−{tl(g.tutar)}</b>
            </button>
            {acik === g.anahtar && <p className="aciklama">{g.aciklama}</p>}
          </div>
        ))}
        <div className="bar-satir toplam">
          <span>Net nakit akışı</span><div />
          <b className={r.nakitAkisi >= 0 ? "yesil" : "kirmizi"}>{r.nakitAkisi >= 0 ? "+" : "−"}{tl(Math.abs(r.nakitAkisi))}</b>
        </div>
        <p className="soluk">Vergi açısından bu ayın kârı (KDV hariç, amortisman düşülmüş): <b>{tl(r.muhasebeKari)}</b>. Gelir vergisi bunun yıllık toplamından Aralık'ta hesaplanır.</p>
      </section>

      <section className="kart">
        <h2>Dükkânın nabzı</h2>
        <div className="izgara">
          <Metrik ad="Müşteri" deger={r.musteri.toLocaleString("tr-TR")} alt={`kapasite ${r.kapasite.toLocaleString("tr-TR")}`} />
          <Metrik ad="Ortalama fiş" deger={tl(r.ortalamaFis)} />
          <Metrik ad="Pazar payı" deger={yuzde(r.pazarPayi)} alt={`mahalledeki ${r.potansiyelMusteri.toLocaleString("tr-TR")} kafe ziyaretinden`} />
          <Metrik ad="Kapıdan dönen" deger={(r.kayipMusteriKapasite + r.kayipMusteriStok).toLocaleString("tr-TR")} alt={`kapasite ${r.kayipMusteriKapasite} · stok ${r.kayipMusteriStok}`} />
          <Metrik ad="Kalite" deger={yuzde(r.kalite)} />
          <Metrik ad="Memnuniyet" deger={yuzde(r.memnuniyet)} />
          <Metrik ad="Bilinirlik" deger={yuzde(r.bilinirlik)} />
          <Metrik ad="Fiyat seviyen" deger={`${r.fiyatEndeksi >= 1 ? "+" : ""}${Math.round((r.fiyatEndeksi - 1) * 100)}%`} alt="mahalle ortalamasına göre" />
        </div>
        <Tablo satirlar={[
          ["Kasadaki nakit", tl(r.nakit)],
          ...(r.kmh > 0 ? [["Ek hesap (KMH) borcu", "−" + tl(r.kmh)] as [string, string]] : []),
          ...(r.krediBorcu > 0 ? [["Kalan kredi anaparası", tl(r.krediBorcu)] as [string, string]] : []),
          ...(r.odenecekVergi > 0 ? [["Ödenecek gelir vergisi", tl(r.odenecekVergi)] as [string, string]] : []),
          ["Devreden KDV", tl(s.ay === r.ay ? s.devredenKdv : 0)],
        ]} />
      </section>
    </>
  );
}

function Metrik({ ad, deger, alt }: { ad: string; deger: string; alt?: string }) {
  return <div className="metrik"><small>{ad}</small><b>{deger}</b>{alt && <small className="soluk">{alt}</small>}</div>;
}

// ---------------- Geçmiş ----------------

function Gecmis({ s, sec }: { s: OyunDurumu; sec: (ay: number) => void }) {
  const rs = s.raporlar;
  const [hover, setHover] = useState<number | null>(null);
  if (!rs.length) return <section className="kart"><p>Henüz geçmiş yok.</p></section>;
  const W = 340, H = 160, P = 4;
  const maks = Math.max(...rs.map((r) => Math.abs(r.nakitAkisi)), 1);
  const bw = (W - P * 2) / Math.max(rs.length, 12);
  const y0 = H / 2;
  const h = hover != null ? rs[hover] : null;
  return (
    <>
      <section className="kart">
        <h2>Aylık nakit akışı</h2>
        <div className="grafik-ust">{h ? <>{ayAdi(h.ay)}: <b className={h.nakitAkisi >= 0 ? "yesil" : "kirmizi"}>{h.nakitAkisi >= 0 ? "+" : "−"}{tl(Math.abs(h.nakitAkisi))}</b> · nakit {tl(h.nakit - h.kmh)}</> : <span className="soluk">Bir aya dokun, ayrıntısını gör.</span>}</div>
        <svg viewBox={`0 0 ${W} ${H}`} className="grafik" onMouseLeave={() => setHover(null)} role="img" aria-label="Aylık nakit akışı grafiği">
          <line x1={0} x2={W} y1={y0} y2={y0} className="eksen" />
          {rs.map((r, i) => {
            const v = (Math.abs(r.nakitAkisi) / maks) * (H / 2 - 6);
            const x = P + i * bw;
            return (
              <g key={r.ay} onMouseEnter={() => setHover(i)} onClick={() => sec(r.ay)} style={{ cursor: "pointer" }}>
                <rect x={x} y={0} width={bw} height={H} fill="transparent" />
                <rect x={x + 1} width={Math.max(1, bw - 2)} rx={2}
                  y={r.nakitAkisi >= 0 ? y0 - v : y0} height={Math.max(1, v)}
                  className={(r.nakitAkisi >= 0 ? "g-arti" : "g-eksi") + (hover === i ? " vurgu" : "")} />
              </g>
            );
          })}
        </svg>
        <div className="eksen-yazi"><span>{ayAdi(1)}</span><span>{ayAdi(Math.max(rs.length, 12))}</span></div>
      </section>
      <section className="kart">
        <h2>Ay ay</h2>
        <table className="tablo kucuk">
          <thead><tr><th>Ay</th><th>Müşteri</th><th>Ciro</th><th>Akış</th><th>Nakit</th></tr></thead>
          <tbody>
            {[...rs].reverse().map((r) => (
              <tr key={r.ay} onClick={() => sec(r.ay)} className="tik">
                <td>{ayAdi(r.ay)}</td><td>{r.musteri.toLocaleString("tr-TR")}</td><td>{tl(r.ciroKdvDahil)}</td>
                <td className={r.nakitAkisi >= 0 ? "yesil" : "kirmizi"}>{tl(r.nakitAkisi)}</td><td>{tl(r.nakit - r.kmh)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

function SezonSonu({ s }: { s: OyunDurumu }) {
  const o = sezonOzeti(s);
  return (
    <section className="kart sonuc">
      <small className="soluk">{o.iflas ? "Kepenk kapandı" : "Sezon bitti"} · {o.ay} ay</small>
      <h1>{o.gerceklik}</h1>
      <Tablo satirlar={[
        ["Başlangıç birikimi", tl(s.baslangicSermaye)],
        ["Sezon sonu net varlık (nakit + depozito − borçlar − ödenecek vergi)", tl(o.netVarlik)],
        ["Toplam kazanç", tl(o.kazanc)],
        ["Aylık ortalama kazanç (sen maaş almadın)", tl(o.aylikKazanc)],
        ["Ödenen gelir vergisi", tl(o.odenenGelirVergisi)],
        ["En sıkışık an (nakit)", tl(o.enDusukNakit)],
      ]} />
      <p className="soluk">Esnaf Karnesi ve paylaşım kartı Faz 1'de gelecek. Bu bir simülasyondur, gerçek talebi tahmin etmez.</p>
    </section>
  );
}
