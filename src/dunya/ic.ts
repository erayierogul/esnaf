import * as THREE from "three";
import type { IsTuruId } from "../engine/types";

/** Bir dükkânın iç düzeni: müşterilerin ve çalışanların nereye gideceği. Koordinatlar oda merkezine göredir. */
export interface IcDuzen {
  grup: THREE.Group;
  koltuklar: { p: THREE.Vector3; bak: THREE.Vector3 }[]; // oturulan yerler (kafe masası, berber koltuğu)
  bekleme: { p: THREE.Vector3; bak: THREE.Vector3 }[]; // berberde bekleme bankı
  raflar: THREE.Vector3[]; // alışverişte uğranan noktalar
  siraBasi: THREE.Vector3; // kasa / tezgâh önü
  siraYonu: THREE.Vector3; // kuyruk hangi yöne uzar
  calisanlar: { p: THREE.Vector3; bak: THREE.Vector3 }[];
}

const lam = (c: string) => new THREE.MeshLambertMaterial({ color: c });
const kutu = (g: THREE.Group, w: number, h: number, d: number, renk: string, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(renk));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
};
const v = (x: number, z: number) => new THREE.Vector3(x, 0, z);
const RENKLER = ["#d64545", "#2f6fb3", "#e0a92e", "#3c9a5f", "#e46aa3", "#f2efe6", "#7b4fb3"];

function tezgah(g: THREE.Group, x: number, z: number, en: number, ust = "#e9e4dc", gov = "#7a4e2d") {
  kutu(g, en, 1.1, 1, gov, x, 0.55, z);
  kutu(g, en + 0.2, 0.08, 1.1, ust, x, 1.14, z);
}

function masa(g: THREE.Group, x: number, z: number, koltuk: IcDuzen["koltuklar"], tabure = false) {
  const m = new THREE.Group();
  const ust = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 14), lam("#f2efe6"));
  ust.position.y = tabure ? 1.05 : 0.8;
  const ayak = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, ust.position.y, 6), lam("#333"));
  ayak.position.y = ust.position.y / 2;
  const fincan = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 8), lam("#fff"));
  fincan.position.set(0.1, ust.position.y + 0.08, 0);
  m.add(ust, ayak, fincan);
  if (!tabure) {
    for (const dx of [-0.7, 0.7]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.45), lam("#a0522d"));
      s.position.set(dx, 0.45, 0);
      const sr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.45), lam("#a0522d"));
      sr.position.set(dx * 1.3, 0.72, 0);
      m.add(s, sr);
      koltuk.push({ p: v(x + dx, z), bak: v(x, z) });
    }
  }
  m.position.set(x, 0, z);
  m.traverse((o) => { o.castShadow = true; });
  g.add(m);
}

function raf(g: THREE.Group, x: number, z: number, en: number, kat: number, r: () => number, donuk = 0) {
  const r1 = new THREE.Group();
  const govde = new THREE.Mesh(new THREE.BoxGeometry(en, kat * 0.55 + 0.2, 0.6), lam("#c9b79c"));
  govde.position.y = (kat * 0.55 + 0.2) / 2;
  r1.add(govde);
  for (let k = 0; k < kat; k++) {
    for (let i = 0; i < Math.floor(en / 0.32); i++) {
      if (r() < 0.12) continue;
      const h = 0.22 + r() * 0.2;
      const u = new THREE.Mesh(new THREE.BoxGeometry(0.24, h, 0.3), lam(RENKLER[Math.floor(r() * RENKLER.length)]));
      u.position.set(-en / 2 + 0.2 + i * 0.32, 0.25 + k * 0.55 + h / 2, 0.18);
      r1.add(u);
    }
  }
  r1.position.set(x, 0, z);
  r1.rotation.y = donuk;
  r1.traverse((o) => { o.castShadow = true; });
  g.add(r1);
}

