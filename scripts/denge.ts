/** Denge testi: her iş türü için bot stratejileriyle 36 aylık sezonlar oynatır ve özet basar.
 *  Kullanım: npm run denge [-- --tur kafe] [-- --detay] */
import { ayiKapat, fiyatYuvarla, ISLER, sezonOzeti, varsayilanFiyatlar, yeniOyun, type KurulumSecimi } from "../src/engine/oyun";
import type { IsTuruId, Kararlar, OyunDurumu } from "../src/engine/types";

type Strateji = { ad: string; kurulum: Omit<KurulumSecimi, "tohum">; karar: (s: OyunDurumu) => Kararlar };
const fiyat = (s: OyunDurumu, carpan: number) => {
  const f = varsayilanFiyatlar(s.fiyatSeviyesi, s.isTuru);
  for (const k in f) f[k] = fiyatYuvarla(f[k] * carpan);
  return f;
};
const akilli = (carpan: number) => (s: OyunDurumu): Kararlar => {
  const son = s.raporlar.at(-1);
  const isAl: Kararlar["isAl"] = [];
  if (son && son.kayipMusteriKapasite > son.musteri * 0.08 && s.personel.length < 5 && s.nakit > 120000) isAl.push("cirak");
  return { fiyatlar: fiyat(s, carpan), stok: "normal", acikSaat: ISLER[s.isTuru].varsayilanSaat, pazarlama: s.ay < 6 ? 20000 : 8000, isAl,
    maasDegistir: Object.fromEntries(s.personel.map((p) => [p.id, Math.max(p.brutMaas, s.asgariBrut * (p.tip === "cirak" ? 1.06 : 1.36))])),
    tadilatYenile: s.dekor < s.dekorTaban - 0.12 && s.nakit > 300000 };
};
const pasif = (s: OyunDurumu): Kararlar => ({ fiyatlar: s.ay === 0 ? varsayilanFiyatlar(1, s.isTuru) : s.kararlar.fiyatlar, stok: "normal", acikSaat: ISLER[s.isTuru].varsayilanSaat, pazarlama: 8000 });

const kurulumlar: Record<IsTuruId, Omit<KurulumSecimi, "tohum">> = {
  kafe: { isTuru: "kafe", mod: "normal", dukkanId: "kose", paket: "standart", personel: ["cirak", "cirak"] },
  firin: { isTuru: "firin", mod: "rahat", dukkanId: "kose", paket: "standart", personel: ["deneyimli", "cirak"] },
  berber: { isTuru: "berber", mod: "normal", dukkanId: "kose", paket: "standart", personel: ["deneyimli"] },
  bakkal: { isTuru: "bakkal", mod: "normal", dukkanId: "ara", paket: "standart", personel: ["cirak"] },
  bufe: { isTuru: "bufe", mod: "zor", dukkanId: "ara", paket: "standart", personel: ["cirak"] },
};
const args = process.argv.slice(2);
const secTur = args.includes("--tur") ? [args[args.indexOf("--tur") + 1] as IsTuruId] : (Object.keys(kurulumlar) as IsTuruId[]);
const tl = (n: number) => Math.round(n / 1000).toLocaleString("tr-TR") + "k";
const detay = args.includes("--detay");
for (const tur of secTur) {
  const k = kurulumlar[tur];
  const stratejiler: Strateji[] = [
    { ad: "Akıllı, piyasa fiyatı", kurulum: k, karar: akilli(1) },
    { ad: "Pasif (fiyat sabit)", kurulum: k, karar: pasif },
    { ad: "Ucuzcu %15", kurulum: k, karar: akilli(0.85) },
    { ad: "Pahalı %25", kurulum: k, karar: akilli(1.25) },
    { ad: "Ana cadde", kurulum: { ...k, dukkanId: "ana", mod: "rahat" }, karar: akilli(1) },
  ];
  console.log(`\n=========== ${ISLER[tur].ad} (${k.mod}, ${k.dukkanId}, ${k.paket}) ===========`);
  for (const st of stratejiler) {
    const sonuclar: { s: OyunDurumu; o: ReturnType<typeof sezonOzeti> }[] = [];
    for (let tohum = 1; tohum <= 20; tohum++) {
      let s = yeniOyun({ ...st.kurulum, tohum });
      while (!s.bitti) s = ayiKapat(s, st.karar(s));
      sonuclar.push({ s, o: sezonOzeti(s) });
    }
    const ort = (f: (x: (typeof sonuclar)[0]) => number) => sonuclar.reduce((a, x) => a + f(x), 0) / sonuclar.length;
    const r12 = sonuclar[0].s.raporlar[11];
    console.log(`${st.ad.padEnd(24)} iflas ${String(sonuclar.filter((x) => x.o.iflas).length).padStart(2)}/20 | aylık kazanç ${tl(ort((x) => x.o.aylikKazanc)).padStart(6)} | en düşük nakit ${tl(ort((x) => x.o.enDusukNakit)).padStart(6)}`
      + (r12 ? ` | 12. ay: müşteri ${r12.musteri} pay %${Math.round(r12.pazarPayi * 100)} ciro ${tl(r12.ciroKdvDahil)} akış ${tl(r12.nakitAkisi)} kayıp ${r12.kayipMusteriKapasite}` : ""));
    if (detay && st.ad.startsWith("Akıllı")) for (const x of sonuclar[0].s.raporlar) console.log(`   ay ${x.ay} müş ${x.musteri} kap ${x.kapasite} pay ${(x.pazarPayi * 100).toFixed(0)} ciro ${tl(x.ciroKdvDahil)} gider ${tl(x.toplamGider)} akış ${tl(x.nakitAkisi)} nakit ${tl(x.nakit - x.kmh)}`);
  }
}
