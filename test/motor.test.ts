import { describe, expect, it } from "vitest";
import { gelirVergisi, cikisTazminati, bagkurPrimi, kiraBrut, isverenMaliyeti } from "../src/engine/vergi";
import { ayiKapat, yeniOyun, varsayilanFiyatlar, K, SEZON_AY, sezonOzeti, ISLER } from "../src/engine/oyun";
import type { IsTuruId } from "../src/engine/types";
import type { Kararlar, OyunDurumu } from "../src/engine/types";

const kar = (s: OyunDurumu): Kararlar => ({ fiyatlar: varsayilanFiyatlar(s.fiyatSeviyesi), stok: "normal", acikSaat: 12, pazarlama: 15000 });
const oyna = (tohum: number, n = SEZON_AY) => {
  let s = yeniOyun({ mod: "rahat", dukkanId: "ana", paket: "standart", personel: ["cirak", "cirak"], tohum });
  for (let i = 0; i < n && !s.bitti; i++) s = ayiKapat(s, kar(s));
  return s;
};

describe("vergi", () => {
  it("2026 ticari kazanç tarifesi", () => {
    expect(gelirVergisi(100_000, K)).toBeCloseTo(15_000);
    expect(gelirVergisi(190_000, K)).toBeCloseTo(28_500);
    expect(gelirVergisi(400_000, K)).toBeCloseTo(28_500 + 42_000);
    expect(gelirVergisi(1_000_000, K)).toBeCloseTo(70_500 + 162_000);
    expect(gelirVergisi(6_000_000, K)).toBeCloseTo(232_500 + 1_505_000 + 280_000);
    expect(gelirVergisi(-5, K)).toBe(0);
  });
  it("Bağ-Kur 2026 en düşük prim", () => expect(bagkurPrimi(K.asgariUcret.brut, K)).toBeCloseTo(11_808.23, 1));
  it("kira stopajı: net 40.000 → brüt 50.000", () => {
    const k = kiraBrut(40_000, K);
    expect(k.brut).toBeCloseTo(50_000); expect(k.stopaj).toBeCloseTo(10_000);
  });
  it("asgari ücretlinin işverene maliyeti ~39 bin", () => expect(isverenMaliyeti(K.asgariUcret.brut, K)).toBeCloseTo(38_892.83, 1));
  it("kıdem ve ihbar", () => {
    expect(cikisTazminati(40_000, 5, K)).toMatchObject({ kidem: 0 });
    const t = cikisTazminati(40_000, 25, K);
    expect(t.kidem).toBeCloseTo(80_000);
    expect(t.ihbar).toBeCloseTo((40_000 / 30) * 42);
  });
});

describe("motor", () => {
  it("deterministik: aynı tohum aynı sonuç", () => {
    expect(JSON.stringify(oyna(42))).toBe(JSON.stringify(oyna(42)));
  });
  it("36 ay oynanır ve biter", () => {
    const s = oyna(7);
    expect(s.bitti).toBe(true);
    expect(s.raporlar.length).toBeGreaterThan(0);
    for (const r of s.raporlar) {
      expect(Number.isFinite(r.nakit)).toBe(true);
      expect(r.musteri).toBeGreaterThanOrEqual(0);
    }
    expect(sezonOzeti(s).gerceklik.length).toBeGreaterThan(10);
  });
  it("nakit akışı = ciro - giderler toplamı", () => {
    const s = oyna(3, 6);
    for (const r of s.raporlar) expect(r.nakitAkisi).toBeCloseTo(r.ciroKdvDahil - r.giderler.reduce((a, g) => a + g.tutar, 0), 4);
  });
  it("Ocak'ta asgari ücret zammı uygulanır, kimse asgarinin altında kalmaz", () => {
    const s = oyna(11, 13);
    if (s.bitti) return;
    expect(s.asgariBrut).toBeGreaterThan(K.asgariUcret.brut);
    for (const p of s.personel) expect(p.brutMaas).toBeGreaterThanOrEqual(Math.round(s.asgariBrut) - 1);
  });
  it("yıl sonunda gelir vergisi Mart ve Temmuz'a taksitlenir", () => {
    const s = oyna(5, 12);
    const v = s.vergiTaksitleri;
    if (v.length) expect(v.map((x) => x.ay)).toEqual([15, 19]);
  });
  it("önceki durum değiştirilmez (saf fonksiyon)", () => {
    const s = oyna(9, 2); const kopya = JSON.stringify(s);
    ayiKapat(s, kar(s));
    expect(JSON.stringify(s)).toBe(kopya);
  });
});

