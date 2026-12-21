import type { Kurallar } from "./types";

/** Artan oranlı gelir vergisi (ticari kazanç tarifesi). */
export function gelirVergisi(matrah: number, k: Kurallar): number {
  if (matrah <= 0) return 0;
  let vergi = 0;
  let alt = 0;
  for (const d of k.gelirVergisiDilimleri) {
    const ust = d.ust ?? Infinity;
    if (matrah <= alt) break;
    vergi += (Math.min(matrah, ust) - alt) * d.oran;
    alt = ust;
  }
  return vergi;
}

/** İşveren SGK maliyeti dahil toplam personel maliyeti. */
export function isverenMaliyeti(brut: number, k: Kurallar): number {
  return brut * (1 + k.sgk.isverenOrani - k.sgk.hazineTesvikPuani);
}

/** İşten çıkarmada kıdem + ihbar tazminatı (basitleştirilmiş). */
export function cikisTazminati(brut: number, calisilanAy: number, k: Kurallar) {
  const tamYil = Math.floor(calisilanAy / 12);
  const kidem = tamYil * Math.min(brut, k.kidem.tavan) * k.kidem.yilBasinaBrutMaas;
  const kural = k.ihbarHaftasi.find((h) => h.ayKadar === null || calisilanAy < h.ayKadar)!;
  const ihbar = (brut / 30) * 7 * kural.hafta;
  return { kidem, ihbar, toplam: kidem + ihbar };
}

export function bagkurPrimi(asgariBrut: number, k: Kurallar): number {
  return asgariBrut * k.bagkur.tabanCarpani * k.bagkur.oran;
}

/** Kira: kiracı net kirayı ev sahibine, %20 stopajı vergi dairesine öder. */
export function kiraBrut(netKira: number, k: Kurallar) {
  const brut = netKira / (1 - k.kiraStopaji);
  return { brut, stopaj: brut - netKira };
}
