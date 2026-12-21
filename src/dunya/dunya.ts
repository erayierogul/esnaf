import * as THREE from "three";
import { Karakter, rastgeleGorunum, type Gorunum } from "./karakter";
import { rngFrom } from "../engine/rng";
import type { IsTuruId } from "../engine/types";
import { icDuzenKur, type IcDuzen } from "./ic";

/** Sokaktaki dükkân yerleri. id'si mahalle.json'daki kiralık dükkânlarla eşleşir. */
export interface Yer { id: string; x: number; kuzey: boolean; tip: "kiralik" | "rakip" | "dekor"; ad: string; renk: string; kat: number }

export const YERLER: Yer[] = [
  { id: "r-kose", x: -27, kuzey: true, tip: "rakip", ad: "Köşe Kahvecisi", renk: "#8a5a3c", kat: 3 },
  { id: "firin", x: -19, kuzey: true, tip: "dekor", ad: "Fırın", renk: "#c9822b", kat: 4 },
  { id: "r-lale", x: -11, kuzey: true, tip: "rakip", ad: "Lale Kafe", renk: "#c2457a", kat: 5 },
  { id: "berber", x: -3, kuzey: true, tip: "dekor", ad: "Berber", renk: "#3b6fb6", kat: 4 },
  { id: "ana", x: 5, kuzey: true, tip: "kiralik", ad: "7. Cadde üstü", renk: "#2f7d5b", kat: 5 },
  { id: "eczane", x: 13, kuzey: true, tip: "dekor", ad: "Eczane", renk: "#3a9a6a", kat: 4 },
  { id: "kose", x: 21, kuzey: true, tip: "kiralik", ad: "Köşe dükkân", renk: "#2f7d5b", kat: 3 },
  { id: "r-ogrenci", x: -25, kuzey: false, tip: "rakip", ad: "Öğrenci Kafesi", renk: "#e0a92e", kat: 4 },
  { id: "ara", x: -15, kuzey: false, tip: "kiralik", ad: "Ara sokak", renk: "#2f7d5b", kat: 3 },
  { id: "bakkal", x: -6, kuzey: false, tip: "dekor", ad: "Bakkal", renk: "#d24b3e", kat: 5 },
  { id: "r-zincir", x: 4, kuzey: false, tip: "rakip", ad: "Zincir Kahve", renk: "#1f6b5c", kat: 6 },
  { id: "r-yeni", x: 13, kuzey: false, tip: "kiralik", ad: "Boş dükkân", renk: "#777", kat: 4 },
  { id: "buufe", x: 22, kuzey: false, tip: "dekor", ad: "Büfe", renk: "#e46a2e", kat: 3 },
];

const IC = new THREE.Vector3(0, 0, 80); // dükkân içinin dünyadaki yeri
const KAT_Y = 2.6;
const BINA_G = 7.4;

export interface DunyaOlaylari {
  dukkanTik: (yer: Yer) => void;
  iceriGirdi: (ic: boolean) => void;
  /** Oyuncu bir yere yürümeye başladı (online: diğer oyunculara gönderilir). */
  hareket?: (x: number, z: number, ic: boolean) => void;
}

/** Sokaktaki başka bir oyuncunun dükkânı. */
export interface DigerDukkan { yerId: string; ad: string; gorunum?: DukkanGorunum }
/** Sokakta gezen başka bir oyuncu. */
export interface UzakOyuncu { id: string; ad: string; gorunum: Gorunum; x: number; z: number; ic: boolean }

export interface DukkanGorunum { tabela: string; tente: string; cephe: string; susleme: "sade" | "cicek" | "isik" }
export const TABELA_RENK = ["#2f6f8f", "#1f6b5c", "#8c2f39", "#5b3f8c", "#c9822b", "#2e3a48"];
export const TENTE_RENK = ["#2f7d5b", "#c0392b", "#2f6fb3", "#e0a92e", "#7b4fb3", "#e46aa3", "#3b3b3b"];
export const CEPHE_RENK = ["#efe3cf", "#f2efe6", "#d9c7b0", "#e9d3c9", "#d6e2dc", "#c9d4e0"];

export interface DukkanBilgisi {
  gorunum?: DukkanGorunum;
  yeniRakipAd?: string;
  yerId: string;
  isTuru: IsTuruId;
  davranis: "otur" | "berber" | "alisveris";
  ad: string;
  sandalye: number;
  personel: number;
  gunlukMusteri: number; // görselleştirme için
  pazarPayi: number;
  menu: { ad: string; fiyat: number }[];
  yeniRakip: boolean;
}

