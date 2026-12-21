import type kurallar2026 from "../kurallar/2026.json";
import type denge from "../ayarlar/denge.json";
import type mahalle from "../ayarlar/mahalle.json";

export type Kurallar = typeof kurallar2026;
export type Denge = typeof denge;
export type IsTuruId = "kafe" | "firin" | "berber" | "bakkal" | "bufe";
export interface Urun { id: string; ad: string; refFiyat: number; maliyet: number; pay: number; esneklik: number; kdv: number }
export interface Paket { ad: string; maliyet: number; dekor: number; sandalye: number }
export interface RakipAyar { ad: string; yerId?: string; kalite: number; bilinirlik: number; memnuniyet: number; konum: number; fiyatEndeksi: number; kapasite: number }
export interface IsTuru {
  id: IsTuruId; ad: string; yerAdi: string; aciklama: string; davranis: "otur" | "berber" | "alisveris"; varsayilanSaat: number;
  urunler: Urun[];
  paketler: Record<"ekonomik" | "standart" | "iddiali", Paket>;
  ekipman: { ad: string; maliyet: number; kaliteArtisi: number };
  yenilemeOrani: number; dekorAsinma: number;
  talep: { kisiBasiAylikZiyaret: number; kisiBasiUrun: number; disariSecenekFaydasi: number; sezonsallik: number[] };
  kapasite: { kisiSaatBasiMusteri: number; yerSaatBasiMusteri: number };
  giderler: { faturaSabit: number; faturaSaatBasi: number; faturaMusteriBasi: number; sarfMusteriBasi: number };
  stok: Record<"az" | "normal" | "bol", { fire: number; kayipTalep: number }>;
  personel: Record<"cirak" | "deneyimli", string>;
  rakipler: RakipAyar[];
  yeniRakip: RakipAyar;
  ustaBagliligi: number;
}
export type Mahalle = typeof mahalle;

export type Mod = "zor" | "normal" | "rahat";
export type PaketId = "ekonomik" | "standart" | "iddiali";
export type StokSeviye = "az" | "normal" | "bol";
export type PersonelTipi = "cirak" | "deneyimli";
export type SirketTuru = "sahis" | "limited";
export type HedefTuru = "memnuniyet" | "pazarlama" | "adilFiyat" | "adilMaas";

export interface Lonca {
  uye: boolean;
  uyelikAyi: number;
  sandik: number;
  borc: { kalan: number; taksit: number; kalanTaksit: number } | null;
  hedef: { tur: HedefTuru; metin: string } | null;
  rozet: number;
  mesajlar: { kim: string; metin: string; ay: number }[];
}

export interface Personel {
  id: number;
  ad: string;
  tip: PersonelTipi;
  brutMaas: number;
  beceri: number;
  baslangicAyi: number;
}

export interface Kararlar {
  /** Ürün id -> KDV dahil satış fiyatı */
  fiyatlar: Record<string, number>;
  stok: StokSeviye;
  acikSaat: number; // günde kaç saat açık (8-16)
  pazarlama: number; // aylık TL
  /** Bu ay yapılacak tek seferlik işler */
  isAl?: PersonelTipi[];
  isCikar?: number[]; // personel id
  maasDegistir?: Record<number, number>;
  krediCek?: number; // TL, 12 ay vadeli
  limitedeGec?: boolean; // gelecek Ocak'tan itibaren limited şirket
  sahibeCek?: number; // işletmeden kendine çektiğin para (limitedde kâr payı)
  loncayaKatil?: boolean;
  loncadanAyril?: boolean;
  loncaBorcAl?: number;
  tadilatYenile?: boolean;
  ekipmanAl?: boolean;
}

export interface Rakip {
  ad: string;
  yerId?: string;
  kalite: number;
  bilinirlik: number;
  memnuniyet: number;
  konum: number;
  fiyatEndeksi: number;
  tabanEndeks: number;
  fiyatlamaPeriyodu: number;
  kapasite: number;
  acik: boolean;
  dusukPayAy: number;
  sonFiyatAyi: number;
}

export interface Kredi {
  oran?: number;
  anapara: number;
  kalanAnapara: number;
  taksit: number;
  kalanTaksit: number;
}

export interface Olay {
  id: string;
  baslik: string;
  metin: string;
  tur: "iyi" | "kotu" | "uyari" | "bilgi";
}

export interface GiderSatiri {
  anahtar: string;
  ad: string;
  tutar: number; // nakit çıkışı (KDV dahil ödenen)
  aciklama: string;
}

export interface AyRaporu {
  ay: number; // 1..36
  yil: number;
  takvimAyi: number; // 1..12
  ciroKdvDahil: number;
  ciroNet: number;
  musteri: number;
  kayipMusteriKapasite: number;
  kayipMusteriStok: number;
  pazarPayi: number;
  potansiyelMusteri: number;
  ortalamaFis: number;
  giderler: GiderSatiri[];
  toplamGider: number;
  nakitAkisi: number; // bu ayki net nakit değişimi
  muhasebeKari: number; // vergi matrahına giden aylık kâr (KDV hariç, amortisman dahil)
  nakit: number;
  krediBorcu: number;
  kmh: number;
  odenecekVergi: number; // tahakkuk etmiş, ödenmemiş gelir vergisi
  kalite: number;
  memnuniyet: number;
  bilinirlik: number;
  fiyatEndeksi: number;
  fiyatSeviyesi: number;
  itibar?: number;
  hedefSonuc?: { metin: string; basari: boolean };
  kapasite: number;
  olaylar: Olay[];
  ozet: string;
  ipucu: string;
}

export interface OyunDurumu {
  surum: 1;
  tohum: number;
  isTuru: IsTuruId;
  mod: Mod;
  baslangicSermaye: number;
  dukkanId: string;
  paket: PaketId;
  ay: number; // işlenmiş son ay (0 = henüz kepenk açılmadı)
  nakit: number;
  kmh: number;
  krediler: Kredi[];
  personel: Personel[];
  sonrakiPersonelId: number;
  netKira: number;
  sandalye: number;
  dekor: number;
  dekorTaban: number;
  ekipman: boolean;
  sahipBeceri: number;
  bilinirlik: number;
  memnuniyet: number;
  // ekonomik göstergeler
  fiyatSeviyesi: number; // 1 = başlangıç, enflasyonla artar
  toptanCarpani: number; // kur şoku vb.
  aylikEnflasyon: number;
  asgariBrut: number;
  asgariNet: number;
  // vergi
  devredenKdv: number;
  yilKari: number; // içinde bulunulan yılın birikmiş matrahı
  zararlar: { yil: number; tutar: number }[];
  vergiTaksitleri: { ay: number; tutar: number; yil: number; tur?: "gelir" | "kurumlar" }[];
  odenenGelirVergisi: number;
  sirketTuru?: SirketTuru;
  sirketTuruGelecek?: SirketTuru;
  itibar?: number; // 0-100
  lonca?: Lonca;
  sahibeCekilenNet?: number;
  odenenKarPayiStopaji?: number;
  setupAmortisman: number; // aylık amortisman
  rakipler: Rakip[];
  bekleyenOlaylar: { id: string; ay: number; veri?: number }[];
  aktifEtkiler: { id: string; bitisAy: number; carpan: number }[];
  kararlar: Kararlar;
  raporlar: AyRaporu[];
  iflas: boolean;
  bitti: boolean;
}
