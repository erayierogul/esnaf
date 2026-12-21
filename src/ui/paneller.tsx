import { useMemo, useState } from "react";
import {
  AY_ADLARI, D, K, fiyatYuvarla, tur, MAHALLE, SEZON_AY, ayiKapat, kapasiteHesapla, kurulumMaliyeti, sezonOzeti, takvim,
  urunFiyatEndeksleri, yeniOyun,
} from "../engine/oyun";
import { isverenMaliyeti } from "../engine/vergi";
import type { AyRaporu, Kararlar, Mod, OyunDurumu, PaketId, PersonelTipi } from "../engine/types";

export const tl = (n: number) => `${Math.round(n).toLocaleString("tr-TR")} TL`;
export const yuzde = (n: number) => `%${Math.round(n * 100)}`;
export const ayAdi = (ay: number) => { const t = takvim(ay); return `${AY_ADLARI[t.takvimAyi - 1]} ${t.yil}`; };

// ---------------- Kurulum ----------------

export function Sayac({ ad, deger, set }: { ad: string; deger: number; set: (n: number) => void }) {
  return (
    <div className="sayac">
      <span>{ad}</span>
      <div><button onClick={() => set(Math.max(0, deger - 1))}>−</button><b>{deger}</b><button onClick={() => set(Math.min(4, deger + 1))}>+</button></div>
    </div>
  );
}

export function Tablo({ satirlar, toplam, negatif }: { satirlar: [string, string][]; toplam?: [string, string]; negatif?: boolean }) {
  return (
    <table className="tablo"><tbody>
      {satirlar.map(([a, b]) => <tr key={a}><td>{a}</td><td>{b}</td></tr>)}
      {toplam && <tr className="toplam"><td>{toplam[0]}</td><td className={negatif ? "kirmizi" : ""}>{toplam[1]}</td></tr>}
    </tbody></table>
  );
}

// ---------------- Oyun ----------------

