/** Tiny hand-drawn pixel-art sprites for the Loca Store game theme (one character = one pixel, "." = empty).
 *  Rendered as SVG rects with crisp edges, so they stay sharp at any size. */
type Sprite = { rows: string[]; palette: Record<string, string> };

const OUTLINE = "#140d24";

const SPRITES = {
  coin: {
    rows: ["..kkkk..", ".kyyYYk.", "kyYYYYok", "kyYkkYok", "kyYkkYok", "kYYYYYok", ".kYoook.", "..kkkk.."],
    palette: { k: OUTLINE, Y: "#ffcf3f", y: "#fff1a8", o: "#c98a00" },
  },
  bag: {
    rows: ["....kkkk....", "...k....k...", "...k....k...", ".kkkkkkkkkk.", ".kRRRRRRRrk.", ".kRWRRRRRrk.", ".kRWRRRRRrk.", ".kRRRYYRRrk.", ".kRRRYYRRrk.", ".kRRRRRRRrk.", ".krrrrrrrrk.", ".kkkkkkkkkk."],
    palette: { k: OUTLINE, R: "#e5262d", r: "#a8161c", W: "#ff8a8a", Y: "#ffcf3f" },
  },
  card: {
    rows: ["kkkkkkkkkk", "kYYYYYYYYk", "kYBBBBBBYk", "kYBbbbbBYk", "kYBbBBbBYk", "kYBBWWBBYk", "kYBWWWWBYk", "kYBWWWWBYk", "kYBBWWBBYk", "kYBbBBbBYk", "kYBbbbbBYk", "kYBBBBBBYk", "kYYYYYYYYk", "kkkkkkkkkk"],
    palette: { k: OUTLINE, Y: "#ffcf3f", B: "#3b5bdb", b: "#5ad1ff", W: "#ffffff" },
  },
  dice: {
    rows: [".kkkkkkkkkkk.", "kWWWWWWWWWWgk", "kWkkWWWWWWWgk", "kWkkWWWWWWWgk", "kWWWWWWWWWWgk", "kWWWWkkWWWWgk", "kWWWWkkWWWWgk", "kWWWWWWWWWWgk", "kWWWWWWWkkWgk", "kWWWWWWWkkWgk", "kWWWWWWWWWWgk", "kgggggggggggk", ".kkkkkkkkkkk."],
    palette: { k: OUTLINE, W: "#ffffff", g: "#b9b4d0" },
  },
  chest: {
    rows: ["..kkkkkkkkkk..", ".kOOOOOOOOOOk.", "kOOOOOOOOOOOOk", "kYYYYYYYYYYYYk", "kOOOOOkkOOOOOk", "kYYYYkYYkYYYYk", "kOOOOkYYkOOOOk", "kOOOOOkkOOOOOk", "kOOOOOOOOOOOOk", "kooooooooooook", "kkkkkkkkkkkkkk"],
    palette: { k: OUTLINE, O: "#b5652b", o: "#7a3e14", Y: "#ffcf3f" },
  },
  heart: {
    rows: [".RR.RR.", "RWRRRRR", "RRRRRRR", ".RRRRR.", "..RRR..", "...R..."],
    palette: { R: "#e5262d", W: "#ffb3b3" },
  },
  star: {
    rows: ["..c..", "..c..", "ccccc", "..c..", "..c.."],
    palette: { c: "currentColor" },
  },
  cursor: {
    rows: ["c....", "cc...", "ccc..", "cccc.", "ccc..", "cc...", "c...."],
    palette: { c: "currentColor" },
  },
} satisfies Record<string, Sprite>;

export type SpriteName = keyof typeof SPRITES;
export const PLACEHOLDER_SPRITES: SpriteName[] = ["card", "dice", "chest"];

export default function PixelSprite({ name, className, title }: { name: SpriteName; className?: string; title?: string }) {
  const { rows, palette } = SPRITES[name] as Sprite;
  const width = rows[0].length;
  const rects: React.ReactNode[] = [];
  rows.forEach((row, y) => {
    // merge horizontal runs of the same colour into one rect
    let x = 0;
    while (x < row.length) {
      const key = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === key) end += 1;
      if (key !== "." && palette[key]) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={end - x} height={1} fill={palette[key]} />);
      x = end;
    }
  });
  return (
    <svg className={`px-sprite${className ? ` ${className}` : ""}`} viewBox={`0 0 ${width} ${rows.length}`} shapeRendering="crispEdges" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {rects}
    </svg>
  );
}
