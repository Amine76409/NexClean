// Images : dimensions et donnees EXIF. La position GPS d'une photo est une vraie fuite
import type { Lu } from "./office.ts";

export function dimensions(b: Buffer, id: string): [number, number] | null {
  try {
    if (id === "png") return [b.readUInt32BE(16), b.readUInt32BE(20)];
    if (id === "gif") return [b.readUInt16LE(6), b.readUInt16LE(8)];
    if (id === "bmp") return [b.readInt32LE(18), Math.abs(b.readInt32LE(22))];
    if (id === "webp") { const t = b.toString("latin1", 12, 16); return t === "VP8X" ? [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1] : t === "VP8L" ? [(b.readUInt32LE(21) & 0x3fff) + 1, ((b.readUInt32LE(21) >> 14) & 0x3fff) + 1] : [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; }
    if (id === "jpg") for (let i = 2; i < b.length - 9;) { if (b[i] !== 0xff) return null; const m = b[i + 1]!; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); }
  } catch { /* image coupee */ }
  return null;
}
export function exif(b: Buffer): { appareil: string; date: string; gps: boolean } | null {
  const i = b.subarray(0, 200_000).indexOf("Exif\0\0");
  if (i < 0) return null;
  const t = b.subarray(i + 6), le = t.toString("latin1", 0, 2) === "II", u16 = (o: number) => (le ? t.readUInt16LE(o) : t.readUInt16BE(o)), u32 = (o: number) => (le ? t.readUInt32LE(o) : t.readUInt32BE(o));
  const r = { appareil: "", date: "", gps: false };
  try {
    const d = u32(4), n = Math.min(u16(d), 200);
    for (let k = 0; k < n; k++) {
      const e = d + 2 + k * 12, tag = u16(e), taille = u32(e + 4), texte = () => t.toString("latin1", taille > 4 ? u32(e + 8) : e + 8, (taille > 4 ? u32(e + 8) : e + 8) + Math.min(taille, 80)).replace(/\0.*$/s, "").trim();
      if (tag === 0x10f) r.appareil = texte(); else if (tag === 0x110) r.appareil = `${r.appareil} ${texte()}`.trim(); else if (tag === 0x132) r.date = texte(); else if (tag === 0x8825) r.gps = u16(u32(e + 8)) > 1;
    }
  } catch { /* EXIF abime */ }
  return r;
}
export function lireImage(b: Buffer, id: string): Lu {
  const d = dimensions(b, id), x = exif(b), r: Lu = { metadonnees: [], structure: [], plan: [], securite: [], texte: "" };
  if (d) r.structure.push({ nom: "Dimensions", valeur: `${d[0]} × ${d[1]}` }, { nom: "Définition", valeur: `${((d[0] * d[1]) / 1e6).toFixed(1).replace(".", ",")} Mpx` });
  if (x?.appareil) r.metadonnees.push({ nom: "Appareil photo", valeur: x.appareil, prive: true });
  if (x?.date) r.metadonnees.push({ nom: "Prise le", valeur: x.date, prive: true });
  if (x?.gps) { r.metadonnees.push({ nom: "Position GPS", valeur: "présente", prive: true }); r.securite.push({ gravite: "attention", titre: "La photo contient ta position", texte: "Quelqu'un qui reçoit ce fichier peut savoir où elle a été prise. Enlève-la avant de la partager." }); }
  return r;
}