export function Kararlar({ s, k, setK }: { s: OyunDurumu; k: Kararlar; setK: (k: Kararlar) => void }) {
  const fs = s.fiyatSeviyesi;
  const T = tur(s);
  const fe = urunFiyatEndeksleri(k.fiyatlar, fs, T);
  const kap = useMemo(() => {
    const tmp = { ...s, personel: [...s.personel.filter((p) => !(k.isCikar ?? []).includes(p.id)), ...(k.isAl ?? []).map((t, i) => ({ id: -i - 1, ad: "", tip: t, brutMaas: 0, beceri: 0, baslangicAyi: 0 }))] };
    return kapasiteHesapla(tmp, k.acikSaat);
  }, [s, k]);
  const son = s.raporlar.at(-1);
  const up = (p: Partial<Kararlar>) => setK({ ...k, ...p });
  const enfGuncelle = () => {
    const f: Record<string, number> = {};
    for (const u of T.urunler) f[u.id] = fiyatYuvarla((k.fiyatlar[u.id] ?? u.refFiyat) * (1 + s.aylikEnflasyon));
    up({ fiyatlar: f });
  };
  return (
    <>
      <section className="kart">
        <h2>Fiyatlar <small className="soluk">(KDV dahil)</small></h2>
        <p className="soluk">Aylık enflasyon {yuzde(s.aylikEnflasyon)}. Mahalledeki fiyatlar her ay yükselir; senin fiyatın sabit kalırsa marjın erir.</p>
        {T.urunler.map((u) => {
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
          <small className="soluk">Fire {yuzde(T.stok[k.stok].fire)} · ürün bitince kaçan müşteri {yuzde(T.stok[k.stok].kayipTalep)}</small>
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
        {(k.isAl ?? []).length > 0 && <p>Bu ay işe alınacak: {(k.isAl ?? []).map((t) => T.personel[t]).join(", ")} <button className="bag" onClick={() => up({ isAl: [] })}>temizle</button></p>}
        <div className="satirbtn">
          <button className="ikincil" onClick={() => up({ isAl: [...(k.isAl ?? []), "cirak"] })}>+ {T.personel.cirak} ({tl(s.asgariBrut)} brüt)</button>
          <button className="ikincil" onClick={() => up({ isAl: [...(k.isAl ?? []), "deneyimli"] })}>+ {T.personel.deneyimli} ({tl(s.asgariBrut * 1.3)} brüt)</button>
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
          Tadilat yenile ({tl(T.paketler[s.paket].maliyet * T.yenilemeOrani * fs)}) · dekor şu an {yuzde(s.dekor)}, yeni hali {yuzde(s.dekorTaban)}</label>}
        {!s.ekipman && <label className="kutu"><input type="checkbox" checked={!!k.ekipmanAl} onChange={(e) => up({ ekipmanAl: e.target.checked })} />
          {T.ekipman.ad} al ({tl(T.ekipman.maliyet * fs)}) · kalite +{yuzde(T.ekipman.kaliteArtisi)}</label>}
      </section>

    </>
  );
}

// ---------------- Rapor ----------------

export function Rapor({ r, s }: { r: AyRaporu; s: OyunDurumu }) {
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
          <Metrik ad="Pazar payı" deger={yuzde(r.pazarPayi)} alt={`mahalledeki ${r.potansiyelMusteri.toLocaleString("tr-TR")} ziyaretten`} />
          <Metrik ad="Kapıdan dönen" deger={(r.kayipMusteriKapasite + r.kayipMusteriStok).toLocaleString("tr-TR")} alt={`kapasite ${r.kayipMusteriKapasite} · stok ${r.kayipMusteriStok}`} />
          <Metrik ad="Kalite" deger={yuzde(r.kalite)} />
          <Metrik ad="Memnuniyet" deger={yuzde(r.memnuniyet)} />
          <Metrik ad="Bilinirlik" deger={yuzde(r.bilinirlik)} />
          <Metrik ad="İtibar" deger={`${Math.round(r.itibar ?? 50)}/100`} />
          {r.hedefSonuc && <Metrik ad="Lonca hedefi" deger={r.hedefSonuc.basari ? "Başarıldı ★" : "Tutmadı"} alt={r.hedefSonuc.metin} />}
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

export function Metrik({ ad, deger, alt }: { ad: string; deger: string; alt?: string }) {
  return <div className="metrik"><small>{ad}</small><b>{deger}</b>{alt && <small className="soluk">{alt}</small>}</div>;
}

// ---------------- Geçmiş ----------------

export function Gecmis({ s, sec }: { s: OyunDurumu; sec: (ay: number) => void }) {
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

export function SezonSonu({ s }: { s: OyunDurumu }) {
  const o = sezonOzeti(s);
  return (
    <section className="kart sonuc">
      <small className="soluk">{o.iflas ? "Kepenk kapandı" : "Sezon bitti"} · {o.ay} ay</small>
      <h1>{o.gerceklik}</h1>
      <Tablo satirlar={[
        ["Başlangıç birikimi", tl(s.baslangicSermaye)],
        ["Sezon sonu net varlık (nakit + depozito − borçlar − ödenecek vergi)", tl(o.netVarlik)],
        ["Toplam kazanç", tl(o.kazanc)],
        ["Aylık ortalama kazanç", tl(o.aylikKazanc)],
        [o.sirketTuru === "limited" ? "Ödenen gelir/kurumlar vergisi" : "Ödenen gelir vergisi", tl(o.odenenGelirVergisi)],
        ["Kendine çektiğin (net)", tl(o.sahibeCekilen)],
        ...(o.sirketTuru === "limited" ? [["Kalan kâr dağıtılırsa stopaj", tl(o.dagitimStopaji)] as [string, string]] : []),
        ["İtibar", `${Math.round(o.itibar)}/100`],
        ["Lonca rozetleri", String(o.rozet)],
        ["En sıkışık an (nakit)", tl(o.enDusukNakit)],
      ]} />
      <p className="soluk">Esnaf Karnesi ve paylaşım kartı Faz 1'de gelecek. Bu bir simülasyondur, gerçek talebi tahmin etmez.</p>
    </section>
  );
}
