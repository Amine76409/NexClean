// La carte du disque : chaque fichier est un bloc, sa surface est sa taille
import { useEffect, useMemo, useRef, useState } from "react";
import type { Noeud } from "../commun/contrat.ts";
import { s, taille } from "./outils.ts";

const COULEURS: [string, string, string][] = [
  ["Vidéos", "#8b5cf6", "mp4 mkv avi mov wmv webm m4v"], ["Images", "#2f8fe8", "jpg jpeg png gif webp bmp heic svg psd raw cr2 nef"], ["Musique", "#d14f9b", "mp3 wav flac aac ogg m4a"],
  ["Documents", "#35b98a", "pdf doc docx xls xlsx ppt pptx txt md csv odt"], ["Archives", "#e0992f", "zip rar 7z tar gz iso wim cab esd pak"], ["Programmes", "#12a7b8", "exe dll msi sys bin so dat node jar apk"], ["Disques virtuels", "#d9485a", "vhdx vhd vmdk vdi qcow2 ova"], ["Code", "#7d9a3c", "js ts py go java c cpp html css json sql db sqlite log"],
];
const PAR_EXT = new Map(COULEURS.flatMap(([, c, l]) => l.split(" ").map((e) => ["." + e, c] as const)));
export const couleur = (ext: string) => PAR_EXT.get(ext) ?? "#4b5f7c";

type R = { x: number; y: number; l: number; h: number };
export type Bloc = R & { n: Noeud; prof: number; titre: boolean };

// L'algorithme "squarified" : des blocs les plus carres possible
export function placer(l: Noeud[], z: R): [Noeud, R][] {
  const total = l.reduce((t, n) => t + n.taille, 0), r: [Noeud, R][] = [];
  if (total <= 0 || z.l < 1 || z.h < 1) return r;
  const k = (z.l * z.h) / total;
  let { x, y, l: w, h } = z, i = 0;
  while (i < l.length) {
    const cote = Math.min(w, h);
    let somme = 0, pire = Infinity, j = i;
    for (; j < l.length; j++) {
      const a = l[j]!.taille * k, st = somme + a, p = Math.max((cote * cote * l[i]!.taille * k) / (st * st), (st * st) / (cote * cote * a));
      if (p > pire) break;
      pire = p; somme = st;
    }
    const e = somme / cote;
    let o = 0;
    for (; i < j; i++) { const a = (l[i]!.taille * k) / e; r.push([l[i]!, w >= h ? { x, y: y + o, l: e, h: a } : { x: x + o, y, l: a, h: e }]); o += a; }
    if (w >= h) { x += e; w -= e; } else { y += e; h -= e; }
  }
  return r;
}
export function blocs(n: Noeud, z: R, prof = 0, r: Bloc[] = []): Bloc[] {
  for (const [e, b] of placer((n.enfants ?? []).filter((x) => x.taille > 0), z)) {
    if (b.l < 1.5 || b.h < 1.5) continue;
    const titre = !!e.enfants?.length && b.l > 64 && b.h > 40 && prof < 3;
    r.push({ ...b, n: e, prof, titre });
    if (e.enfants?.length && b.l > 7 && b.h > 7) blocs(e, titre ? { x: b.x + 3, y: b.y + 19, l: b.l - 6, h: b.h - 22 } : { x: b.x + 1, y: b.y + 1, l: b.l - 2, h: b.h - 2 }, prof + 1, r);
  }
  return r;
}

