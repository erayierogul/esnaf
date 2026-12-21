/** Denge testi: farklı bot stratejileriyle 36 aylık sezonları oynatır ve özet basar. */
import { ayiKapat, sezonOzeti, varsayilanFiyatlar, yeniOyun, KAFE, type KurulumSecimi } from "../src/engine/oyun";
import type { Kararlar, OyunDurumu } from "../src/engine/types";

type Strateji = { ad: string; kurulum: Omit<KurulumSecimi, "tohum">; karar: (s: OyunDurumu) => Kararlar };
const fiyat = (s: OyunDurumu, carpan: number) => {
  const f = varsayilanFiyatlar(s.fiyatSeviyesi);
  for (const k in f) f[k] = Math.round(f[k] * carpan);
  return f;
};
const akilli = (carpan: number) => (s: OyunDurumu): Kararlar => {
  const son = s.raporlar.at(-1);
  const isAl: Kararlar["isAl"] = [];
  if (son && son.kayipMusteriKapasite > son.musteri * 0.08 && s.personel.length < 4 && s.nakit > 150000) isAl.push("cirak");
  return { fiyatlar: fiyat(s, carpan), stok: "normal", acikSaat: 12, pazarlama: s.ay < 6 ? 25000 : 10000, isAl,
    maasDegistir: Object.fromEntries(s.personel.map((p) => [p.id, Math.max(p.brutMaas, s.asgariBrut * (p.tip === "cirak" ? 1.06 : 1.36))])),
    tadilatYenile: s.dekor < s.dekorTaban - 0.12 && s.nakit > 300000 };
};
const stratejiler: Strateji[] = [
  { ad: "Pasif (fiyat hiç güncellenmez)", kurulum: { mod: "normal", dukkanId: "ana", paket: "standart", personel: ["cirak"] },
    karar: (s) => ({ fiyatlar: s.ay === 0 ? varsayilanFiyatlar() : s.kararlar.fiyatlar, stok: "normal", acikSaat: 12, pazarlama: 10000 }) },
  { ad: "Akıllı, piyasa fiyatı", kurulum: { mod: "normal", dukkanId: "ana", paket: "standart", personel: ["cirak", "cirak"] }, karar: akilli(1.0) },
  { ad: "Akıllı, %8 pahalı", kurulum: { mod: "normal", dukkanId: "ana", paket: "standart", personel: ["cirak", "deneyimli"] }, karar: akilli(1.08) },
  { ad: "Ucuzcu (%20 ucuz)", kurulum: { mod: "normal", dukkanId: "kose", paket: "ekonomik", personel: ["cirak", "cirak"] }, karar: akilli(0.8) },
  { ad: "Pahalı (%35)", kurulum: { mod: "rahat", dukkanId: "ana", paket: "iddiali", personel: ["deneyimli"] }, karar: akilli(1.35) },
  { ad: "Zor mod, ara sokak", kurulum: { mod: "zor", dukkanId: "ara", paket: "ekonomik", personel: [] }, karar: akilli(1.0) },
  { ad: "Rahat mod, iddialı, ana cadde", kurulum: { mod: "rahat", dukkanId: "ana", paket: "iddiali", personel: ["deneyimli", "cirak"] }, karar: akilli(1.12) },
];
const tl = (n: number) => (Math.round(n / 1000)).toLocaleString("tr-TR") + "k";
const detay = process.argv.includes("--detay");
for (const st of stratejiler) {
  const sonuclar: { s: OyunDurumu; o: ReturnType<typeof sezonOzeti> }[] = [];
  for (let tohum = 1; tohum <= 20; tohum++) {
    let s = yeniOyun({ ...st.kurulum, tohum });
    while (!s.bitti) s = ayiKapat(s, st.karar(s));
    sonuclar.push({ s, o: sezonOzeti(s) });
  }
  const iflas = sonuclar.filter((x) => x.o.iflas).length;
  const ort = (f: (x: (typeof sonuclar)[0]) => number) => sonuclar.reduce((a, x) => a + f(x), 0) / sonuclar.length;
  console.log(`\n## ${st.ad}\n iflas ${iflas}/20 | ort. aylık kazanç ${tl(ort((x) => x.o.aylikKazanc))} | en düşük nakit ${tl(ort((x) => x.o.enDusukNakit))} | ödenen GV ${tl(ort((x) => x.o.odenenGelirVergisi))}`);
  const r = sonuclar[0].s.raporlar;
  const sec = detay ? r : r.filter((x) => [1, 3, 6, 12, 18, 24, 30, 36].includes(x.ay));
  for (const x of sec) console.log(`  ay ${String(x.ay).padStart(2)} müşteri ${String(x.musteri).padStart(5)} kayıp ${String(x.kayipMusteriKapasite).padStart(4)} pay %${(x.pazarPayi * 100).toFixed(0).padStart(2)} fiş ${Math.round(x.ortalamaFis)} ciro ${tl(x.ciroKdvDahil)} gider ${tl(x.toplamGider)} akış ${tl(x.nakitAkisi)} nakit ${tl(x.nakit - x.kmh)} kal ${x.kalite.toFixed(2)} mem ${x.memnuniyet.toFixed(2)} bil ${x.bilinirlik.toFixed(2)} FE ${x.fiyatEndeksi.toFixed(2)}`);
  console.log("  " + sonuclar[0].o.gerceklik);
}
