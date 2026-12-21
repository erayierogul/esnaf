import { describe, expect, it } from "vitest";
import { sezonaKatil, sezonAyiniKapat, type SirketSatiri } from "../src/sunucu/sezon";
import { yeniOyun, SEZON_AY } from "../src/engine/oyun";

const sec = (tohum: number, isTuru: "kafe" | "firin" = "kafe") =>
  ({ mod: "normal" as const, dukkanId: "ana", paket: "standart" as const, personel: ["cirak" as const], tohum, isTuru });

describe("online sezon", () => {
  it("geç katılan oyuncu sezonun fiyat seviyesiyle başlar", () => {
    const s0 = yeniOyun(sec(1));
    const s = sezonaKatil(sec(1), 14);
    expect(s.ay).toBe(14);
    expect(s.fiyatSeviyesi).toBeGreaterThan(1.3);
    expect(s.asgariBrut).toBeGreaterThan(s0.asgariBrut * 1.2);
    expect(s.personel[0].brutMaas).toBeGreaterThanOrEqual(Math.round(s.asgariBrut));
  });

  it("aynı sokakta aynı iş yapan oyuncular birbirinin müşterisini paylaşır", () => {
    const tek: SirketSatiri[] = [{ id: "a", street_id: "s1", ad: "A", is_turu: "kafe", durum: yeniOyun(sec(5)) }];
    const iki: SirketSatiri[] = [...tek, { id: "b", street_id: "s1", ad: "B", is_turu: "kafe", durum: yeniOyun(sec(6)) }];
    const baska: SirketSatiri[] = [...tek, { id: "b", street_id: "s2", ad: "B", is_turu: "kafe", durum: yeniOyun(sec(6)) }];
    const r1 = sezonAyiniKapat(tek, [], 1).sonuc[0].durum;
    const r2 = sezonAyiniKapat(iki, [], 1).sonuc.find((x) => x.id === "a")!.durum;
    const r3 = sezonAyiniKapat(baska, [], 1).sonuc.find((x) => x.id === "a")!.durum;
    expect(r3.raporlar.at(-1)!.musteri).toBe(r1.raporlar.at(-1)!.musteri);
    expect(Number.isFinite(r2.raporlar.at(-1)!.musteri)).toBe(true);
  });

  it("karar gönderen ile göndermeyen ayrılır, ay ilerler", () => {
    const c: SirketSatiri[] = [{ id: "a", street_id: "s1", ad: "A", is_turu: "firin", durum: yeniOyun(sec(3, "firin")) }];
    const { sonuc } = sezonAyiniKapat(c, [{ company_id: "a", ay: 1, kararlar: { ...c[0].durum.kararlar, pazarlama: 0 } }], 1);
    expect(sonuc[0].kararVerdi).toBe(true);
    expect(sonuc[0].durum.ay).toBe(1);
    expect(sezonAyiniKapat(c, [], SEZON_AY).sezonBitti).toBe(true);
  });
});