export function Mosaique({ noeud, choisi, choisir, entrer }: { noeud: Noeud; choisi: number | null; choisir: (n: Noeud) => void; entrer: (n: Noeud) => void }) {
  const cadre = useRef<HTMLDivElement>(null), toile = useRef<HTMLCanvasElement>(null), [dim, mesurer] = useState({ l: 0, h: 0 }), [vol, survoler] = useState<{ b: Bloc; x: number; y: number } | null>(null);
  useEffect(() => { const o = new ResizeObserver(([e]) => mesurer({ l: e!.contentRect.width, h: e!.contentRect.height })); o.observe(cadre.current!); return () => o.disconnect(); }, []);
  const l = useMemo(() => blocs(noeud, { x: 4, y: 4, l: dim.l - 8, h: dim.h - 8 }), [noeud, dim]);
  useEffect(() => {
    const c = toile.current!, d = devicePixelRatio, g = c.getContext("2d")!;
    c.width = dim.l * d; c.height = dim.h * d; g.scale(d, d); g.textBaseline = "middle";
    for (const b of l) {
      const { x, y, l: w, h } = b, dossier = b.n.dossier;
      if (dossier) { g.fillStyle = b.prof % 2 ? "#142034" : "#0f1929"; g.fillRect(x, y, w - 1, h - 1); if (!b.n.enfants?.length) { g.fillStyle = "#33465f"; g.fillRect(x + 1, y + 1, w - 3, h - 3); } } else {
        g.fillStyle = b.n.reste ? "#26364d" : couleur(b.n.ext); g.fillRect(x, y, w - 1, h - 1);
        if (!b.n.reste && w > 6 && h > 6) { const f = g.createLinearGradient(x, y, x, y + h); f.addColorStop(0, "#ffffff26"); f.addColorStop(1, "#00000038"); g.fillStyle = f; g.fillRect(x, y, w - 1, h - 1); }
      }
      const ecrire = (t: string, px: number, py: number, police: string, teinte: string, max: number) => { g.font = police; g.fillStyle = teinte; let z = t; if (g.measureText(z).width > max) { while (z.length > 1 && g.measureText(z + "…").width > max) z = z.slice(0, -1); z += "…"; } if (z === t || z.length > 3) g.fillText(z, px, py); };
      if (b.titre) ecrire(b.n.nom, x + 7, y + 10.5, '560 11.5px "Geist Variable"', "#b9c6d8", w - 14);
      else if (!dossier && w > 58 && h > 34) { ecrire(b.n.nom, x + 8, y + 14, '580 12px "Geist Variable"', "#fff", w - 16); ecrire(taille(b.n.taille), x + 8, y + 29, '12px "Geist Variable"', "#ffffffc4", w - 16); }
    }
    for (const [id, t] of [[vol?.b.n.id, "#ffffffb0"], [choisi, "#36D9E8"]] as const) { const b = id != null && l.find((k) => k.n.id === id); if (b) { g.strokeStyle = t; g.lineWidth = 2; g.strokeRect(b.x + 0.5, b.y + 0.5, b.l - 2, b.h - 2); } }
  }, [l, dim, vol, choisi]);
  const sous = (e: React.MouseEvent) => { const r = toile.current!.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; for (let i = l.length - 1; i >= 0; i--) { const b = l[i]!; if (x >= b.x && x < b.x + b.l && y >= b.y && y < b.y + b.h) return b; } return null; };
  const parent = (b: Bloc) => (b.n.dossier ? b.n : l.filter((k) => k.n.dossier && k.x <= b.x && k.y <= b.y && k.x + k.l >= b.x + b.l && k.y + k.h >= b.y + b.h).at(-1)?.n);
  return (
    <div className="carteplan" ref={cadre}>
      <canvas ref={toile} role="img" aria-label={`Carte de ${noeud.nom}. La liste à gauche donne les mêmes informations`} onMouseMove={(e) => { const b = sous(e); survoler(b && { b, x: e.clientX, y: e.clientY }); }} onMouseLeave={() => survoler(null)} onClick={(e) => { const b = sous(e); if (b && !b.n.reste) choisir(b.n); }} onDoubleClick={(e) => { const b = sous(e), p = b && parent(b); if (p) entrer(p); }} />
      {vol && <div className="bulle" style={{ left: Math.min(vol.x + 14, innerWidth - 330), top: Math.min(vol.y + 14, innerHeight - 80) }}><b className="casse">{vol.b.n.nom}</b><br /><span className="gris">{taille(vol.b.n.taille)}{vol.b.n.dossier && `, ${s(vol.b.n.fichiers, "fichier")}`}{noeud.taille > 0 && `, ${((vol.b.n.taille / noeud.taille) * 100).toFixed(1).replace(".", ",")} %`}</span></div>}
    </div>
  );
}