describe("iş türleri", () => {
  for (const tur of Object.keys(ISLER) as IsTuruId[]) {
    it(`${tur}: 36 ay sonlu sayılarla oynanır, KDV ürün bazında hesaplanır`, () => {
      let s = yeniOyun({ isTuru: tur, mod: "rahat", dukkanId: "kose", paket: "ekonomik", personel: ["cirak"], tohum: 3 });
      while (!s.bitti) s = ayiKapat(s, { fiyatlar: varsayilanFiyatlar(s.fiyatSeviyesi, tur), stok: "normal", acikSaat: ISLER[tur].varsayilanSaat, pazarlama: 10000 });
      for (const r of s.raporlar) {
        expect(Number.isFinite(r.nakit) && Number.isFinite(r.ciroNet)).toBe(true);
        expect(r.ciroNet).toBeLessThanOrEqual(r.ciroKdvDahil);
      }
    });
  }
  it("eski kayıt (iş türü yok) kafe olarak devam eder", () => {
    const s = yeniOyun({ mod: "rahat", dukkanId: "kose", paket: "standart", personel: [], tohum: 1 }) as Partial<ReturnType<typeof yeniOyun>>;
    delete s.isTuru;
    const s2 = ayiKapat(s as ReturnType<typeof yeniOyun>, { fiyatlar: varsayilanFiyatlar(), stok: "normal", acikSaat: 12, pazarlama: 0 });
    expect(s2.raporlar[0].musteri).toBeGreaterThan(0);
  });
});

describe("Faz 3: limited, lonca, itibar", () => {
  const k = (s: OyunDurumu, ek: Partial<Kararlar> = {}): Kararlar => ({ ...kar(s), ...ek });
  it("limited şirket yıl sonunda %25 kurumlar vergisi tahakkuk ettirir, Nisan'da öder", () => {
    let s = yeniOyun({ mod: "rahat", dukkanId: "ana", paket: "standart", personel: ["cirak", "cirak"], sirketTuru: "limited", tohum: 4 });
    for (let i = 0; i < 12; i++) s = ayiKapat(s, k(s));
    const v = s.vergiTaksitleri.find((x) => x.tur === "kurumlar");
    if (v) { expect(v.ay).toBe(16); }
    for (let i = 0; i < 4; i++) s = ayiKapat(s, k(s));
    if (v) expect(s.raporlar[15].giderler.some((g) => g.anahtar === "kurumlar")).toBe(true);
  });
  it("limitedde kendine para çekmek %15 stopaj keser", () => {
    let s = yeniOyun({ mod: "rahat", dukkanId: "ana", paket: "standart", personel: ["cirak"], sirketTuru: "limited", tohum: 2 });
    s = ayiKapat(s, k(s, { sahibeCek: 100_000 }));
    expect(s.sahibeCekilenNet).toBeCloseTo(85_000);
    expect(s.odenenKarPayiStopaji).toBeCloseTo(15_000);
  });
  it("lonca üyeliği aidat alır ve mal alışında iskonto verir", () => {
    const a = yeniOyun({ mod: "rahat", dukkanId: "ana", paket: "standart", personel: ["cirak"], tohum: 6 });
    const uye = ayiKapat(a, k(a, { loncayaKatil: true }));
    const degil = ayiKapat(a, k(a));
    const mal = (x: OyunDurumu) => x.raporlar[0].giderler.find((g) => g.anahtar === "mal")!.tutar;
    expect(uye.lonca!.uye).toBe(true);
    expect(uye.raporlar[0].giderler.some((g) => g.anahtar === "aidat")).toBe(true);
    expect(mal(uye)).toBeLessThan(mal(degil));
  });
  it("sandıktan faizsiz borç 6 ayda geri ödenir", () => {
    let s = yeniOyun({ mod: "rahat", dukkanId: "ana", paket: "standart", personel: ["cirak"], tohum: 8 });
    s = ayiKapat(s, k(s, { loncayaKatil: true }));
    s = ayiKapat(s, k(s, { loncaBorcAl: 20_000 }));
    expect(s.lonca!.borc).not.toBeNull();
    for (let i = 0; i < 6; i++) s = ayiKapat(s, k(s));
    expect(s.lonca!.borc).toBeNull();
  });
  it("itibar 0-100 arasında kalır", () => {
    const s = oyna(13);
    expect(s.itibar).toBeGreaterThanOrEqual(0); expect(s.itibar).toBeLessThanOrEqual(100);
  });
});
