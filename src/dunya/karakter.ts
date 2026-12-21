import * as THREE from "three";

export interface Gorunum {
  ten: string;
  sac: string;
  ust: string;
  alt: string;
  sacTipi: "kisa" | "uzun" | "kel" | "topuz";
  onluk?: string; // çalışan önlüğü
}

export const TENLER = ["#f1c9a5", "#e0ac83", "#c68a5e", "#8d5a3b", "#f6dcc4"];
export const SACLAR = ["#2b1d14", "#5a3a22", "#9a6b3f", "#d9b26b", "#1a1a1a", "#8a8a8a", "#b2452c"];
export const USTLER = ["#d64545", "#2f6fb3", "#3c9a5f", "#e0a92e", "#7b4fb3", "#e46aa3", "#2e3a48", "#f2efe6", "#1aa3a3"];
export const ALTLAR = ["#2e3a48", "#3b4f73", "#5b4636", "#222", "#6b6f75"];

// Malzeme ve geometriler bütün karakterler arasında paylaşılır. Her müşteri için yenisini yaratmak
// GPU belleğini sürekli büyütüyor, telefonda sayfa bir süre sonra çöküyordu.
const MATLAR = new Map<string, THREE.MeshLambertMaterial>();
const mat = (renk: string) => {
  let m = MATLAR.get(renk);
  if (!m) { m = new THREE.MeshLambertMaterial({ color: renk }); MATLAR.set(renk, m); }
  return m;
};
const GEO = new Map<string, THREE.BufferGeometry>();
const geo = (ad: string, yap: () => THREE.BufferGeometry) => {
  let g = GEO.get(ad);
  if (!g) { g = yap(); GEO.set(ad, g); }
  return g;
};
const YANAK = new THREE.MeshLambertMaterial({ color: "#e88a7a", transparent: true, opacity: 0.55 });

export function rastgeleGorunum(r: () => number): Gorunum {
  const s = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  return { ten: s(TENLER), sac: s(SACLAR), ust: s(USTLER), alt: s(ALTLAR), sacTipi: s(["kisa", "uzun", "kel", "topuz", "kisa"] as const) };
}

/** Sevimli, büyük kafalı, düşük poligonlu karakter. Yüksekliği ~1.7 birim. */
export class Karakter {
  grup = new THREE.Group();
  private bacakL: THREE.Mesh;
  private bacakR: THREE.Mesh;
  private kolL: THREE.Mesh;
  private kolR: THREE.Mesh;
  private govde: THREE.Group;
  hedefler: THREE.Vector3[] = [];
  hiz = 3.2;
  yuruyor = false;
  oturuyor = false;
  private faz = Math.random() * 10;
  onVaris?: () => void;

