// Le vrai type d'un fichier se lit dans ses premiers octets, pas dans son nom
import { extension } from "../parcours.ts";

export type TypeReel = { id: string; nom: string; famille: "document" | "image" | "programme" | "script" | "archive" | "media" | "texte" | "raccourci" | "autre"; ext: string[] };
const T = (id: string, nom: string, famille: TypeReel["famille"], ext: string): TypeReel => ({ id, nom, famille, ext: ext.split(" ").map((e) => "." + e) });
export const TYPES = {
  pdf: T("pdf", "Document PDF", "document", "pdf"), docx: T("docx", "Document Word", "document", "docx docm dotx dotm"), pptx: T("pptx", "Présentation PowerPoint", "document", "pptx pptm ppsx potx"), xlsx: T("xlsx", "Classeur Excel", "document", "xlsx xlsm xltx"),
  odf: T("odf", "Document LibreOffice", "document", "odt ods odp"), ole: T("ole", "Ancien document Office ou installateur", "document", "doc xls ppt msi msg"), rtf: T("rtf", "Document RTF", "document", "rtf doc"),
  png: T("png", "Image PNG", "image", "png"), jpg: T("jpg", "Image JPEG", "image", "jpg jpeg jfif"), gif: T("gif", "Image GIF", "image", "gif"), webp: T("webp", "Image WebP", "image", "webp"), bmp: T("bmp", "Image BMP", "image", "bmp dib"),
  exe: T("exe", "Programme Windows", "programme", "exe dll scr sys com cpl ocx ax drv efi mui tlb pyd node"), elf: T("elf", "Programme Linux", "programme", "so elf bin"),
  zip: T("zip", "Archive ZIP", "archive", "zip jar apk epub nupkg vsix xpi whl crx msix appx"), rar: T("rar", "Archive RAR", "archive", "rar"), sevenz: T("sevenz", "Archive 7-Zip", "archive", "7z"), gz: T("gz", "Archive GZIP", "archive", "gz tgz"), iso: T("iso", "Image disque", "archive", "iso img"),
  mp4: T("mp4", "Vidéo ou son MP4", "media", "mp4 m4a m4v mov 3gp heic avif"), mp3: T("mp3", "Musique MP3", "media", "mp3"), riff: T("riff", "Son WAV ou vidéo AVI", "media", "wav avi"), ogg: T("ogg", "Son OGG", "media", "ogg oga opus ogv"), flac: T("flac", "Musique FLAC", "media", "flac"), mkv: T("mkv", "Vidéo MKV ou WebM", "media", "mkv webm"),
  lnk: T("lnk", "Raccourci Windows", "raccourci", "lnk"),
} as const;
const SCRIPT = /^\.(bat|cmd|ps1|vbs|vbe|js|jse|wsf|hta|sh|py|reg|scf)$/;

export function typeReel(b: Uint8Array, nom: string, noms?: string[]): TypeReel {
  const t = Buffer.from(b.subarray(0, 64)).toString("latin1"), h = (s: string) => t.startsWith(s);
  if (Buffer.from(b.subarray(0, 1024)).includes("%PDF-")) return TYPES.pdf;
  if (h("PK\x03\x04") || h("PK\x05\x06")) {
    if (noms?.some((n) => n.startsWith("word/"))) return TYPES.docx;
    if (noms?.some((n) => n.startsWith("ppt/"))) return TYPES.pptx;
    if (noms?.some((n) => n.startsWith("xl/"))) return TYPES.xlsx;
    if (noms?.[0] === "mimetype" && noms.includes("content.xml")) return TYPES.odf;
    return TYPES.zip;
  }
  if (h("\xD0\xCF\x11\xE0")) return TYPES.ole;
  if (h("{\\rt")) return TYPES.rtf;
  if (h("\x89PNG")) return TYPES.png;
  if (h("\xFF\xD8\xFF")) return TYPES.jpg;
  if (h("GIF8")) return TYPES.gif;
  if (h("RIFF")) return t.slice(8, 12) === "WEBP" ? TYPES.webp : TYPES.riff;
  if (h("MZ")) return TYPES.exe;
  if (h("\x7FELF")) return TYPES.elf;
  if (h("Rar!")) return TYPES.rar;
  if (h("7z\xBC\xAF")) return TYPES.sevenz;
  if (h("\x1F\x8B")) return TYPES.gz;
  if (h("L\0\0\0\x01\x14\x02")) return TYPES.lnk;
  if (h("ID3") || (b[0] === 0xff && ((b[1] ?? 0) & 0xe6) === 0xe2)) return TYPES.mp3;
  if (h("OggS")) return TYPES.ogg;
  if (h("fLaC")) return TYPES.flac;
  if (h("\x1A\x45\xDF\xA3")) return TYPES.mkv;
  if (h("BM") && b.length > 30 && Buffer.from(b).readUInt32LE(14) < 200) return TYPES.bmp;
  if (t.slice(4, 8) === "ftyp") return TYPES.mp4;
  const e = extension(nom);
  if (estTexte(b)) return SCRIPT.test(e) || h("#!") ? T("script", "Script (texte qui peut être exécuté)", "script", e.slice(1)) : T("texte", e === ".md" ? "Texte Markdown" : e === ".html" || e === ".htm" ? "Page web" : "Fichier texte", "texte", e.slice(1));
  return T("inconnu", "Type inconnu", "autre", e.slice(1));
}
export function estTexte(b: Uint8Array): boolean {
  if (!b.length) return false;
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) return true;
  let bizarres = 0;
  const n = Math.min(b.length, 8192);
  for (let i = 0; i < n; i++) { const c = b[i]!; if (c === 0) return false; if (c < 9 || (c > 13 && c < 32 && c !== 27)) bizarres++; }
  return bizarres / n < 0.02;
}
// entropie : 8 = octets totalement melanges (chiffre ou compresse), 4 a 5 = texte
export function entropie(b: Uint8Array): number {
  const n = new Uint32Array(256);
  for (const x of b) n[x]!++;
  let e = 0;
  for (const x of n) if (x) { const p = x / b.length; e -= p * Math.log2(p); }
  return Math.round(e * 100) / 100;
}
