import { D, K, krediOrani, loncaBorcLimiti } from "../engine/oyun";
import type { Kararlar, OyunDurumu } from "../engine/types";
import { CEPHE_RENK, TABELA_RENK, TENTE_RENK, type DukkanGorunum } from "../dunya/dunya";
import { Metrik, Tablo, ayAdi, tl } from "./paneller";

export const VARSAYILAN_GORUNUM: DukkanGorunum = { tabela: TABELA_RENK[0], tente: TENTE_RENK[0], cephe: CEPHE_RENK[0], susleme: "sade" };

function itibarYazi(i: number) {
  return i >= 80 ? "Sözü senettir" : i >= 60 ? "Güvenilir esnaf" : i >= 40 ? "Yeni yeni tanınıyor" : i >= 20 ? "Adı biraz lekeli" : "Kimse veresiye vermiyor";
}

export function DukkanPaneli({ s, k, setK, gorunum, setGorunum }: {
  s: OyunDurumu; k: Kararlar; setK: (k: Kararlar) => void; gorunum: DukkanGorunum; setGorunum: (g: DukkanGorunum) => void;
}) {
  const limited = s.sirketTuru === "limited";
  const itibar = s.itibar ?? 50;
  const up = (p: Partial<Kararlar>) => setK({ ...k, ...p });
  const renkler = (liste: string[], deger: string, f: (c: string) => void) => (
    <div className="renkler">{liste.map((c) => <button key={c} aria-label={c} className={c === deger ? "aktif" : ""} style={{ background: c }} onClick={() => f(c)} />)}</div>
  );
  return (
    <>
      <section className="kart">
        <h2>İtibarın</h2>
        <div className="itibar"><div style={{ width: `${itibar}%` }} /></div>
        <p><b>{Math.round(itibar)}/100</b> · {itibarYazi(itibar)}</p>
        <p className="soluk">Borcunu zamanında ödemek, çalışanına hakkını vermek ve müşteriyi memnun etmek itibarını artırır. Ek hesaba düşmek, istifalar ve sandık borcunu aksatmak düşürür.
          Bugün banka sana aylık %{(krediOrani(itibar) * 100).toFixed(2)} faizle kredi verir.</p>
      </section>

      <section className="kart">
        <h2>Şirketin</h2>
        <Tablo satirlar={[
          ["Şirket türü", limited ? "Limited şirket" : s.sirketTuruGelecek === "limited" ? "Şahıs (Ocak'ta limitede geçiyor)" : "Şahıs şirketi"],
          ["Kâr üzerindeki vergi", limited ? `Kurumlar vergisi %${K.limited.kurumlarVergisi * 100}, Nisan'da` : "Gelir vergisi %15-40, Mart ve Temmuz"],
          ["Kendine çektiğin (net)", tl(s.sahibeCekilenNet ?? 0)],
          ...(limited ? [["Ödenen kâr payı stopajı", tl(s.odenenKarPayiStopaji ?? 0)] as [string, string]] : []),
        ]} />
        <div className="alan">
          <label>Bu ay kendine para çek {limited && <small className="soluk">(%{K.limited.karPayiStopaji * 100} kâr payı stopajı kesilir)</small>}</label>
          <input type="number" inputMode="numeric" min={0} step={5000} value={k.sahibeCek ?? 0} onChange={(e) => up({ sahibeCek: Number(e.target.value) })} />
          <small className="soluk">Gerçek hayatta esnaf geçimini dükkândan çeker. Çektiğin para sezon sonunda kazancına sayılır, ama kasadaki nakdi azaltır.</small>
        </div>
        {!limited && s.sirketTuruGelecek !== "limited" && (
          <label className="kutu"><input type="checkbox" checked={!!k.limitedeGec} onChange={(e) => up({ limitedeGec: e.target.checked })} />
            <span>Limited şirkete dönüş ({tl(K.limited.donusumMasrafi * s.fiyatSeviyesi)}). Ocak'tan geçerli olur. Yıllık kârın 1 milyon TL'yi aşıyorsa genelde avantajlıdır; altında şahıs daha az vergi öder. Mali müşavir aylığı {tl(K.limited.muhasebe)}'ye çıkar.</span></label>
        )}
      </section>

      <section className="kart">
        <h2>Dükkânının görünümü</h2>
        <p className="soluk">Sadece görünüş; müşteri sayısını etkilemez. Sokakta hemen değişir.</p>
        <div className="alan"><span>Tabela</span>{renkler(TABELA_RENK, gorunum.tabela, (c) => setGorunum({ ...gorunum, tabela: c }))}</div>
        <div className="alan"><span>Tente</span>{renkler(TENTE_RENK, gorunum.tente, (c) => setGorunum({ ...gorunum, tente: c }))}</div>
        <div className="alan"><span>Cephe</span>{renkler(CEPHE_RENK, gorunum.cephe, (c) => setGorunum({ ...gorunum, cephe: c }))}</div>
        <div className="alan"><span>Vitrin süsü</span>
          <div className="segment">{(["sade", "cicek", "isik"] as const).map((x) => <button key={x} className={gorunum.susleme === x ? "aktif" : ""} onClick={() => setGorunum({ ...gorunum, susleme: x })}>{{ sade: "Sade", cicek: "Çiçek", isik: "Işık zinciri" }[x]}</button>)}</div>
        </div>
      </section>
    </>
  );
}

