/**
 * Kuş bakışı şehir görünümü. Karakter yok: oyuncu haritayı kaydırır, yakınlaştırır ve
 * binaların üstündeki simgelere dokunarak o yerin sayfasını açar.
 * Binlerce bina tek çizimle (InstancedMesh) çizilir; şehir büyüse de akıcı kalır.
 */
import * as THREE from "three";
import { rngFrom } from "../engine/rng";
import { ANA_YOL, BLOK, type DukkanYeri, type Harita, type YerDurumu } from "./harita";

export interface SehirOlaylari {
  yerSecildi: (d: DukkanYeri) => void;
  bosaDokundu?: () => void;
  /** Kamera merkezinin üstünde olduğu ilçe değişince */
  ilceDegisti?: (ad: string) => void;
}

const KAT = 3.1;
const SIMGE_RENK: Record<YerDurumu, string> = { kiralik: "#d64541", benim: "#1f9d6b", oyuncu: "#2f6fb3", esnaf: "#7d8590" };

/** Konum işareti biçiminde simge dokusu */
function simgeDokusu(renk: string, isaret: string) {
  const c = document.createElement("canvas");
  c.width = 96; c.height = 120;
  const x = c.getContext("2d")!;
  x.shadowColor = "rgba(0,0,0,.35)"; x.shadowBlur = 8; x.shadowOffsetY = 3;
  x.fillStyle = renk;
  x.beginPath();
  x.arc(48, 44, 36, Math.PI * 0.82, Math.PI * 2.18);
  x.lineTo(48, 112);
  x.closePath();
  x.fill();
  x.shadowColor = "transparent";
  x.lineWidth = 5; x.strokeStyle = "#fff"; x.stroke();
  x.fillStyle = "#fff";
  x.font = "800 40px system-ui, sans-serif";
  x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(isaret, 48, 46);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Bina malzemesi: pencereler, vitrinler ve gökdelen camları dünya konumundan, gölgelendiricide çizilir. */
function binaMalzemesi() {
  const m = new THREE.MeshLambertMaterial({ color: "#ffffff" });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float aDukkan; attribute float aCam;
        varying vec3 vWP; varying vec3 vWN; varying float vDukkan; varying float vCam;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        mat4 bxM = modelMatrix * instanceMatrix;
        vWP = (bxM * vec4(transformed, 1.0)).xyz;
        vWN = normalize(mat3(bxM) * objectNormal);
        vDukkan = aDukkan; vCam = aCam;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vWP; varying vec3 vWN; varying float vDukkan; varying float vCam;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        if (abs(vWN.y) < 0.5) {
          float h = vWP.y;
          float u = abs(vWN.x) > 0.5 ? vWP.z : vWP.x;
          float fy = fract(h / ${KAT.toFixed(1)});
          float fx = fract(u / 2.6);
          if (vCam > 0.5) {
            bool serit = fy > 0.12 && fy < 0.9;
            diffuseColor.rgb = serit ? mix(diffuseColor.rgb, vec3(0.30, 0.46, 0.58), 0.55) : diffuseColor.rgb * 0.78;
          } else if (vDukkan > 0.5 && h < 3.0) {
            bool cam = h > 0.35 && h < 2.3 && fract(u / 4.2) > 0.1;
            diffuseColor.rgb = cam ? vec3(0.62, 0.78, 0.86) : (h > 2.3 ? vec3(0.78, 0.25, 0.22) : vec3(0.33, 0.27, 0.23));
          } else if (h > 0.6 && fy > 0.34 && fy < 0.8 && fx > 0.24 && fx < 0.76) {
            diffuseColor.rgb = vec3(0.55, 0.67, 0.76);
          }
        } else if (vWN.y > 0.5) {
          diffuseColor.rgb = vCam > 0.5 ? vec3(0.55, 0.6, 0.64) : diffuseColor.rgb * 0.8;
        }`);
  };
  return m;
}

export class Sehir {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private kamera: THREE.OrthographicCamera;
  private hedef = new THREE.Vector3(0, 0, 0);
  private yari = 70; // görünen alanın yarı yüksekliği
  private ray = new THREE.Raycaster();
  private simgeler: THREE.Sprite[] = [];
  private simgeDokulari = new Map<string, THREE.SpriteMaterial>();
  private durum = new Map<string, { durum: YerDurumu; isaret?: string }>();
  private secimKutusu: THREE.LineSegments;
  private arabalar: { m: THREE.InstancedMesh; yol: { x: number; z: number; dx: number; dz: number; uz: number; t: number; hiz: number }[] };
  private ilceEtiketleri: { el: HTMLElement; p: THREE.Vector3 }[] = [];
  private animId = 0;
  private saat = new THREE.Clock();
  private ro: ResizeObserver;
  private dokunuslar = new Map<number, { x: number; y: number }>();
  private surukle: { zemin: THREE.Vector3; x: number; y: number; hareket: number } | null = null;
  private sonIlce = "";
  private zemin = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(private kap: HTMLElement, private etiketKatmani: HTMLElement, private harita: Harita, private olay: SehirOlaylari) {
    const telefon = Math.min(window.innerWidth, window.innerHeight) < 700;
    this.renderer = new THREE.WebGLRenderer({ antialias: !telefon, powerPreference: "low-power" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, telefon ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    kap.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = "none";
    this.kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 4000);
    this.scene.background = new THREE.Color("#cfe6ee");
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#9b9a8a", 1.9));
    const gunes = new THREE.DirectionalLight("#fff3dc", 1.6);
    gunes.position.set(-300, 600, 200);
    this.scene.add(gunes);

    this.zeminKur();
    this.binalariKur();
    this.agaclariKur();
    this.arabalar = this.arabalariKur();
    this.simgeleriKur();
    this.ilceEtiketleriniKur();

    const kutu = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
    this.secimKutusu = new THREE.LineSegments(kutu, new THREE.LineBasicMaterial({ color: "#ffd54a" }));
    this.secimKutusu.visible = false;
    this.scene.add(this.secimKutusu);

    // Bahçelievler'den başla
    const b = harita.ilceler.find((d) => d.ad === "Bahçelievler") ?? harita.ilceler[0];
    this.hedef.set((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2);

    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.basla);
    el.addEventListener("pointermove", this.hareket);
    el.addEventListener("pointerup", this.bitir);
    el.addEventListener("pointercancel", this.bitir);
    el.addEventListener("wheel", (e) => { e.preventDefault(); this.yakinlas(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    this.ro = new ResizeObserver(() => this.boyut());
    this.ro.observe(kap);
    this.boyut();
    this.dongu();
  }

  // ---------- Sahne ----------

  private zeminKur() {
    const { en, boy } = this.harita.boyut;
    const asfalt = new THREE.Mesh(new THREE.PlaneGeometry(en + 400, boy + 400), new THREE.MeshLambertMaterial({ color: "#5f646b" }));
    asfalt.rotation.x = -Math.PI / 2;
    this.scene.add(asfalt);
    // Kaldırımlı bloklar
    const bloklar = this.harita.bloklar;
    const kaldirim = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.4, 1).translate(0, 0.2, 0), new THREE.MeshLambertMaterial({ color: "#d4d0c8" }), bloklar.length);
    const m = new THREE.Matrix4();
    bloklar.forEach((b, i) => { m.makeScale(BLOK, 1, BLOK).setPosition(b.x0 + BLOK / 2, 0, b.z0 + BLOK / 2); kaldirim.setMatrixAt(i, m); });
    this.scene.add(kaldirim);
    // Parklar
    const park = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.5, 1).translate(0, 0.25, 0), new THREE.MeshLambertMaterial({ color: "#7fb069" }), this.harita.parklar.length);
    this.harita.parklar.forEach((p, i) => { m.makeScale(p.en - 3, 1, p.boy - 3).setPosition(p.x, 0.05, p.z); park.setMatrixAt(i, m); });
    this.scene.add(park);
    // Bulvarlarda orta şerit
    const anaYollar = this.harita.yollar.filter((y) => y.ana);
    const serit = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.1, 1), new THREE.MeshLambertMaterial({ color: "#e8e2c8" }), anaYollar.length);
    anaYollar.forEach((y, i) => {
      const dikey = y.x0 === y.x1;
      m.makeScale(dikey ? 0.5 : y.x1 - y.x0, 1, dikey ? y.z1 - y.z0 : 0.5).setPosition((y.x0 + y.x1) / 2, 0.06, (y.z0 + y.z1) / 2);
      serit.setMatrixAt(i, m);
    });
    this.scene.add(serit);
  }

  private binalariKur() {
    const bl = this.harita.binalar;
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const dk = new Float32Array(bl.length), cam = new Float32Array(bl.length);
    bl.forEach((b, i) => { dk[i] = b.dukkanId ? 1 : 0; cam[i] = b.tur === "gokdelen" ? 1 : 0; });
    geo.setAttribute("aDukkan", new THREE.InstancedBufferAttribute(dk, 1));
    geo.setAttribute("aCam", new THREE.InstancedBufferAttribute(cam, 1));
    const im = new THREE.InstancedMesh(geo, binaMalzemesi(), bl.length);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    bl.forEach((b, i) => {
      const yuk = b.tur === "avm" ? b.kat * 4 : b.kat * KAT + 0.4;
      m.makeScale(b.en, yuk, b.boy).setPosition(b.x, 0.4, b.z);
      im.setMatrixAt(i, m);
      im.setColorAt(i, c.set(b.renk));
    });
    this.scene.add(im);
  }

  private agaclariKur() {
    const r = rngFrom(7);
    const yerler: THREE.Vector3[] = [];
    for (const p of this.harita.parklar) for (let i = 0; i < 14; i++) yerler.push(new THREE.Vector3(p.x + (r() - 0.5) * (p.en - 8), 0.5, p.z + (r() - 0.5) * (p.boy - 8)));
    // Bulvar kenarlarına ağaç dizisi
    for (const y of this.harita.yollar.filter((x) => x.ana)) {
      const dikey = y.x0 === y.x1, uz = dikey ? y.z1 - y.z0 : y.x1 - y.x0;
      for (let t = 6; t < uz; t += 13) for (const s of [-1, 1]) {
        const o = (ANA_YOL / 2 + 1.2) * s;
        yerler.push(dikey ? new THREE.Vector3(y.x0 + o, 0.4, y.z0 + t) : new THREE.Vector3(y.x0 + t, 0.4, y.z0 + o));
      }
    }
    const tac = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.7, 0), new THREE.MeshLambertMaterial({ color: "#4f8a3c", flatShading: true }), yerler.length);
    const m = new THREE.Matrix4();
    yerler.forEach((p, i) => { const s = 0.8 + r() * 0.6; m.makeScale(s, s * 1.15, s).setPosition(p.x, p.y + 2.4 * s, p.z); tac.setMatrixAt(i, m); });
    this.scene.add(tac);
  }

  private arabalariKur() {
    const r = rngFrom(11);
    const yollar = this.harita.yollar;
    const n = 260;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: "#fff" }), n);
    const renkler = ["#d64545", "#2f6fb3", "#f2efe6", "#2e3a48", "#e0a92e", "#9aa3ab", "#3c9a5f"];
    const c = new THREE.Color();
    const liste = [];
    for (let i = 0; i < n; i++) {
      const y = yollar[Math.floor(r() * yollar.length)];
      const dikey = y.x0 === y.x1, uz = dikey ? y.z1 - y.z0 : y.x1 - y.x0;
      const yon = r() < 0.5 ? 1 : -1;
      const serit = (y.ana ? 3.5 : 2) * yon;
      liste.push({ x: dikey ? y.x0 + serit : y.x0, z: dikey ? y.z0 : y.z0 + serit, dx: dikey ? 0 : yon, dz: dikey ? yon : 0, uz, t: r() * uz, hiz: (y.ana ? 14 : 8) * (0.7 + r() * 0.5) });
      im.setColorAt(i, c.set(renkler[Math.floor(r() * renkler.length)]));
    }
    this.scene.add(im);
    return { m: im, yol: liste };
  }

  private simgeleriKur() {
    for (const d of this.harita.dukkanlar) {
      const s = new THREE.Sprite(this.simgeMalzemesi(d.esnaf ? "esnaf" : "kiralik", d.esnaf?.ad[0]));
      s.center.set(0.5, 0);
      s.position.set(d.x, d.y, d.z);
      s.userData.dukkan = d;
      this.scene.add(s);
      this.simgeler.push(s);
    }
  }

  private simgeMalzemesi(durum: YerDurumu, isaret?: string) {
    const i = isaret ?? { kiralik: "+", benim: "★", oyuncu: "●", esnaf: "•" }[durum];
    const anahtar = durum + i;
    let m = this.simgeDokulari.get(anahtar);
    if (!m) {
      m = new THREE.SpriteMaterial({ map: simgeDokusu(SIMGE_RENK[durum], i), sizeAttenuation: false, depthTest: false, transparent: true });
      this.simgeDokulari.set(anahtar, m);
    }
    return m;
  }

  private ilceEtiketleriniKur() {
    for (const d of this.harita.ilceler) {
      const el = document.createElement("div");
      el.className = "ilce-etiket";
      el.textContent = d.ad;
      this.etiketKatmani.appendChild(el);
      this.ilceEtiketleri.push({ el, p: new THREE.Vector3((d.x0 + d.x1) / 2, 0, (d.z0 + d.z1) / 2) });
    }
  }

  // ---------- Dışarıya açık ----------

  /** Dükkân yerlerinin durumunu (kimin elinde) günceller. Listede olmayanlar haritanın varsayılanına döner. */
  durumlar(liste: { id: string; durum: YerDurumu; isaret?: string }[]) {
    this.durum = new Map(liste.map((x) => [x.id, x]));
    for (const s of this.simgeler) {
      const d = s.userData.dukkan as DukkanYeri;
      const x = this.durum.get(d.id);
      s.material = x ? this.simgeMalzemesi(x.durum, x.isaret) : this.simgeMalzemesi(d.esnaf ? "esnaf" : "kiralik", d.esnaf?.ad[0]);
      s.renderOrder = x?.durum === "benim" ? 3 : x?.durum === "oyuncu" ? 2 : d.esnaf ? 0 : 1;
    }
  }

  odakla(dukkanId: string, yakin = true) {
    const d = this.harita.dukkanlar.find((x) => x.id === dukkanId);
    if (!d) return;
    this.hedef.set(d.x, 0, d.z);
    if (yakin) this.yari = Math.min(this.yari, 45);
    this.sec(d);
    this.boyut();
  }

  sec(d: DukkanYeri | null) {
    if (!d) { this.secimKutusu.visible = false; return; }
    const b = this.harita.binalar[d.binaId];
    const yuk = b.tur === "avm" ? b.kat * 4 : b.kat * KAT + 0.4;
    this.secimKutusu.scale.set(b.en + 0.6, yuk + 0.6, b.boy + 0.6);
    this.secimKutusu.position.set(b.x, 0.2, b.z);
    this.secimKutusu.visible = true;
  }

  yakinlas(k: number) { this.yari = THREE.MathUtils.clamp(this.yari / k, 22, 420); this.boyut(); }

  // ---------- Giriş: kaydırma, yakınlaştırma, dokunma ----------

  private zeminNoktasi(x: number, y: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.kamera);
    return this.ray.ray.intersectPlane(this.zemin, new THREE.Vector3()) ?? new THREE.Vector3();
  }

  private basla = (e: PointerEvent) => {
    this.renderer.domElement.setPointerCapture(e.pointerId);
    this.dokunuslar.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.dokunuslar.size === 1) this.surukle = { zemin: this.zeminNoktasi(e.clientX, e.clientY), x: e.clientX, y: e.clientY, hareket: 0 };
    else this.surukle = null;
  };

  private hareket = (e: PointerEvent) => {
    const onceki = this.dokunuslar.get(e.pointerId);
    if (!onceki) return;
    if (this.dokunuslar.size === 2) {
      const [a, b] = [...this.dokunuslar.values()];
      const d0 = Math.hypot(a.x - b.x, a.y - b.y);
      this.dokunuslar.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a2, b2] = [...this.dokunuslar.values()];
      const d1 = Math.hypot(a2.x - b2.x, a2.y - b2.y);
      if (d0 > 0) this.yakinlas(d1 / d0);
      return;
    }
    this.dokunuslar.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!this.surukle) return;
    this.surukle.hareket = Math.max(this.surukle.hareket, Math.hypot(e.clientX - this.surukle.x, e.clientY - this.surukle.y));
    if (this.surukle.hareket < 6) return;
    const p = this.zeminNoktasi(e.clientX, e.clientY);
    this.hedef.add(this.surukle.zemin.clone().sub(p));
    this.sinirla();
    this.kameraKonumla();
  };

  private bitir = (e: PointerEvent) => {
    const s = this.surukle;
    this.dokunuslar.delete(e.pointerId);
    if (this.dokunuslar.size === 0) this.surukle = null;
    if (s && s.hareket < 6) this.dokun(e.clientX, e.clientY);
  };

  private dokun(x: number, y: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.kamera);
    const gorunen = this.simgeler.filter((s) => s.visible);
    const hit = this.ray.intersectObjects(gorunen, false).sort((a, b) => b.object.renderOrder - a.object.renderOrder)[0];
    if (hit) {
      const d = hit.object.userData.dukkan as DukkanYeri;
      this.sec(d);
      this.olay.yerSecildi(d);
    } else { this.sec(null); this.olay.bosaDokundu?.(); }
  }

  private sinirla() {
    const { en, boy } = this.harita.boyut;
    this.hedef.x = THREE.MathUtils.clamp(this.hedef.x, -en / 2, en / 2);
    this.hedef.z = THREE.MathUtils.clamp(this.hedef.z, -boy / 2, boy / 2);
  }

  // ---------- Döngü ----------

  private kameraKonumla() {
    const h = this.hedef;
    this.kamera.position.set(h.x + 300, h.y + 520, h.z + 300);
    this.kamera.lookAt(h);
    this.kamera.updateMatrixWorld();
  }

  private boyut() {
    const w = this.kap.clientWidth, h = this.kap.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    const a = w / h;
    this.kamera.left = -this.yari * a; this.kamera.right = this.yari * a;
    this.kamera.top = this.yari; this.kamera.bottom = -this.yari;
    this.kamera.updateProjectionMatrix();
    this.kameraKonumla();
    // Simgeler ekranda hep aynı boyda kalsın
    const px = (34 * 2 * this.yari) / h; // 34 piksellik simge, dünya biriminde
    for (const s of this.simgeler) s.scale.set(px * 0.8, px, 1);
  }

  private dongu = () => {
    this.animId = requestAnimationFrame(this.dongu);
    this.adim(Math.min(this.saat.getDelta(), 0.05));
    this.renderer.render(this.scene, this.kamera);
  };

  private adim(dt: number) {
    // Arabalar
    const m = new THREE.Matrix4();
    const a = this.arabalar;
    a.yol.forEach((c, i) => {
      c.t = (c.t + c.hiz * dt) % c.uz;
      const t = c.dx + c.dz > 0 ? c.t : c.uz - c.t;
      const x = c.dx ? c.x + t : c.x, z = c.dz ? c.z + t : c.z;
      m.makeScale(c.dx ? 3.6 : 1.7, 1.4, c.dz ? 3.6 : 1.7).setPosition(x, 0, z);
      a.m.setMatrixAt(i, m);
    });
    a.m.instanceMatrix.needsUpdate = true;

    // Uzaktan bakınca yalnızca önemli simgeler: senin dükkânın, oyuncular; yaklaşınca hepsi
    const uzak = this.yari > 150, orta = this.yari > 75;
    for (const s of this.simgeler) {
      const d = s.userData.dukkan as DukkanYeri;
      const x = this.durum.get(d.id)?.durum;
      s.visible = x === "benim" || (!uzak && x === "oyuncu") || (!orta && (!d.esnaf || x !== undefined)) || this.yari < 48;
    }

    // İlçe etiketleri
    const w = this.kap.clientWidth, h = this.kap.clientHeight;
    const v = new THREE.Vector3();
    for (const e of this.ilceEtiketleri) {
      v.copy(e.p).project(this.kamera);
      e.el.style.transform = `translate(-50%,-50%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
      e.el.style.opacity = this.yari > 90 ? "1" : "0";
    }
    const ilce = this.harita.ilceler.find((d) => this.hedef.x >= d.x0 - 7 && this.hedef.x < d.x1 - 7 && this.hedef.z >= d.z0 - 7 && this.hedef.z < d.z1 - 7);
    if (ilce && ilce.ad !== this.sonIlce) { this.sonIlce = ilce.ad; this.olay.ilceDegisti?.(ilce.ad); }
  }

  /** Test ve ekran görüntüsü için */
  durdur() { cancelAnimationFrame(this.animId); }
  ciz(dt = 0) { this.adim(dt); this.renderer.render(this.scene, this.kamera); }
  get gorunum() { return { hedef: this.hedef.clone(), yari: this.yari }; }
  set gorunum(g: { hedef: THREE.Vector3; yari: number }) { this.hedef.copy(g.hedef); this.yari = g.yari; this.boyut(); }

  yokEt() {
    this.durdur();
    this.ro.disconnect();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    for (const e of this.ilceEtiketleri) e.el.remove();
  }
}