export function icDuzenKur(tur: IsTuruId, yer: number, r: () => number): IcDuzen {
  const g = new THREE.Group();
  g.userData.mobilya = true;
  const d: IcDuzen = { grup: g, koltuklar: [], bekleme: [], raflar: [], siraBasi: v(-2.5, -1.6), siraYonu: v(0.2, 0.75), calisanlar: [] };

  if (tur === "kafe") {
    tezgah(g, -2.5, -2.8, 6);
    kutu(g, 1, 0.7, 0.6, "#b8bec6", -4.3, 1.5, -3);
    const vitrin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 0.7), new THREE.MeshLambertMaterial({ color: "#cfe8f2", transparent: true, opacity: 0.7 }));
    vitrin.position.set(-1.2, 1.48, -2.8); g.add(vitrin);
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 10), lam(["#e7b36a", "#7a3e2a", "#f2d0c4", "#e7b36a"][i]));
      t.position.set(-1.7 + i * 0.33, 1.3, -2.8); g.add(t);
    }
    kutu(g, 4, 0.08, 0.4, "#7a4e2d", -2.5, 2.4, -4.7);
    for (let i = 0; i < 7; i++) kutu(g, 0.24, 0.35, 0.24, RENKLER[i % 4], -4.2 + i * 0.55, 2.62, -4.7);
    const masaSay = Math.max(2, Math.min(12, Math.round(yer / 4)));
    for (let i = 0; i < masaSay; i++) masa(g, -4.6 + (i % 4) * 2.9, -0.6 + Math.floor(i / 4) * 2.1, d.koltuklar);
    for (let i = 0; i < 5; i++) d.calisanlar.push({ p: v(-4.6 + i * 1.3, -3.8), bak: v(-4.6 + i * 1.3, 0) });
  } else if (tur === "firin") {
    // taş fırın
    kutu(g, 3.2, 2.4, 1.6, "#a8553a", -4.2, 1.2, -4);
    const agiz = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 0.05), new THREE.MeshBasicMaterial({ color: "#ff8a2a" }));
    agiz.position.set(-4.2, 1.1, -3.17); g.add(agiz);
    kutu(g, 0.6, 1.2, 0.6, "#8f8a84", -4.2, 3.0, -4.3);
    tezgah(g, -0.5, -1.8, 5.5, "#f2e6d0", "#9a6b3f");
    // ekmek rafı
    const rafG = new THREE.Group();
    kutu(rafG, 4.6, 2.2, 0.5, "#b88a5a", 2.6, 1.1, -4.6);
    for (let k = 0; k < 3; k++) for (let i = 0; i < 9; i++) {
      const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 3, 6), lam(k === 1 ? "#c98a44" : "#e1a85c"));
      e.rotation.z = Math.PI / 2; e.position.set(0.7 + i * 0.47, 0.55 + k * 0.62, -4.3); rafG.add(e);
    }
    g.add(rafG);
    // tezgâhta simitler
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.06, 6, 12), lam("#b8692e"));
      s.rotation.x = Math.PI / 2; s.position.set(-2.6 + i * 0.45, 1.24, -1.8); g.add(s);
    }
    d.siraBasi = v(-0.5, -0.6); d.siraYonu = v(0.5, 0.75);
    d.raflar = [v(2.5, -3.6), v(1.2, -3.6)];
    d.calisanlar = [{ p: v(-4.2, -2.6), bak: v(-4.2, -4) }, { p: v(-1.5, -2.8), bak: v(-1.5, 0) }, { p: v(0.5, -2.8), bak: v(0.5, 0) }, { p: v(-3, -2.8), bak: v(-3, 0) }, { p: v(1.8, -2.8), bak: v(1.8, 0) }];
    if (yer >= 3) masa(g, 3.5, 2, d.koltuklar);
  } else if (tur === "berber") {
    const n = Math.max(2, Math.min(5, yer));
    for (let i = 0; i < n; i++) {
      const x = -4.8 + i * 2.2;
      const ayna = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 0.06), new THREE.MeshLambertMaterial({ color: "#cfe3ec", emissive: "#2a3a44" }));
      ayna.position.set(x, 1.9, -4.8); g.add(ayna);
      kutu(g, 1.5, 0.08, 0.5, "#f2efe6", x, 0.95, -4.6);
      const kol = new THREE.Group();
      const otur = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.7), lam("#2b2b2b")); otur.position.y = 0.6;
      const sirt = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.14), lam("#2b2b2b")); sirt.position.set(0, 1.05, 0.33);
      const ayak = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.3, 0.5, 10), lam("#b8bec6")); ayak.position.y = 0.25;
      kol.add(otur, sirt, ayak); kol.position.set(x, 0, -3.3);
      kol.traverse((o) => { o.castShadow = true; });
      g.add(kol);
      d.koltuklar.push({ p: v(x, -3.3), bak: v(x, -5) });
      d.calisanlar.push({ p: v(x + 0.7, -2.6), bak: v(x, -3.3) });
    }
    // berber direği ve bekleme bankı
    const direk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.4, 12), new THREE.MeshLambertMaterial({ color: "#ffffff" }));
    direk.position.set(5.8, 1.8, -4.6); g.add(direk);
    for (let i = 0; i < 3; i++) kutu(g, 0.3, 0.12, 0.3, ["#d64545", "#2f6fb3", "#d64545"][i], 5.8, 1.3 + i * 0.45, -4.4);
    kutu(g, 0.6, 0.45, 3.2, "#7a4e2d", 5.6, 0.25, 0.4);
    for (let i = 0; i < 3; i++) d.bekleme.push({ p: v(5.6, -0.6 + i * 1), bak: v(0, -0.6 + i * 1) });
    kutu(g, 1.2, 0.5, 0.6, "#3b5f4a", 2, 0.25, 2.5); // sehpa, dergiler
  } else if (tur === "bakkal") {
    for (let i = 0; i < 3; i++) raf(g, -2.6 + i * 2.6, -0.4, 3.4, 3, r, Math.PI / 2);
    raf(g, 0, -4.6, 10, 4, r);
    // buzdolabı
    const dolap = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.2, 3), new THREE.MeshLambertMaterial({ color: "#d9eef5", emissive: "#203038" }));
    dolap.position.set(-6, 1.1, -1); g.add(dolap);
    tezgah(g, 4.6, 0.6, 2.2, "#e9e4dc", "#5b6b7a");
    kutu(g, 0.5, 0.35, 0.4, "#333", 4.2, 1.36, 0.6); // yazar kasa
    d.raflar = [v(-1.3, -1), v(1.3, -1), v(-1.3, 1), v(1.3, 1), v(-5.2, -1), v(0, -3.8), v(3.6, -3.8), v(-3.6, -3.8)];
    d.siraBasi = v(4.4, 1.7); d.siraYonu = v(-0.8, 0.25);
    d.calisanlar = [{ p: v(4.6, -0.5), bak: v(4.6, 1.5) }, { p: v(-3.9, -3.6), bak: v(-3.9, 0) }, { p: v(4.5, -3.6), bak: v(4.5, 0) }, { p: v(-5.2, 1.8), bak: v(0, 1.8) }, { p: v(1, -3.6), bak: v(1, 0) }];
  } else {
    // büfe: dar tezgâh, dolap, tost makinesi
    tezgah(g, -1.5, -2.2, 7, "#f2efe6", "#c84b2c");
    kutu(g, 0.7, 0.3, 0.5, "#9aa0a6", -3.8, 1.33, -2.3);
    const dolap = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.3, 0.8), new THREE.MeshLambertMaterial({ color: "#d9eef5", emissive: "#1b2c35" }));
    dolap.position.set(-3.5, 1.15, -4.5); g.add(dolap);
    for (let i = 0; i < 12; i++) kutu(g, 0.16, 0.34, 0.16, RENKLER[i % 7], -4.4 + (i % 6) * 0.35, 0.7 + Math.floor(i / 6) * 0.9, -4.05);
    raf(g, 0.8, -4.6, 4, 3, r);
    if (yer >= 2) for (let i = 0; i < 3; i++) masa(g, -3 + i * 2.6, 2.2, d.koltuklar, true);
    d.siraBasi = v(-1.5, -1.1); d.siraYonu = v(0.6, 0.7);
    d.raflar = [v(4.6, -1.5)];
    d.calisanlar = [{ p: v(-1.5, -3.2), bak: v(-1.5, 0) }, { p: v(-3.8, -3.2), bak: v(-3.8, 0) }, { p: v(0.8, -3.2), bak: v(0.8, 0) }];
    kutu(g, 1, 1.6, 1, "#2f6fb3", 4.6, 0.8, -2.6); // dondurma dolabı
  }
  return d;
}