export function LoncaPaneli({ s, k, setK }: { s: OyunDurumu; k: Kararlar; setK: (k: Kararlar) => void }) {
  const l = s.lonca;
  const up = (p: Partial<Kararlar>) => setK({ ...k, ...p });
  const aidat = D.lonca.aidat * s.fiyatSeviyesi;
  const limit = loncaBorcLimiti(s);
  const son = s.raporlar.at(-1);
  if (!l?.uye) {
    return (
      <section className="kart">
        <h2>{D.lonca.ad}</h2>
        <p>Mahallenin esnafı Ahilik geleneğiyle bir araya gelmiş: {D.lonca.uyeler.slice(0, 5).join(", ")} ve diğerleri.</p>
        <ul className="liste-madde">
          <li><b>Ortak alım:</b> toptancıdan birlikte alım, mal alışında %{Math.round(D.lonca.iskonto * 100)} iskonto.</li>
          <li><b>Dayanışma sandığı:</b> sıkışınca faizsiz borç, {D.lonca.borcTaksit} ayda geri ödenir.</li>
          <li><b>Ortak hedef:</b> her ay bir hedef; başarırsan rozet, itibar ve bilinirlik.</li>
          <li><b>Esnaf sohbeti:</b> mahallede olacakları önceden duyarsın.</li>
        </ul>
        <p className="soluk">Aylık aidat {tl(aidat)}. Şimdilik diğer üyeler mahallenin yapay esnafı; online sürümde gerçek oyuncular olacak.</p>
        <label className="kutu"><input type="checkbox" checked={!!k.loncayaKatil} onChange={(e) => up({ loncayaKatil: e.target.checked })} />
          <span>Bu ay loncaya katıl</span></label>
      </section>
    );
  }
  return (
    <>
      <section className="kart">
        <h2>{D.lonca.ad}</h2>
        <div className="izgara">
          <Metrik ad="Sandıktaki para" deger={tl(l.sandik)} />
          <Metrik ad="Rozetlerin" deger={"★".repeat(Math.min(l.rozet, 10)) || "henüz yok"} alt={`${l.rozet} hedef başarıldı`} />
          <Metrik ad="Üyelik" deger={`${s.ay + 1 - l.uyelikAyi} ay`} alt={`aidat ${tl(aidat)}/ay`} />
          <Metrik ad="Ortak alım" deger={`%${Math.round(D.lonca.iskonto * 100)} iskonto`} alt="mal alışında" />
        </div>
      </section>
      {l.hedef && (
        <section className="kart">
          <h2>Bu ayın ortak hedefi</h2>
          <p>{l.hedef.metin}</p>
          {son?.hedefSonuc && <p className={son.hedefSonuc.basari ? "yesil" : "soluk"}>Geçen ayki hedef: {son.hedefSonuc.basari ? "başarıldı ★" : "tutmadı"}</p>}
        </section>
      )}
      <section className="kart">
        <h2>Dayanışma sandığı</h2>
        {l.borc ? (
          <p>Sandığa {tl(l.borc.kalan)} borcun var. Kalan {l.borc.kalanTaksit} taksit, aylık {tl(l.borc.taksit)}. Taksiti aksatırsan itibarın ciddi düşer.</p>
        ) : (
          <div className="alan">
            <label>Faizsiz borç al (en fazla {tl(limit)}, itibarına göre)</label>
            <input type="number" inputMode="numeric" min={0} max={Math.floor(limit)} step={5000} value={k.loncaBorcAl ?? 0} onChange={(e) => up({ loncaBorcAl: Math.min(limit, Number(e.target.value)) })} />
          </div>
        )}
      </section>
      <section className="kart">
        <h2>Esnaf sohbeti</h2>
        {l.mesajlar.length === 0 && <p className="soluk">Henüz mesaj yok. Ay kapanınca esnaf konuşmaya başlar.</p>}
        {l.mesajlar.map((m, i) => (
          <div key={i} className="mesaj"><b>{m.kim}</b> <small className="soluk">{ayAdi(m.ay)}</small><p>{m.metin}</p></div>
        ))}
      </section>
      <section className="kart">
        <label className="kutu"><input type="checkbox" checked={!!k.loncadanAyril} disabled={!!l.borc} onChange={(e) => up({ loncadanAyril: e.target.checked })} />
          <span>Loncadan ayrıl{l.borc ? " (önce sandık borcunu kapatmalısın)" : ""}</span></label>
      </section>
    </>
  );
}