function yaziDokusu(metin: string, arka: string, on = "#fff", gen = 512, yuk = 128, font = 64) {
  const c = document.createElement("canvas");
  c.width = gen; c.height = yuk;
  const x = c.getContext("2d")!;
  x.fillStyle = arka; x.fillRect(0, 0, gen, yuk);
  x.fillStyle = on;
  x.font = `700 ${font}px system-ui, sans-serif`;
  x.textAlign = "center"; x.textBaseline = "middle";
  let f = font;
  while (x.measureText(metin).width > gen - 30 && f > 18) { f -= 4; x.font = `700 ${f}px system-ui, sans-serif`; }
  x.fillText(metin, gen / 2, yuk / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const lam = (c: string) => new THREE.MeshLambertMaterial({ color: c });

export class Dunya {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private kamera: THREE.OrthographicCamera;
  private kameraHedef = new THREE.Vector3(5, 0, 2);
  private zoom = 1;
  private saat = new THREE.Clock();
  private ray = new THREE.Raycaster();
  private tiklanabilir: THREE.Object3D[] = [];
  private oyuncu: Karakter;
  private yayalar: Karakter[] = [];
  private musteriler: { k: Karakter; durum: string; t: number; koltuk?: number; bekleme?: number }[] = [];
  private calisanlar: Karakter[] = [];
  private iceride = false;
  private icGrup = new THREE.Group();
  private koltuklar: { p: THREE.Vector3; dolu: boolean; bak: THREE.Vector3 }[] = [];
  private bekleme: { p: THREE.Vector3; dolu: boolean; bak: THREE.Vector3 }[] = [];
  private duzen: IcDuzen | null = null;
  private bilgi: DukkanBilgisi | null = null;
  private tabelalar = new Map<string, THREE.Mesh>();
  private parcalar = new Map<string, { bina: THREE.Mesh; tente: THREE.Mesh; susleme: THREE.Group; on: number; yon: number; x: number }>();
  private vurgular = new Map<string, THREE.Mesh>();
  private kapilar = new Map<string, THREE.Vector3>();
  private etiketler: { el: HTMLElement; obj?: THREE.Object3D; pos?: THREE.Vector3; omur?: number; yas?: number; dy?: number }[] = [];
  private gunes: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private pencereMat = new THREE.MeshLambertMaterial({ color: "#9cc7de", emissive: "#000" });
  private sonrakiMusteri = 2;
  private rng = rngFrom(12345);
  private animId = 0;
  private gun = 0.25; // 0..1, gün döngüsü
  private hedefIsaret: THREE.Mesh;
  private ro: ResizeObserver;
  private disariHedefi?: string;
  private sonVurgu: string | null = null;
  private digerleri = new Map<string, DigerDukkan>();
  private uzaklar = new Map<string, { k: Karakter; el: HTMLElement; g: string }>();

  constructor(private kap: HTMLElement, private etiketKatmani: HTMLElement, private olay: DunyaOlaylari, gorunum: Gorunum) {
    const telefon = Math.min(window.innerWidth, window.innerHeight) < 700;
    this.renderer = new THREE.WebGLRenderer({ antialias: !telefon, powerPreference: "low-power" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, telefon ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    kap.appendChild(this.renderer.domElement);
    this.kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -200, 400);
    this.scene.background = new THREE.Color("#bfe3f0");

    this.hemi = new THREE.HemisphereLight("#ffffff", "#b9a88a", 1.6);
    this.scene.add(this.hemi);
    this.gunes = new THREE.DirectionalLight("#fff4df", 2.2);
    this.gunes.castShadow = true;
    this.gunes.shadow.mapSize.set(telefon ? 1024 : 2048, telefon ? 1024 : 2048);
    const sc = this.gunes.shadow.camera;
    sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 120;
    this.gunes.shadow.bias = -0.0005;
    this.scene.add(this.gunes, this.gunes.target);

    this.sokakKur();
    this.icKur();

    this.oyuncu = new Karakter(gorunum);
    this.oyuncu.hiz = 5;
    this.oyuncu.grup.position.set(5, 0, 2);
    this.scene.add(this.oyuncu.grup);
    this.etiketEkle("Sen", this.oyuncu.grup, "isim");

    const r = rngFrom(99);
    for (let i = 0; i < 18; i++) {
      const k = new Karakter(rastgeleGorunum(r), 0.95);
      k.hiz = 1.6 + r() * 1.2;
      k.grup.position.set(-34 + r() * 68, 0, (r() < 0.5 ? -1 : 1) * (4.2 + r() * 1.4));
      this.scene.add(k.grup);
      this.yayalar.push(k);
    }

    this.hedefIsaret = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.38, 24), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8 }));
    this.hedefIsaret.rotation.x = -Math.PI / 2;
    this.hedefIsaret.visible = false;
    this.scene.add(this.hedefIsaret);

    this.renderer.domElement.addEventListener("pointerdown", this.tik);
    this.renderer.domElement.addEventListener("wheel", (e) => { e.preventDefault(); this.yakinlas(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    this.ro = new ResizeObserver(() => this.boyut());
    this.ro.observe(kap);
    this.boyut();
    this.dongu();
  }

  // ---------- Sahne kurulumu ----------

  private sokakKur() {
    const s = this.scene;
    const zemin = new THREE.Mesh(new THREE.PlaneGeometry(140, 80), lam("#9dbb73"));
    zemin.rotation.x = -Math.PI / 2; zemin.position.y = -0.02; zemin.receiveShadow = true;
    zemin.userData.tik = { tur: "zemin" };
    s.add(zemin); this.tiklanabilir.push(zemin);
    const yol = new THREE.Mesh(new THREE.BoxGeometry(80, 0.04, 6), lam("#4a4d52"));
    yol.receiveShadow = true; yol.userData.tik = { tur: "zemin" };
    s.add(yol); this.tiklanabilir.push(yol);
    for (const z of [-4.6, 4.6]) {
      const kal = new THREE.Mesh(new THREE.BoxGeometry(80, 0.16, 3.2), lam("#d9d3c7"));
      kal.position.set(0, 0.06, z); kal.receiveShadow = true; kal.userData.tik = { tur: "zemin" };
      s.add(kal); this.tiklanabilir.push(kal);
      const bord = new THREE.Mesh(new THREE.BoxGeometry(80, 0.2, 0.2), lam("#b5aea2"));
      bord.position.set(0, 0.08, z > 0 ? 3.05 : -3.05); s.add(bord);
    }
    // şerit ve yaya geçidi
    for (let x = -38; x < 40; x += 4) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.05, 0.14), lam("#f3f0e6"));
      c.position.set(x, 0.03, 0); s.add(c);
    }
    for (let z = -2.4; z <= 2.4; z += 0.8) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.05, 0.45), lam("#f3f0e6"));
      c.position.set(-1, 0.03, z); s.add(c);
    }
    // yan sokak (köşe)
    const yan = new THREE.Mesh(new THREE.BoxGeometry(5, 0.04, 30), lam("#4a4d52"));
    yan.position.set(28.5, 0, -18); s.add(yan);

    for (const y of YERLER) this.binaKur(y);

    // ağaçlar, lambalar, arabalar
    const r = rngFrom(7);
    for (let x = -33; x <= 33; x += 5.5) {
      for (const z of [-3.6, 3.6]) {
        if (r() < 0.35) continue;
        const a = new THREE.Group();
        const gov = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.4, 6), lam("#6b4a2f"));
        gov.position.y = 0.7;
        const yap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 + r() * 0.3, 0), lam(r() < 0.5 ? "#4f8f4a" : "#5fa357"));
        yap.position.y = 1.9;
        a.add(gov, yap);
        a.position.set(x + r(), 0.1, z);
        a.traverse((o) => { o.castShadow = true; });
        s.add(a);
      }
    }
    for (let x = -30; x <= 30; x += 12) {
      for (const z of [-3.3, 3.3]) {
        const l = new THREE.Group();
        const d = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.2, 6), lam("#3c4047"));
        d.position.y = 1.6;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshLambertMaterial({ color: "#fff6d8", emissive: "#000" }));
        b.position.y = 3.25; b.userData.lamba = true;
        l.add(d, b); l.position.set(x + 2.5, 0.1, z);
        s.add(l);
      }
    }
    const arabaRenk = ["#d64545", "#f2efe6", "#2f6fb3", "#e0a92e", "#555"];
    for (let i = 0; i < 6; i++) {
      const a = new THREE.Group();
      const g = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 1.05), lam(arabaRenk[i % 5]));
      g.position.y = 0.45;
      const u = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.45, 0.95), lam("#cfe3ec"));
      u.position.set(-0.1, 0.9, 0);
      a.add(g, u);
      for (const [dx, dz] of [[-0.7, -0.5], [0.7, -0.5], [-0.7, 0.5], [0.7, 0.5]]) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 10), lam("#1e1e1e"));
        t.rotation.x = Math.PI / 2; t.position.set(dx, 0.22, dz); a.add(t);
      }
      a.position.set(-30 + i * 11 + r() * 3, 0, i % 2 ? 2.1 : -2.1);
      a.traverse((o) => { o.castShadow = true; });
      s.add(a);
    }
  }

  private binaKur(y: Yer) {
    const g = new THREE.Group();
    const yon = y.kuzey ? 1 : -1; // ön yüz +z (kuzey) veya -z (güney)
    const z0 = y.kuzey ? -6.2 - BINA_G / 2 : 6.2 + BINA_G / 2;
    // Kamera güneyden baktığı için güney sıradaki binalar tek katlı çarşı dükkânlarıdır, sokağı kapatmaz.
    const kat = y.kuzey ? y.kat : 1;
    const yuk = kat * KAT_Y + (y.kuzey ? 0 : 0.9);
    const duvarRenk = ["#efe3cf", "#e7d7c1", "#d9c7b0", "#efe9df", "#e4d2bd", "#f0dcc5"][Math.abs(Math.round(y.x)) % 6];
    const bina = new THREE.Mesh(new THREE.BoxGeometry(7.4, yuk, BINA_G), lam(duvarRenk));
    bina.userData.varsayilan = duvarRenk;
    bina.position.set(y.x, yuk / 2, z0);
    bina.castShadow = true; bina.receiveShadow = true;
    g.add(bina);
    const cati = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.3, BINA_G + 0.3), lam("#b46a4f"));
    cati.position.set(y.x, yuk + 0.15, z0); g.add(cati);
    const on = z0 + (yon * BINA_G) / 2;
    // üst kat pencereleri ve balkonlar
    for (let k = 1; k < kat; k++) {
      for (const dx of [-2.2, 0, 2.2]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.3, 0.08), this.pencereMat);
        p.position.set(y.x + dx, k * KAT_Y + 1.2, on + yon * 0.04);
        g.add(p);
        if (dx === 0 && k % 2 === 1) {
          const bal = new THREE.Mesh(new THREE.BoxGeometry(2, 0.12, 0.8), lam("#c9bfb0"));
          bal.position.set(y.x, k * KAT_Y + 0.5, on + yon * 0.4); g.add(bal);
          const kor = new THREE.Mesh(new THREE.BoxGeometry(2, 0.5, 0.05), lam("#7c7f86"));
          kor.position.set(y.x, k * KAT_Y + 0.8, on + yon * 0.8); g.add(kor);
        }
      }
    }
    // zemin kat dükkân cephesi
    const vitrin = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.8, 0.1), new THREE.MeshLambertMaterial({ color: y.tip === "kiralik" ? "#7d8a92" : "#a9d4e6", emissive: "#000" }));
    vitrin.position.set(y.x - 0.9, 1.15, on + yon * 0.05);
    vitrin.userData.vitrin = true;
    g.add(vitrin);
    const kapi = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.1, 0.12), lam(y.tip === "kiralik" ? "#5d5f63" : "#6b4a2f"));
    kapi.position.set(y.x + 2.3, 1.05, on + yon * 0.06);
    g.add(kapi);
    this.kapilar.set(y.id, new THREE.Vector3(y.x + 2.3, 0, on + yon * 0.9));
    const tente = new THREE.Mesh(new THREE.BoxGeometry(7, 0.12, 1.3), lam(y.renk));
    tente.userData.varsayilan = y.renk;
    tente.position.set(y.x, 2.55, on + yon * 0.65);
    tente.rotation.x = yon * 0.25;
    tente.castShadow = true;
    g.add(tente);
    const tabela = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.75, 0.1), new THREE.MeshBasicMaterial({ map: yaziDokusu(y.tip === "kiralik" ? "KİRALIK" : y.ad, y.tip === "kiralik" ? "#c0392b" : y.renk) }));
    if (y.kuzey) tabela.position.set(y.x, 3.1, on + yon * 0.1);
    else {
      // Güney sıranın cephesi kameraya arkasını döner; tabela çatıya, kameraya bakacak şekilde konur.
      tabela.position.set(y.x, yuk + 0.75, z0 + 1.5);
      tabela.rotation.x = -0.35;
      const ayak = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.5, 0.1), lam("#5b5f66"));
      ayak.position.set(y.x, yuk + 0.25, z0 + 1.6);
      g.add(ayak);
    }
    g.add(tabela);
    this.tabelalar.set(y.id, tabela);
    const susleme = new THREE.Group();
    g.add(susleme);
    this.parcalar.set(y.id, { bina, tente, susleme, on, yon, x: y.x });
    // seçim vurgusu
    const v = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.6, 40), new THREE.MeshBasicMaterial({ color: "#ffd54a", transparent: true, opacity: 0.9 }));
    v.rotation.x = -Math.PI / 2; v.position.set(y.x, 0.2, on + yon * 1.6); v.visible = false;
    g.add(v); this.vurgular.set(y.id, v);
    // dışarıda masa (kafeler)
    if (y.tip === "rakip") {
      for (const dx of [-2.2, -0.2]) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 12), lam("#f2efe6"));
        m.position.set(y.x + dx, 0.85, on + yon * 1.5);
        const a = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6), lam("#444"));
        a.position.set(y.x + dx, 0.5, on + yon * 1.5);
        g.add(m, a);
      }
    }
    g.traverse((o) => { o.userData.tik ??= { tur: "dukkan", id: y.id }; });
    this.scene.add(g);
    this.tiklanabilir.push(g);
  }

  private icKur() {
    const g = this.icGrup;
    g.position.copy(IC);
    this.scene.add(g);
    const zemin = new THREE.Mesh(new THREE.BoxGeometry(13, 0.1, 10), lam("#c49a6c"));
    zemin.position.y = -0.05; zemin.receiveShadow = true; zemin.userData.tik = { tur: "ic-zemin" };
    g.add(zemin); this.tiklanabilir.push(zemin);
    for (let i = -6; i <= 6; i += 1.3) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 10), lam("#a8825a"));
      c.position.set(i, -0.04, 0); g.add(c);
    }
    const duvar = lam("#f3e6d3");
    const arka = new THREE.Mesh(new THREE.BoxGeometry(13, 3.4, 0.3), duvar);
    arka.position.set(0, 1.7, -5); arka.receiveShadow = true; g.add(arka);
    const sol = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.4, 10), duvar);
    sol.position.set(-6.5, 1.7, 0); sol.receiveShadow = true; g.add(sol);
    const supurge = new THREE.Mesh(new THREE.BoxGeometry(13, 0.5, 0.32), lam("#6b4a2f"));
    supurge.position.set(0, 0.25, -4.98); g.add(supurge);
    const saksi = new THREE.Group();
    const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.5, 10), lam("#b4603d"));
    sk.position.y = 0.25;
    const bit = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), lam("#4f8f4a"));
    bit.position.y = 0.9;
    saksi.add(sk, bit); saksi.position.set(-5.8, 0, 3.8); g.add(saksi);
    // kapı paspası = dışarı çıkış
    const paspas = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 1), lam("#8b2f2f"));
    paspas.position.set(4.5, 0.03, 4.4); paspas.userData.tik = { tur: "cikis" };
    g.add(paspas); this.tiklanabilir.push(paspas);
    this.etiketEkle("Çıkış", paspas, "cikis");
    // menü tahtası
    const menu = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.6, 0.06), new THREE.MeshBasicMaterial({ color: "#222" }));
    menu.position.set(2, 2.2, -4.82); menu.name = "menu"; g.add(menu);
    this.etiketler.forEach((e) => (e.el.style.display = "none"));
  }

  private mobilyaKur(tur: IsTuruId, yer: number) {
    for (const o of [...this.icGrup.children]) if (o.userData.mobilya) this.icGrup.remove(o);
    for (const m of this.musteriler) this.scene.remove(m.k.grup);
    this.musteriler = [];
    const d = icDuzenKur(tur, yer, rngFrom(31));
    this.icGrup.add(d.grup);
    const w = (p: THREE.Vector3) => p.clone().add(IC);
    this.duzen = d;
    this.koltuklar = d.koltuklar.map((k) => ({ p: w(k.p), bak: w(k.bak), dolu: false }));
    this.bekleme = d.bekleme.map((k) => ({ p: w(k.p), bak: w(k.bak), dolu: false }));
  }

  private menuCiz(menu: { ad: string; fiyat: number }[], ad: string) {
    const c = document.createElement("canvas"); c.width = 512; c.height = 228;
    const x = c.getContext("2d")!;
    x.fillStyle = "#1f2a24"; x.fillRect(0, 0, 512, 228);
    x.fillStyle = "#f5f1e6"; x.font = "700 34px system-ui"; x.textAlign = "center";
    x.fillText(ad, 256, 42);
    x.font = "500 26px system-ui";
    menu.forEach((m, i) => {
      x.textAlign = "left"; x.fillText(m.ad, 30, 90 + i * 36);
      x.textAlign = "right"; x.fillText(`${Math.round(m.fiyat)} ₺`, 482, 90 + i * 36);
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = this.icGrup.getObjectByName("menu") as THREE.Mesh;
    (m.material as THREE.MeshBasicMaterial).map?.dispose();
    (m.material as THREE.MeshBasicMaterial).map = t;
    (m.material as THREE.MeshBasicMaterial).color.set("#fff");
    (m.material as THREE.MeshBasicMaterial).needsUpdate = true;
  }

  // ---------- Dış API ----------

  /** Oyuncunun dükkânı ve durumu. null = henüz dükkân yok (kurulum). */
  dukkanAyarla(b: DukkanBilgisi | null) {
    const eski = this.bilgi;
    this.bilgi = b;
    this.tabelalariGuncelle();
    const yeniDuzen = b && (!eski || eski.sandalye !== b.sandalye || eski.isTuru !== b.isTuru);
    if (yeniDuzen) this.mobilyaKur(b!.isTuru, b!.sandalye);
    if (b) this.menuCiz(b.menu, b.ad);
    if (b && (yeniDuzen || eski!.personel !== b.personel)) this.calisanKur(b.personel);
  }

  /** Online: sokaktaki diğer oyuncuların dükkânları. Boş yerler eski hâline (NPC ya da KİRALIK) döner. */
  digerDukkanlar(liste: DigerDukkan[]) {
    this.digerleri = new Map(liste.map((d) => [d.yerId, d]));
    this.tabelalariGuncelle();
  }

  private tabelalariGuncelle() {
    const b = this.bilgi;
    for (const y of YERLER) {
      const tab = this.tabelalar.get(y.id)!;
      const benim = b?.yerId === y.id;
      const diger = !benim ? this.digerleri.get(y.id) : undefined;
      const rakip = !diger && y.id === "r-yeni" && b?.yeniRakip;
      const bos = y.tip === "kiralik" && !benim && !diger && !rakip;
      const yazi = benim ? b!.ad : diger ? diger.ad : rakip ? b!.yeniRakipAd ?? "Yeni rakip" : bos ? "KİRALIK" : y.ad;
      const renk = benim ? b!.gorunum?.tabela ?? "#2f6f8f" : diger ? diger.gorunum?.tabela ?? "#2f6f8f" : rakip ? "#5b3f8c" : bos ? "#c0392b" : y.renk;
      if (tab.userData.yazi !== yazi + renk) {
        (tab.material as THREE.MeshBasicMaterial).map?.dispose();
        (tab.material as THREE.MeshBasicMaterial).map = yaziDokusu(yazi, renk);
        (tab.material as THREE.MeshBasicMaterial).needsUpdate = true;
        tab.userData.yazi = yazi + renk;
      }
      // Dükkân görünümü: tente, cephe ve süsleme
      const p = this.parcalar.get(y.id)!;
      const gr = benim ? b!.gorunum : diger?.gorunum;
      (p.tente.material as THREE.MeshLambertMaterial).color.set(gr?.tente ?? (p.tente.userData.varsayilan as string));
      (p.bina.material as THREE.MeshLambertMaterial).color.set(gr?.cephe ?? (p.bina.userData.varsayilan as string));
      const sus = gr?.susleme ?? "sade";
      if (p.susleme.userData.tur !== sus) {
        p.susleme.clear();
        p.susleme.userData.tur = sus;
        if (sus === "cicek") {
          for (const dx of [-2.6, -0.4, 1.2]) {
            const kasa = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 0.4), lam("#8a5a3c"));
            kasa.position.set(p.x + dx, 0.3, p.on + p.yon * 0.45);
            p.susleme.add(kasa);
            for (let i = 0; i < 4; i++) {
              const c = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), lam(["#e46aa3", "#f2d04a", "#d64545", "#ffffff"][i]));
              c.position.set(p.x + dx - 0.38 + i * 0.25, 0.58, p.on + p.yon * 0.45);
              p.susleme.add(c);
            }
          }
        } else if (sus === "isik") {
          for (let i = 0; i < 16; i++) {
            const t = i / 15;
            const l = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: ["#ffd54a", "#ff8a80", "#8fd3ff"][i % 3] }));
            l.position.set(p.x - 3.4 + t * 6.8, 2.35 - Math.sin(t * Math.PI * 3) ** 2 * 0.25, p.on + p.yon * 1.25);
            p.susleme.add(l);
          }
        }
      }
    }
  }

  /** Online: başka bir oyuncuyu ekler ya da yeni hedefine yürütür. */
  uzakGuncelle(o: UzakOyuncu) {
    let u = this.uzaklar.get(o.id);
    const gAnahtar = JSON.stringify(o.gorunum);
    if (u && u.g !== gAnahtar) { this.uzakSil(o.id); u = undefined; }
    if (!u) {
      const k = new Karakter(o.gorunum);
      k.hiz = 5;
      k.grup.position.set(o.x, 0, o.z);
      this.scene.add(k.grup);
      const el = document.createElement("div");
      el.className = "etiket isim uzak";
      el.textContent = o.ad;
      this.etiketKatmani.appendChild(el);
      this.etiketler.push({ el, obj: k.grup });
      u = { k, el, g: gAnahtar };
      this.uzaklar.set(o.id, u);
    } else if (o.ad !== u.el.textContent) u.el.textContent = o.ad;
    u.k.grup.visible = !o.ic;
    if (o.ic) return;
    const p = u.k.grup.position;
    if (Math.hypot(p.x - o.x, p.z - o.z) > 40) p.set(o.x, 0, o.z);
    else u.k.git([new THREE.Vector3(o.x, 0, o.z)]);
  }

  uzakSil(id: string) {
    const u = this.uzaklar.get(id);
    if (!u) return;
    this.scene.remove(u.k.grup);
    u.el.remove();
    this.etiketler = this.etiketler.filter((e) => e.el !== u.el);
    this.uzaklar.delete(id);
  }

  /** Oyuncunun şu anki yeri (online katılımda diğerlerine bildirilir). */
  oyuncuKonumu() { const p = this.oyuncu.grup.position; return { x: p.x, z: p.z, ic: this.iceride }; }

  private calisanKur(n: number) {
    for (const c of this.calisanlar) this.scene.remove(c.grup);
    this.calisanlar = [];
    const r = rngFrom(5);
    const yerler = this.duzen?.calisanlar ?? [];
    for (let i = 0; i < Math.min(n, yerler.length); i++) {
      const k = new Karakter({ ...rastgeleGorunum(r), onluk: this.bilgi?.isTuru === "berber" ? "#f2efe6" : "#3b5f4a" });
      k.grup.position.copy(yerler[i].p).add(IC);
      k.bak(yerler[i].bak.clone().add(IC));
      this.scene.add(k.grup);
      this.calisanlar.push(k);
    }
  }

  secimVurgula(id: string | null) {
    for (const [k, v] of this.vurgular) v.visible = k === id;
    if (id && !this.iceride && id !== this.sonVurgu) {
      // Kurulumda seçilen dükkânın önüne yürü, kamera da onu takip etsin
      const kp = this.kapilar.get(id)!;
      this.yuru(kp.clone().setZ(kp.z * 0.85));
    }
    this.sonVurgu = id;
  }

  gorunumDegistir(g: Gorunum) {
    const p = this.oyuncu.grup.position.clone(), r = this.oyuncu.grup.rotation.y;
    this.scene.remove(this.oyuncu.grup);
    const eskiEtiket = this.etiketler.find((e) => e.obj === this.oyuncu.grup);
    this.oyuncu = new Karakter(g); this.oyuncu.hiz = 5;
    this.oyuncu.grup.position.copy(p); this.oyuncu.grup.rotation.y = r;
    this.scene.add(this.oyuncu.grup);
    if (eskiEtiket) eskiEtiket.obj = this.oyuncu.grup;
  }

  /** Ay kapandığında dükkânın üstünde para yazısı uçurur. */
  yaziUcur(metin: string, iyi: boolean) {
    const y = this.bilgi ? this.kapilar.get(this.bilgi.yerId) : null;
    const pos = this.iceride ? IC.clone().add(new THREE.Vector3(-2.5, 2.6, -2.8)) : y ? y.clone().setY(4.2) : this.oyuncu.grup.position.clone().setY(2.5);
    const el = document.createElement("div");
    el.className = "ucan " + (iyi ? "iyi" : "kotu");
    el.textContent = metin;
    this.etiketKatmani.appendChild(el);
    this.etiketler.push({ el, pos, omur: 3.2, yas: 0, dy: 0 });
  }

  yakinlas(f: number) { this.zoom = THREE.MathUtils.clamp(this.zoom * f, 0.55, 2.6); this.boyut(); }

  icerGir() {
    if (!this.bilgi) return;
    this.iceride = true;
    this.oyuncu.grup.position.copy(IC).add(new THREE.Vector3(4.5, 0, 3.6));
    this.oyuncu.hedefler = [];
    this.oyuncu.bak(IC.clone().add(new THREE.Vector3(-2.5, 0, -2.8)));
    this.kameraHedef.copy(IC);
    this.boyut();
    this.olay.iceriGirdi(true);
  }

  disariCik() {
    if (!this.bilgi) return;
    this.iceride = false;
    const kp = this.kapilar.get(this.bilgi.yerId)!;
    this.oyuncu.grup.position.copy(kp);
    this.oyuncu.hedefler = [];
    this.kameraHedef.copy(kp);
    this.boyut();
    this.olay.iceriGirdi(false);
  }

  get icerdeMi() { return this.iceride; }

  // ---------- Etkileşim ----------

  private tik = (e: PointerEvent) => {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.kamera);
    const hit = this.ray.intersectObjects(this.tiklanabilir, true)[0];
    if (!hit) return;
    let o: THREE.Object3D | null = hit.object;
    while (o && !o.userData.tik) o = o.parent;
    const t = o?.userData.tik;
    if (!t) return;
    if (this.iceride) {
      if (t.tur === "cikis") { this.yuru(hit.point, () => this.disariCik()); return; }
      if (t.tur === "ic-zemin") {
        const p = hit.point.clone();
        p.x = THREE.MathUtils.clamp(p.x, IC.x - 5.8, IC.x + 5.8);
        p.z = THREE.MathUtils.clamp(p.z, IC.z - 2, IC.z + 4.6);
        this.yuru(p);
      }
      return;
    }
    if (t.tur === "zemin") {
      const p = hit.point.clone();
      p.x = THREE.MathUtils.clamp(p.x, -34, 34);
      p.z = THREE.MathUtils.clamp(p.z, -5.8, 5.8);
      this.yuru(p);
    } else if (t.tur === "dukkan") {
      const yer = YERLER.find((y) => y.id === t.id)!;
      const kp = this.kapilar.get(yer.id)!;
      this.disariHedefi = yer.id;
      this.yuru(kp, () => {
        if (this.disariHedefi !== yer.id) return;
        if (this.bilgi?.yerId === yer.id) this.icerGir();
      });
      this.olay.dukkanTik(yer);
    }
  };

  private yuru(p: THREE.Vector3, sonra?: () => void) {
    const yol: THREE.Vector3[] = [];
    const bas = this.oyuncu.grup.position;
    if (!this.iceride && Math.sign(bas.z) !== Math.sign(p.z) && Math.abs(bas.z) > 2.5 && Math.abs(p.z) > 2.5) {
      // karşıya geçerken yaya geçidini kullan, uzak değilse
      if (Math.abs(bas.x - -1) + Math.abs(p.x - -1) < 26) {
        yol.push(new THREE.Vector3(-1, 0, Math.sign(bas.z) * 3.4), new THREE.Vector3(-1, 0, Math.sign(p.z) * 3.4));
      }
    }
    yol.push(p.clone().setY(0));
    if (!this.iceride) this.olay.hareket?.(p.x, p.z, false);
    this.oyuncu.git(yol, () => { this.hedefIsaret.visible = false; sonra?.(); });
    this.hedefIsaret.position.set(p.x, 0.22, p.z);
    this.hedefIsaret.visible = true;
  }

  private etiketEkle(metin: string, obj: THREE.Object3D, sinif: string) {
    const el = document.createElement("div");
    el.className = "etiket " + sinif;
    el.textContent = metin;
    this.etiketKatmani.appendChild(el);
    this.etiketler.push({ el, obj });
  }

  // ---------- Döngü ----------

  private boyut() {
    const w = this.kap.clientWidth, h = this.kap.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    const yari = (this.iceride ? (w < 700 ? 8.5 : 8) : w < 700 ? 11 : 13) / this.zoom;
    const a = w / h;
    this.kamera.left = -yari * a; this.kamera.right = yari * a;
    this.kamera.top = yari; this.kamera.bottom = -yari;
    this.kamera.updateProjectionMatrix();
  }

  private dongu = () => {
    this.animId = requestAnimationFrame(this.dongu);
    const dt = Math.min(this.saat.getDelta(), 0.05);
    this.adim(dt);
    this.renderer.render(this.scene, this.kamera);
    this.etiketGuncelle(dt);
  };

  private adim(dt: number) {
    this.oyuncu.guncelle(dt);
    // gün döngüsü: ~3 dakikada bir gün
    this.gun = (this.gun + dt / 180) % 1;
    const gunduz = Math.max(0, Math.sin(this.gun * Math.PI * 2 - Math.PI / 2 + Math.PI / 2 * 0) * 0.5 + 0.5);
    const isik = THREE.MathUtils.smoothstep(Math.sin(this.gun * Math.PI * 2), -0.25, 0.35);
    this.hemi.intensity = 0.55 + 1.05 * isik;
    this.gunes.intensity = 0.25 + 2 * isik;
    const gok = new THREE.Color("#1d2a44").lerp(new THREE.Color("#bfe3f0"), isik);
    if (isik > 0.2 && isik < 0.7) gok.lerp(new THREE.Color("#f2b38a"), 0.35 * (1 - Math.abs(isik - 0.45) / 0.25));
    (this.scene.background as THREE.Color).copy(this.iceride ? new THREE.Color("#2a2420") : gok);
    const gece = isik < 0.35;
    this.pencereMat.emissive.set(gece ? "#c79a3c" : "#000");
    this.scene.traverse((o) => {
      if (o.userData.lamba) ((o as THREE.Mesh).material as THREE.MeshLambertMaterial).emissive.set(gece ? "#ffe9a8" : "#000");
    });
    void gunduz;

    const hedef = this.iceride ? IC.clone().add(new THREE.Vector3(0.5, 0, 0.6)) : this.oyuncu.grup.position;
    this.kameraHedef.lerp(new THREE.Vector3(hedef.x, 0, hedef.z), Math.min(1, dt * (this.iceride ? 8 : 3)));
    const kp = this.kameraHedef;
    this.kamera.position.set(kp.x + 20, kp.y + 22, kp.z + 20);
    this.kamera.lookAt(kp);
    this.gunes.position.set(kp.x - 15 + 30 * this.gun, 30, kp.z + 12);
    this.gunes.target.position.copy(kp);

    // yayalar
    for (const k of this.yayalar) {
      if (!k.yuruyor) {
        const p = k.grup.position;
        const kuzey = p.z < 0;
        const hedefX = THREE.MathUtils.clamp(p.x + (this.rng() < 0.5 ? -1 : 1) * (6 + this.rng() * 20), -34, 34);
        const z = (kuzey ? -1 : 1) * (4 + this.rng() * 1.6);
        // bazen bir dükkâna girer
        const b = this.bilgi;
        const benimKapi = b ? this.kapilar.get(b.yerId) : null;
        if (benimKapi && Math.sign(benimKapi.z) === Math.sign(p.z) && this.rng() < 0.12 + b!.pazarPayi) {
          k.git([benimKapi.clone()], () => { k.grup.visible = false; setTimeout(() => this.yayaYenile(k), 4000 + this.rng() * 6000); });
        } else if (this.rng() < 0.15) {
          const rakipler = YERLER.filter((y) => y.tip === "rakip" && y.kuzey === kuzey);
          const y = rakipler[Math.floor(this.rng() * rakipler.length)];
          if (y) k.git([this.kapilar.get(y.id)!.clone()], () => { k.grup.visible = false; setTimeout(() => this.yayaYenile(k), 5000 + this.rng() * 6000); });
        } else k.git([new THREE.Vector3(hedefX, 0, z)]);
      }
      if (k.grup.visible) k.guncelle(dt);
    }

    for (const u of this.uzaklar.values()) if (u.k.grup.visible) u.k.guncelle(dt);
    // dükkân içi
    for (const c of this.calisanlar) c.guncelle(dt);
    if (this.bilgi) this.musteriDongusu(dt);
  }

  private yayaYenile(k: Karakter) {
    k.grup.visible = true;
    k.hedefler = [];
    k.grup.position.x = THREE.MathUtils.clamp(k.grup.position.x + (this.rng() - 0.5) * 2, -34, 34);
  }

  private musteriDongusu(dt: number) {
    const b = this.bilgi!;
    const d = this.duzen;
    if (!d) return;
    // Simülasyondaki günlük müşteri sayısını sahnede okunur bir hıza çevir
    const dakikada = THREE.MathUtils.clamp(b.gunlukMusteri / (b.davranis === "berber" ? 1.2 : 5), 3, 24);
    const kapi = IC.clone().add(new THREE.Vector3(4.5, 0, 4.8));
    const w = (p: THREE.Vector3) => p.clone().add(IC);
    this.sonrakiMusteri -= dt;
    if (this.sonrakiMusteri <= 0 && this.musteriler.length < 16) {
      this.sonrakiMusteri = (60 / dakikada) * (0.6 + this.rng() * 0.8);
      const k = new Karakter(rastgeleGorunum(this.rng), 0.95);
      k.hiz = 2.2;
      k.grup.position.copy(IC).add(new THREE.Vector3(4.5, 0, 4.6));
      this.scene.add(k.grup);
      const m = { k, durum: "", t: 0, koltuk: undefined as number | undefined, bekleme: undefined as number | undefined };
      this.musteriler.push(m);
      const siraya = () => {
        const sira = this.musteriler.filter((x) => x.durum === "sira" || x.durum === "siraya").length;
        const n = Math.min(sira, 6);
        m.durum = "siraya";
        k.git([w(d.siraBasi.clone().addScaledVector(d.siraYonu, n))], () => { m.durum = "sira"; m.t = 1.5 + this.rng() * 2.5; k.bak(w(d.siraBasi.clone().addScaledVector(d.siraYonu, -2))); });
      };
      if (b.davranis === "berber") { m.durum = "bekliyor"; m.t = 0; }
      else if (b.davranis === "alisveris" && d.raflar.length) {
        const duraklar = [...d.raflar].sort(() => this.rng() - 0.5).slice(0, 1 + Math.floor(this.rng() * 2)).map(w);
        m.durum = "gezinti";
        k.git(duraklar, () => { m.durum = "bakiyor"; m.t = 1 + this.rng() * 1.5; });
        (m as unknown as { sonra: () => void }).sonra = siraya;
      } else siraya();
    }
    const cik = (m: (typeof this.musteriler)[0]) => { m.durum = "cikiyor"; m.k.oturuyor = false; m.k.git([kapi], () => (m.durum = "bitti")); };
    for (const m of this.musteriler) {
      m.k.guncelle(dt);
      if (m.durum === "bakiyor") { m.t -= dt; if (m.t <= 0) (m as unknown as { sonra: () => void }).sonra(); }
      else if (m.durum === "bekliyor") {
        // Berber: boş koltuk varsa otur, yoksa bankta bekle
        const bos = this.koltuklar.findIndex((x) => !x.dolu);
        if (bos >= 0) {
          if (m.bekleme != null) { this.bekleme[m.bekleme].dolu = false; m.bekleme = undefined; m.k.oturuyor = false; }
          this.koltuklar[bos].dolu = true; m.koltuk = bos; m.durum = "oturmaya";
          m.k.git([this.koltuklar[bos].p], () => { m.durum = "oturuyor"; m.t = 10 + this.rng() * 8; m.k.oturuyor = true; m.k.bak(this.koltuklar[bos].bak); });
        } else if (m.bekleme == null) {
          const bb = this.bekleme.findIndex((x) => !x.dolu);
          if (bb < 0) { cik(m); continue; } // yer yok, müşteri kaçtı
          this.bekleme[bb].dolu = true; m.bekleme = bb; m.durum = "bankaya";
          m.k.git([this.bekleme[bb].p], () => { m.durum = "bekliyor"; m.k.oturuyor = true; m.k.bak(this.bekleme[bb].bak); });
        }
      } else if (m.durum === "sira") {
        m.t -= dt;
        if (m.t <= 0) {
          const bos = this.koltuklar.map((x, i) => (x.dolu ? -1 : i)).filter((i) => i >= 0);
          if (b.davranis === "otur" && bos.length && this.rng() < 0.8) {
            const i = bos[Math.floor(this.rng() * bos.length)];
            this.koltuklar[i].dolu = true; m.koltuk = i; m.durum = "oturmaya";
            m.k.git([this.koltuklar[i].p], () => { m.durum = "oturuyor"; m.t = 8 + this.rng() * 14; m.k.oturuyor = true; m.k.bak(this.koltuklar[i].bak); });
          } else if (b.davranis !== "otur" && bos.length && this.rng() < 0.3) {
            const i = bos[Math.floor(this.rng() * bos.length)];
            this.koltuklar[i].dolu = true; m.koltuk = i; m.durum = "oturmaya";
            m.k.git([this.koltuklar[i].p], () => { m.durum = "oturuyor"; m.t = 5 + this.rng() * 6; m.k.bak(this.koltuklar[i].bak); });
          } else cik(m);
        }
      } else if (m.durum === "oturuyor") {
        m.t -= dt;
        if (m.t <= 0) {
          if (m.koltuk != null) this.koltuklar[m.koltuk].dolu = false;
          cik(m);
        }
      }
    }
    for (const m of this.musteriler.filter((x) => x.durum === "bitti")) this.scene.remove(m.k.grup);
    this.musteriler = this.musteriler.filter((x) => x.durum !== "bitti");
  }

  private etiketGuncelle(dt: number) {
    const w = this.kap.clientWidth, h = this.kap.clientHeight;
    const v = new THREE.Vector3();
    for (const e of this.etiketler) {
      if (e.obj) {
        e.obj.getWorldPosition(v);
        v.y += e.el.classList.contains("isim") ? 2 : 0.6;
        const gorunur = (e.el.classList.contains("cikis") ? this.iceride : !this.iceride || e.obj === this.oyuncu.grup) && e.obj.visible;
        e.el.style.display = gorunur ? "" : "none";
      } else if (e.pos) {
        e.yas! += dt;
        v.copy(e.pos); v.y += e.yas! * 0.8;
        e.el.style.opacity = String(Math.max(0, 1 - e.yas! / e.omur!));
      }
      v.project(this.kamera);
      e.el.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
    }
    for (const e of this.etiketler.filter((x) => x.omur && x.yas! > x.omur)) e.el.remove();
    this.etiketler = this.etiketler.filter((x) => !(x.omur && x.yas! > x.omur));
  }

  /** Test ve ekran görüntüsü için: döngüyü durdurup belli bir anı çizer. */
  durdur() { cancelAnimationFrame(this.animId); }
  ileriSar(saniye: number, adim = 1 / 30) { for (let t = 0; t < saniye; t += adim) this.adim(adim); this.renderer.render(this.scene, this.kamera); this.etiketGuncelle(0); }
  gunAyarla(g: number) { this.gun = g; }

  yokEt() {
    this.durdur();
    this.ro.disconnect();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    for (const e of this.etiketler) e.el.remove();
  }
}