  constructor(g: Gorunum, olcek = 1) {
    this.govde = new THREE.Group();
    this.grup.add(this.govde);
    const bacakGeo = geo("bacak", () => new THREE.BoxGeometry(0.16, 0.42, 0.18).translate(0, -0.21, 0));
    this.bacakL = new THREE.Mesh(bacakGeo, mat(g.alt));
    this.bacakR = new THREE.Mesh(bacakGeo, mat(g.alt));
    this.bacakL.position.set(-0.1, 0.46, 0);
    this.bacakR.position.set(0.1, 0.46, 0);
    const ayakkabi = geo("ayakkabi", () => new THREE.BoxGeometry(0.17, 0.08, 0.24).translate(0, -0.42, 0.03));
    this.bacakL.add(new THREE.Mesh(ayakkabi, mat("#2a2420")));
    this.bacakR.add(new THREE.Mesh(ayakkabi, mat("#2a2420")));
    this.govde.add(this.bacakL, this.bacakR);

    const beden = new THREE.Mesh(geo("beden", () => new THREE.CylinderGeometry(0.24, 0.27, 0.5, 10)), mat(g.ust));
    beden.position.y = 0.7;
    this.govde.add(beden);
    if (g.onluk) {
      const o = new THREE.Mesh(geo("onluk", () => new THREE.BoxGeometry(0.36, 0.42, 0.04)), mat(g.onluk));
      o.position.set(0, 0.66, 0.25);
      this.govde.add(o);
    }
    const kolGeo = geo("kol", () => new THREE.BoxGeometry(0.11, 0.42, 0.12).translate(0, -0.19, 0));
    this.kolL = new THREE.Mesh(kolGeo, mat(g.ust));
    this.kolR = new THREE.Mesh(kolGeo, mat(g.ust));
    this.kolL.position.set(-0.32, 0.92, 0);
    this.kolR.position.set(0.32, 0.92, 0);
    const el = geo("el", () => new THREE.SphereGeometry(0.07, 6, 5).translate(0, -0.42, 0));
    this.kolL.add(new THREE.Mesh(el, mat(g.ten)));
    this.kolR.add(new THREE.Mesh(el, mat(g.ten)));
    this.govde.add(this.kolL, this.kolR);

    const kafa = new THREE.Group();
    kafa.position.y = 1.22;
    kafa.add(new THREE.Mesh(geo("kafa", () => new THREE.SphereGeometry(0.3, 14, 12)), mat(g.ten)));
    const goz = geo("goz", () => new THREE.SphereGeometry(0.04, 6, 5));
    const gm = mat("#1d1b19");
    const g1 = new THREE.Mesh(goz, gm); g1.position.set(-0.1, 0.03, 0.27);
    const g2 = new THREE.Mesh(goz, gm); g2.position.set(0.1, 0.03, 0.27);
    kafa.add(g1, g2);
    const y1 = new THREE.Mesh(geo("yanak", () => new THREE.SphereGeometry(0.045, 6, 5)), YANAK); y1.position.set(-0.17, -0.06, 0.24);
    const y2 = y1.clone(); y2.position.x = 0.17;
    kafa.add(y1, y2);
    if (g.sacTipi !== "kel") {
      const sm = mat(g.sac);
      const ust = new THREE.Mesh(geo("sac", () => new THREE.SphereGeometry(0.315, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), sm);
      ust.rotation.x = -0.35;
      ust.position.set(0, 0.03, -0.03);
      kafa.add(ust);
      if (g.sacTipi === "uzun") {
        const arka = new THREE.Mesh(geo("uzunsac", () => new THREE.BoxGeometry(0.58, 0.5, 0.2)), sm);
        arka.position.set(0, -0.15, -0.18);
        kafa.add(arka);
      } else if (g.sacTipi === "topuz") {
        const t = new THREE.Mesh(geo("topuz", () => new THREE.SphereGeometry(0.13, 8, 6)), sm);
        t.position.set(0, 0.3, -0.12);
        kafa.add(t);
      }
    }
    this.govde.add(kafa);
    this.grup.scale.setScalar(olcek);
    this.grup.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; } });
  }

  git(hedefler: THREE.Vector3[], onVaris?: () => void) {
    this.hedefler = hedefler.map((h) => h.clone());
    this.onVaris = onVaris;
    this.oturuyor = false;
  }

  bak(nokta: THREE.Vector3) {
    this.grup.rotation.y = Math.atan2(nokta.x - this.grup.position.x, nokta.z - this.grup.position.z);
  }

  guncelle(dt: number) {
    this.faz += dt;
    const h = this.hedefler[0];
    if (h) {
      const p = this.grup.position;
      const fark = new THREE.Vector3(h.x - p.x, 0, h.z - p.z);
      const d = fark.length();
      const adim = this.hiz * dt;
      if (d <= adim) {
        p.set(h.x, p.y, h.z);
        this.hedefler.shift();
        if (!this.hedefler.length) { const cb = this.onVaris; this.onVaris = undefined; cb?.(); }
      } else {
        fark.normalize();
        p.addScaledVector(fark, adim);
        const hedefAci = Math.atan2(fark.x, fark.z);
        let da = hedefAci - this.grup.rotation.y;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        this.grup.rotation.y += da * Math.min(1, dt * 12);
      }
    }
    this.yuruyor = this.hedefler.length > 0;
    const s = this.yuruyor ? Math.sin(this.faz * 11) : 0;
    this.bacakL.rotation.x = s * 0.6;
    this.bacakR.rotation.x = -s * 0.6;
    this.kolL.rotation.x = -s * 0.5;
    this.kolR.rotation.x = s * 0.5;
    this.govde.position.y = this.yuruyor ? Math.abs(Math.cos(this.faz * 11)) * 0.05 : this.oturuyor ? -0.28 : Math.sin(this.faz * 2) * 0.01;
    if (this.oturuyor) { this.bacakL.rotation.x = this.bacakR.rotation.x = -1.4; }
  }
}
