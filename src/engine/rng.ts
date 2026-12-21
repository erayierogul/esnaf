/** Deterministik rastgelelik (mulberry32). Aynı tohum her zaman aynı diziyi verir. */
export function rngFrom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bir ay için tohum: oyun tohumu + ay numarası. Ay yeniden işletilirse aynı sonuç çıkar. */
export function monthRng(seed: number, ay: number, kanal = 0) {
  return rngFrom((seed ^ Math.imul(ay + 1, 0x9e3779b1) ^ Math.imul(kanal + 1, 0x85ebca6b)) >>> 0);
}
