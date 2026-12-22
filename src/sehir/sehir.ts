/**
 * Kuş bakışı şehir görünümü. Karakter yok: oyuncu haritayı kaydırır, yakınlaştırır ve
 * binaların üstündeki simgelere dokunarak o yerin sayfasını açar.
 * Binlerce bina tek çizimle (InstancedMesh) çizilir; şehir büyüse de akıcı kalır.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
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

/** Bina malzemesi: pencereler, balkonlar, vitrinler, tabelalar ve gökdelen camları
 * dokusuz, gölgelendiricide bina başına tohumla çizilir. Binlerce bina tek çizimde kalır. */
function binaMalzemesi() {
  const m = new THREE.MeshLambertMaterial({ color: "#ffffff" });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float aDukkan; attribute float aCam; attribute float aTohum; attribute float aOn;
        varying vec3 vWP; varying vec3 vWN; varying vec3 vYer; varying vec3 vOl;
        varying float vDukkan; varying float vCam; varying float vTohum; varying float vOn;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        mat4 bxM = modelMatrix * instanceMatrix;
        vWP = (bxM * vec4(transformed, 1.0)).xyz;
        vWN = normalize(mat3(bxM) * objectNormal);
        vYer = position;
        vOl = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vDukkan = aDukkan; vCam = aCam; vTohum = aTohum; vOn = aOn;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vWP; varying vec3 vWN; varying vec3 vYer; varying vec3 vOl;
        varying float vDukkan; varying float vCam; varying float vTohum; varying float vOn;
        float hs(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        vec3 tabelaRengi(float t) {
          if (t < 0.17) return vec3(0.80, 0.18, 0.16);
          if (t < 0.34) return vec3(0.10, 0.48, 0.36);
          if (t < 0.5) return vec3(0.13, 0.33, 0.62);
          if (t < 0.67) return vec3(0.93, 0.55, 0.12);
          if (t < 0.84) return vec3(0.45, 0.22, 0.52);
          return vec3(0.12, 0.15, 0.2);
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 taban = diffuseColor.rgb;
        vec3 col = taban;
        if (abs(vWN.y) < 0.5) {
          bool xYuz = abs(vWN.x) > 0.5;
          float gen = xYuz ? vOl.z : vOl.x;
          float u = (xYuz ? vYer.z : vYer.x) * gen;          // yüzün ortasından uzaklık
          float h = vYer.y * vOl.y;                           // binanın tabanından yükseklik
          float top = vOl.y;
          float kenar = gen * 0.5 - abs(u);
          bool on = (vOn > 0.5 && vOn < 1.5 && vWN.z < -0.5) || (vOn > 1.5 && vOn < 2.5 && vWN.z > 0.5)
                 || (vOn > 2.5 && vOn < 3.5 && vWN.x < -0.5) || (vOn > 3.5 && vWN.x > 0.5);
          if (vCam > 1.5) {
            // AVM: açık renk paneller, iki cam şerit, büyük tabela, cam giriş
            float bant = fract(h / 4.0);
            col = taban * (bant < 0.06 ? 0.86 : 1.0);
            if (h > top - 2.6 && h < top - 0.6 && abs(u) < gen * 0.3) col = tabelaRengi(vTohum);
            else if ((h > 4.6 && h < 6.6) || (h > 9.0 && h < 10.6)) col = mix(vec3(0.36, 0.5, 0.6), vec3(0.72, 0.84, 0.9), fract(u / 3.0) > 0.08 ? 0.5 : 0.0);
            if (on && h < 3.6 && abs(u) < gen * 0.22) col = fract(u / 2.0) < 0.05 ? vec3(0.2) : mix(vec3(0.4, 0.5, 0.56), vec3(0.85, 0.9, 0.92), h / 3.6);
          } else if (vCam > 0.5) {
            // Gökdelen: giydirme cephe, dikmeler, kat bantları, gökyüzü yansıması
            float fx = fract(u / 1.8), fy = fract(vWP.y / 3.6);
            float panel = hs(vec3(floor(u / 1.8), floor(vWP.y / 3.6), vTohum));
            vec3 cam = mix(taban * 0.85, vec3(0.80, 0.90, 0.97), clamp(vWP.y / 220.0 + 0.1, 0.0, 0.55));
            cam *= 0.92 + panel * 0.14;
            cam += vec3(0.12) * step(0.86, fract((u + vWP.y) * 0.035 + vTohum));
            col = cam;
            if (fx < 0.07) col = vec3(0.70, 0.75, 0.80);
            if (fy < 0.12) col = mix(taban * 0.5, vec3(0.3, 0.35, 0.4), 0.5);
            if (vWP.y < 5.4) col = fract(u / 2.4) < 0.05 ? vec3(0.18) : vec3(0.30, 0.38, 0.44);
            if (h > top - 1.2) col = vec3(0.78, 0.8, 0.83);
          } else {
            float fy = fract(h / ${KAT.toFixed(1)});
            float kat = floor(h / ${KAT.toFixed(1)});
            float n = max(1.0, floor(gen / 2.7));
            float cx = (u / gen + 0.5) * n;
            float fx = fract(cx), sut = floor(cx);
            float r = hs(vec3(sut, kat, vTohum * 31.0));
            bool balkonlu = hs(vec3(sut, 1.0, vTohum)) < 0.4 && !xYuz && n > 1.5;
            col = taban;
            if (fy < 0.07) col = taban * 0.86;                          // kat silmesi
            if (h > 0.9 + (vDukkan > 0.5 ? 2.1 : 0.0)) {
              if (fx > 0.17 && fx < 0.83 && fy > 0.26 && fy < 0.86) col = min(taban * 1.12, vec3(1.0)); // pencere kasası
              if (fx > 0.21 && fx < 0.79 && fy > 0.31 && fy < 0.82) {
                vec3 cam = mix(vec3(0.36, 0.48, 0.58), vec3(0.70, 0.82, 0.90), (fy - 0.31) * 1.9);
                if (r < 0.14) cam = vec3(0.86, 0.79, 0.66);             // perde
                else if (r < 0.22) cam = vec3(0.2, 0.24, 0.28);        // açık pencere
                col = cam;
              }
              if (balkonlu && fy > 0.03 && fy < 0.31 && fx > 0.06 && fx < 0.94) col = fy > 0.26 ? vec3(0.92, 0.92, 0.9) : taban * 0.68;
            }
            if (h < 0.9 && !(vDukkan > 0.5 && on)) col = taban * 0.72;   // taş subasman
            if (h > top - 0.45) col = taban * 0.9;                       // saçak
            if (vDukkan > 0.5 && on && h < 3.0) {
              if (h < 0.25) col = vec3(0.26, 0.25, 0.25);
              else if (h > 2.35) col = h < 2.45 ? vec3(0.95) : tabelaRengi(vTohum);
              else {
                col = mix(vec3(0.38, 0.47, 0.52), vec3(0.80, 0.88, 0.92), smoothstep(0.25, 2.35, h));
                col = mix(col, vec3(0.98, 0.86, 0.6), 0.22 * (1.0 - h / 2.35));      // içerisi aydınlık
                col += vec3(0.1) * step(0.82, fract((u + h) * 0.3));
                if (fract(u / 2.2 + 0.5) < 0.05) col = vec3(0.18);
                if (abs(u) < 0.7 && h < 2.1) col = vec3(0.17, 0.21, 0.24);
              }
            }
            if (kenar < 0.3) col *= 0.9;
          }
          col *= mix(0.74, 1.0, smoothstep(0.0, 5.0, vWP.y));            // zemine yakın gölge
        } else if (vWN.y > 0.5) {
          float ex = (0.5 - abs(vYer.x)) * vOl.x, ez = (0.5 - abs(vYer.z)) * vOl.z;
          float e = min(ex, ez);
          float gr = hs(floor(vWP * 1.3)) * 0.06;
          if (vCam > 0.5 && vCam < 1.5) {
            col = vec3(0.44, 0.47, 0.5) + gr;
            float rr = length(vec2(vYer.x * vOl.x, vYer.z * vOl.z));
            float rad = min(vOl.x, vOl.z) * 0.3;
            if (vTohum > 0.55 && abs(rr - rad) < 0.35) col = vec3(0.95, 0.8, 0.25);
            if (e < 0.6) col = vec3(0.76, 0.78, 0.8);
          } else {
            col = (vCam > 1.5 ? vec3(0.72, 0.73, 0.74) : vec3(0.66, 0.64, 0.6)) + gr;
            if (e < 0.45) col = taban * 0.95;
            else if (e < 0.6) col = taban * 0.7;
          }
        }
        diffuseColor.rgb = col;`);
  };
  return m;
}

/** Tenteler: beyaz çizgili, bina başına renkli */
function tenteMalzemesi() {
  const m = new THREE.MeshLambertMaterial({ color: "#ffffff", side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vU;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvU = position.x * length(instanceMatrix[0].xyz);");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vU;")
      .replace("#include <color_fragment>", "#include <color_fragment>\nif (fract(vU / 1.1) > 0.5) diffuseColor.rgb = vec3(0.97, 0.96, 0.93);");
  };
  return m;
}

const YON_KOD: Record<string, number> = { kuzey: 1, guney: 2, bati: 3, dogu: 4 };
const YON_ACI: Record<string, number> = { kuzey: Math.PI, guney: 0, bati: -Math.PI / 2, dogu: Math.PI / 2 };
const TENTE = ["#c0392b", "#1e8449", "#d68910", "#1f618d", "#7d3c98", "#a04000", "#117a65"];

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
  private avlular: { x: number; z: number }[] = [];
  private animId = 0;
  private saat = new THREE.Clock();
  private ro: ResizeObserver;
  private dokunuslar = new Map<number, { x: number; y: number }>();
  private surukle: { zemin: THREE.Vector3; x: number; y: number; hareket: number } | null = null;
  private sonIlce = "";
  private zemin = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private gunes!: THREE.DirectionalLight;

  constructor(private kap: HTMLElement, private etiketKatmani: HTMLElement, private harita: Harita, private olay: SehirOlaylari) {
    const telefon = Math.min(window.innerWidth, window.innerHeight) < 700;
    this.renderer = new THREE.WebGLRenderer({ antialias: !telefon, powerPreference: "low-power" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, telefon ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    kap.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = "none";
    this.kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 4000);
    this.scene.background = new THREE.Color("#bcd9e4");
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.add(new THREE.HemisphereLight("#eef4ff", "#8a8270", 1.25));
    const gunes = new THREE.DirectionalLight("#ffeed0", 2.7);
    gunes.castShadow = true;
    gunes.shadow.mapSize.set(telefon ? 1024 : 2048, telefon ? 1024 : 2048);
    gunes.shadow.bias = -0.0004;
    gunes.shadow.normalBias = 0.25;
    gunes.shadow.camera.near = 1; gunes.shadow.camera.far = 1600;
    this.gunes = gunes;
    this.scene.add(gunes, gunes.target);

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
    const m = new THREE.Matrix4();
    // Şehrin dışı çayır, şehir asfalt
    const cayir = new THREE.Mesh(new THREE.PlaneGeometry(en + 3000, boy + 3000), new THREE.MeshLambertMaterial({ color: "#9fbd7f" }));
    cayir.rotation.x = -Math.PI / 2; cayir.position.y = -0.05; cayir.receiveShadow = true;
    this.scene.add(cayir);
    const asfalt = new THREE.Mesh(new THREE.PlaneGeometry(en + 30, boy + 30), new THREE.MeshLambertMaterial({ color: "#5d6269" }));
    asfalt.rotation.x = -Math.PI / 2; asfalt.receiveShadow = true;
    this.scene.add(asfalt);
    // Kaldırımlı bloklar ve iç avlular
    const bloklar = this.harita.bloklar;
    const kaldirim = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.4, 1).translate(0, 0.2, 0), new THREE.MeshLambertMaterial({ color: "#d9d4ca" }), bloklar.length);
    kaldirim.receiveShadow = true;
    bloklar.forEach((b, i) => { m.makeScale(BLOK, 1, BLOK).setPosition(b.x0 + BLOK / 2, 0, b.z0 + BLOK / 2); kaldirim.setMatrixAt(i, m); });
    this.scene.add(kaldirim);
    const parkVar = new Set(this.harita.parklar.map((p) => `${Math.round(p.x)},${Math.round(p.z)}`));
    const avlular = bloklar.map((b) => ({ x: b.x0 + BLOK / 2, z: b.z0 + BLOK / 2 }))
      .filter((c) => !parkVar.has(`${Math.round(c.x)},${Math.round(c.z)}`) && !this.harita.binalar.some((b) => Math.abs(b.x - c.x) < 11 && Math.abs(b.z - c.z) < 11));
    this.avlular = avlular;
    const avlu = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.1, 1), new THREE.MeshLambertMaterial({ color: "#8fb573" }), avlular.length);
    avlu.receiveShadow = true;
    avlular.forEach((c, i) => { m.makeScale(BLOK - 25, 1, BLOK - 25).setPosition(c.x, 0.45, c.z); avlu.setMatrixAt(i, m); });
    this.scene.add(avlu);
    // Parklar: çim, yürüyüş yolu ve havuz
    const parklar = this.harita.parklar;
    const park = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.5, 1).translate(0, 0.25, 0), new THREE.MeshLambertMaterial({ color: "#7fb36a" }), parklar.length);
    const patika = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.1, 1), new THREE.MeshLambertMaterial({ color: "#e3d6b8" }), parklar.length * 2);
    const havuz = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 0.2, 24), new THREE.MeshLambertMaterial({ color: "#6fb4d2" }), parklar.length);
    park.receiveShadow = true; patika.receiveShadow = true;
    parklar.forEach((p, i) => {
      m.makeScale(p.en - 3, 1, p.boy - 3).setPosition(p.x, 0.05, p.z); park.setMatrixAt(i, m);
      m.makeScale(p.en - 3, 1, 2.4).setPosition(p.x, 0.6, p.z); patika.setMatrixAt(i * 2, m);
      m.makeScale(2.4, 1, p.boy - 3).setPosition(p.x, 0.6, p.z); patika.setMatrixAt(i * 2 + 1, m);
      m.makeScale(5, 1, 5).setPosition(p.x, 0.65, p.z); havuz.setMatrixAt(i, m);
    });
    this.scene.add(park, patika, havuz);
    // Yol çizgileri: bulvarda orta şerit, sokaklarda kesikli çizgi, kavşaklarda yaya geçidi
    const cizgiler: THREE.Matrix4[] = [];
    const xYollar = this.harita.yollar.filter((y) => y.x0 === y.x1), zYollar = this.harita.yollar.filter((y) => y.z0 === y.z1);
    for (const y of this.harita.yollar) {
      const dikey = y.x0 === y.x1, uz = dikey ? y.z1 - y.z0 : y.x1 - y.x0;
      if (y.ana) cizgiler.push(new THREE.Matrix4().makeScale(dikey ? 0.5 : uz, 1, dikey ? uz : 0.5).setPosition((y.x0 + y.x1) / 2, 0.03, (y.z0 + y.z1) / 2));
      else for (let t = 2; t < uz; t += 6) cizgiler.push(new THREE.Matrix4().makeScale(dikey ? 0.25 : 2.4, 1, dikey ? 2.4 : 0.25).setPosition(dikey ? y.x0 : y.x0 + t, 0.03, dikey ? y.z0 + t : y.z0));
    }
    for (const xv of xYollar) for (const zy of zYollar) {
      const gx = xv.genislik, gz = zy.genislik, cx = xv.x0, cz = zy.z0;
      for (const s of [-1, 1]) {
        for (let k = -gx / 2 + 1; k <= gx / 2 - 1; k += 1.3) cizgiler.push(new THREE.Matrix4().makeScale(0.65, 1, 2.2).setPosition(cx + k, 0.03, cz + s * (gz / 2 + 1.6)));
        for (let k = -gz / 2 + 1; k <= gz / 2 - 1; k += 1.3) cizgiler.push(new THREE.Matrix4().makeScale(2.2, 1, 0.65).setPosition(cx + s * (gx / 2 + 1.6), 0.03, cz + k));
      }
    }
    const cizgi = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.06, 1), new THREE.MeshLambertMaterial({ color: "#ecebe4" }), cizgiler.length);
    cizgi.receiveShadow = true;
    cizgiler.forEach((x, i) => cizgi.setMatrixAt(i, x));
    this.scene.add(cizgi);
  }

  private binalariKur() {
    const r = rngFrom(21);
    // Çizilecek kütleler: haritadaki binalar + gökdelenlerin kademeli üst katları
    type Kutle = { x: number; y: number; z: number; en: number; boy: number; yuk: number; renk: string; dukkan: number; cam: number; tohum: number; on: number };
    const kutleler: Kutle[] = [];
    const kutuDonanim: { m: THREE.Matrix4; c: string }[] = [];
    const depolar: THREE.Matrix4[] = [];
    const tenteler: { m: THREE.Matrix4; c: string }[] = [];
    const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ");
    for (const b of this.harita.binalar) {
      const yuk = b.tur === "avm" ? b.kat * 4 : b.kat * KAT + 0.4;
      const tohum = (Math.sin(b.id * 91.7) * 43758.5453) % 1;
      const t = Math.abs(tohum);
      kutleler.push({ x: b.x, y: 0.4, z: b.z, en: b.en, boy: b.boy, yuk, renk: b.renk, dukkan: b.dukkanId ? 1 : 0, cam: b.tur === "gokdelen" ? 1 : b.tur === "avm" ? 2 : 0, tohum: t, on: b.on ? YON_KOD[b.on] : 0 });
      const ust = 0.4 + yuk;
      if (b.tur === "gokdelen") {
        // Kademeli üst bölümler ve anten
        let en = b.en, boy = b.boy, y = ust;
        const kademe = 1 + Math.floor(r() * 2);
        for (let k = 0; k < kademe; k++) {
          en *= 0.72; boy *= 0.72;
          const h = KAT * (2 + Math.floor(r() * 4));
          kutleler.push({ x: b.x, y, z: b.z, en, boy, yuk: h, renk: b.renk, dukkan: 0, cam: 1, tohum: t, on: 0 });
          y += h;
        }
        if (r() < 0.6) kutuDonanim.push({ m: new THREE.Matrix4().makeScale(0.35, 8 + r() * 10, 0.35).setPosition(b.x, y, b.z), c: "#c9ccd0" });
        else kutuDonanim.push({ m: new THREE.Matrix4().makeScale(en * 0.5, 2.2, boy * 0.5).setPosition(b.x, y, b.z), c: "#8d949b" });
      } else if (b.tur === "apartman") {
        // Çatı: asansör kulesi, su depoları, klimalar
        const ox = (r() - 0.5) * (b.en - 4), oz = (r() - 0.5) * (b.boy - 4);
        kutuDonanim.push({ m: new THREE.Matrix4().makeScale(2.4, 2.4, 2.2).setPosition(b.x + ox, ust, b.z + oz), c: new THREE.Color(b.renk).multiplyScalar(0.88).getStyle() });
        const dn = 1 + Math.floor(r() * 2);
        for (let k = 0; k < dn; k++) depolar.push(new THREE.Matrix4().makeScale(0.75, 1.5, 0.75).setPosition(b.x + (r() - 0.5) * (b.en - 3), ust, b.z + (r() - 0.5) * (b.boy - 3)));
        const kn = Math.floor(r() * 3);
        for (let k = 0; k < kn; k++) kutuDonanim.push({ m: new THREE.Matrix4().makeScale(0.9, 0.6, 0.7).setPosition(b.x + (r() - 0.5) * (b.en - 2), ust, b.z + (r() - 0.5) * (b.boy - 2)), c: "#b5b8bb" });
        if (r() < 0.3) for (let k = 0; k < 3; k++) kutuDonanim.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(b.x - b.en * 0.25 + k * 1.3, ust + 0.3, b.z + b.boy * 0.22), q.setFromEuler(e.set(0, 0, 0.35)), new THREE.Vector3(1.1, 0.12, 2)), c: "#2c3e5a" });
      } else if (b.tur === "avm") {
        for (let k = 0; k < 6; k++) kutuDonanim.push({ m: new THREE.Matrix4().makeScale(2.2, 1.2, 1.6).setPosition(b.x + (r() - 0.5) * (b.en - 6), ust, b.z + (r() - 0.5) * (b.boy - 6)), c: "#a9adb1" });
        kutuDonanim.push({ m: new THREE.Matrix4().makeScale(b.en * 0.3, 1.4, b.boy * 0.3).setPosition(b.x, ust, b.z), c: "#9cc3d6" });
      }
      // Dükkânın önünde tente
      if (b.dukkanId && b.on && b.tur !== "avm") {
        const yatay = b.on === "kuzey" || b.on === "guney";
        const gen = (yatay ? b.en : b.boy) - 1;
        const p = new THREE.Vector3(b.x, 0.4 + 2.35, b.z);
        if (b.on === "kuzey") p.z -= b.boy / 2; else if (b.on === "guney") p.z += b.boy / 2; else if (b.on === "bati") p.x -= b.en / 2; else p.x += b.en / 2;
        q.setFromEuler(e.set(0.42, YON_ACI[b.on], 0));
        tenteler.push({ m: new THREE.Matrix4().compose(p, q, new THREE.Vector3(gen, 1, 1.5)), c: TENTE[Math.floor(t * 997) % TENTE.length] });
      }
    }

    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const n = kutleler.length;
    const ek = (ad: string, f: (k: Kutle) => number) => geo.setAttribute(ad, new THREE.InstancedBufferAttribute(Float32Array.from(kutleler, f), 1));
    ek("aDukkan", (k) => k.dukkan); ek("aCam", (k) => k.cam); ek("aTohum", (k) => k.tohum); ek("aOn", (k) => k.on);
    const im = new THREE.InstancedMesh(geo, binaMalzemesi(), n);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    kutleler.forEach((k, i) => { m.makeScale(k.en, k.yuk, k.boy).setPosition(k.x, k.y, k.z); im.setMatrixAt(i, m); im.setColorAt(i, c.set(k.renk)); });
    im.castShadow = im.receiveShadow = true;
    this.scene.add(im);

    const don = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: "#fff" }), kutuDonanim.length);
    kutuDonanim.forEach((d, i) => { don.setMatrixAt(i, d.m); don.setColorAt(i, c.set(d.c)); });
    don.castShadow = don.receiveShadow = true;
    const dep = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: "#e9ecee" }), depolar.length);
    depolar.forEach((d, i) => dep.setMatrixAt(i, d));
    dep.castShadow = true;
    const ten = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 1).translate(0, 0, 0.5), tenteMalzemesi(), tenteler.length);
    tenteler.forEach((d, i) => { ten.setMatrixAt(i, d.m); ten.setColorAt(i, c.set(d.c)); });
    ten.castShadow = true;
    this.scene.add(don, dep, ten);
  }

  private agaclariKur() {
    const r = rngFrom(7);
    const yerler: THREE.Vector3[] = [];
    for (const p of this.harita.parklar) for (let i = 0; i < 16; i++) {
      let x = (r() - 0.5) * (p.en - 8), z = (r() - 0.5) * (p.boy - 8);
      if (Math.abs(x) < 2.5) x += 4 * Math.sign(x || 1);
      if (Math.abs(z) < 2.5) z += 4 * Math.sign(z || 1);
      yerler.push(new THREE.Vector3(p.x + x, 0.5, p.z + z));
    }
    for (const a of this.avlular) for (let i = 0; i < 3; i++) yerler.push(new THREE.Vector3(a.x + (r() - 0.5) * 14, 0.5, a.z + (r() - 0.5) * 14));
    // Bulvar kenarlarına ağaç dizisi
    for (const y of this.harita.yollar.filter((x) => x.ana)) {
      const dikey = y.x0 === y.x1, uz = dikey ? y.z1 - y.z0 : y.x1 - y.x0;
      for (let t = 6; t < uz; t += 13) for (const s of [-1, 1]) {
        const o = (ANA_YOL / 2 + 1.2) * s;
        yerler.push(dikey ? new THREE.Vector3(y.x0 + o, 0.4, y.z0 + t) : new THREE.Vector3(y.x0 + t, 0.4, y.z0 + o));
      }
    }
    // Şehrin çevresinde koru
    const { en, boy } = this.harita.boyut;
    for (let i = 0; i < 900; i++) {
      const x = (r() - 0.5) * (en + 700), z = (r() - 0.5) * (boy + 700);
      if (Math.abs(x) < en / 2 + 25 && Math.abs(z) < boy / 2 + 25) continue;
      yerler.push(new THREE.Vector3(x, 0, z));
    }
    const yesil = ["#4f8a3c", "#5e9a45", "#3f7a37", "#6aa04a", "#47803f"];
    const tac = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.7, 1), new THREE.MeshLambertMaterial({ color: "#fff", flatShading: true }), yerler.length);
    const govde = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.3, 1, 6).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: "#7a5a3c" }), yerler.length);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    yerler.forEach((p, i) => {
      const s = 0.8 + r() * 0.6;
      m.makeScale(s, s * 1.15, s).setPosition(p.x, p.y + 2.6 * s, p.z); tac.setMatrixAt(i, m);
      tac.setColorAt(i, c.set(yesil[Math.floor(r() * yesil.length)]));
      m.makeScale(s, 1.4 * s, s).setPosition(p.x, p.y, p.z); govde.setMatrixAt(i, m);
    });
    tac.castShadow = govde.castShadow = true;
    this.scene.add(tac, govde);
  }

  private arabalariKur() {
    const r = rngFrom(11);
    const yollar = this.harita.yollar;
    const n = 300;
    // Gövde + kabin + koyu camlar tek geometri
    const govde = new THREE.BoxGeometry(1.7, 0.75, 3.8).translate(0, 0.55, 0);
    const kabin = new THREE.BoxGeometry(1.5, 0.6, 2).translate(0, 1.2, -0.2);
    const geo = mergeGeometries([govde, kabin]);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: "#fff" }), n);
    const renkler = ["#d64545", "#2f6fb3", "#f2efe6", "#2e3a48", "#e0a92e", "#9aa3ab", "#3c9a5f", "#f2efe6", "#1b1f24"];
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
    // Taksiler ve dolmuşlar: biraz sarı
    for (let i = 0; i < n; i += 7) im.setColorAt(i, c.set("#f2c230"));
    im.castShadow = true;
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
    // Gölge yalnızca görünen bölge için hesaplanır
    const g = this.gunes, k = this.yari * 1.9;
    g.position.set(h.x - 260, 520, h.z + 280);
    g.target.position.copy(h);
    g.target.updateMatrixWorld();
    const sc = g.shadow.camera;
    sc.left = -k; sc.right = k; sc.top = k; sc.bottom = -k;
    sc.updateProjectionMatrix();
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
      m.makeRotationY(c.dx > 0 ? Math.PI / 2 : c.dx < 0 ? -Math.PI / 2 : c.dz > 0 ? 0 : Math.PI).setPosition(x, 0, z);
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
