/** Tiny hand-drawn pixel-art sprites for the Loca Store game theme (one character = one pixel, "." = empty).
 *  Rendered as SVG rects with crisp edges, so they stay sharp at any size. */
type Sprite = { rows: string[]; palette: Record<string, string> };

const OUTLINE = "#140d24";

const SPRITES = {
  coin: {
    rows: ["..kkkk..", ".kyyYYk.", "kyYYYYok", "kyYkkYok", "kyYkkYok", "kYYYYYok", ".kYoook.", "..kkkk.."],
    palette: { k: OUTLINE, Y: "#ffcf3f", y: "#fff1a8", o: "#c98a00" },
  },
  // 8-bit banknote for prices (real money, unlike the hero's decorative coins)
  cash: {
    rows: ["kkkkkkkkkkkkkk", "kGGGGGGGGGGGGk", "kGgGGGkkGGGgGk", "kGGGGkYYkGGGGk", "kGGGGkYYkGGGGk", "kGgGGGkkGGGgGk", "kGGGGGGGGGGGGk", "kkkkkkkkkkkkkk"],
    palette: { k: OUTLINE, G: "#3ecf6a", g: "#c6f7d2", Y: "#ffcf3f" },
  },
  // preorder countdown
  clock: {
    rows: ["...kkkk...", ".kkWWWWkk.", ".kWWkWWWk.", "kWWWkWWWWk", "kWWWkWWWWk", "kWWWkkkWWk", "kWWWWWWWWk", ".kWWWWWWk.", ".kkWWWWkk.", "...kkkk..."],
    palette: { k: OUTLINE, W: "#fff6d8" },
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
  // trading cards (original element-style art: flame / drop / leaf shape on a coloured window)
  cardFire: {
    rows: ["kkkkkkkkkk", "kYYYYYYYYk", "kYEEEEEEYk", "kYEEEeEEYk", "kYEEeeEEYk", "kYEeeeeEYk", "kYEeeeeEYk", "kYEEeeEEYk", "kYYYYYYYYk", "kYwwwwwwYk", "kYwwwwYYYk", "kYwwwwwwYk", "kYYYYYYYYk", "kkkkkkkkkk"],
    palette: { k: OUTLINE, Y: "#ffcf3f", E: "#e5262d", e: "#ffd43b", w: "#b9b4d0" },
  },
  cardWater: {
    rows: ["kkkkkkkkkk", "kYYYYYYYYk", "kYEEEEEEYk", "kYEEEeEEYk", "kYEEeeEEYk", "kYEeeeeEYk", "kYEeeeeEYk", "kYEEeeEEYk", "kYYYYYYYYk", "kYwwwwwwYk", "kYwwwwYYYk", "kYwwwwwwYk", "kYYYYYYYYk", "kkkkkkkkkk"],
    palette: { k: OUTLINE, Y: "#e9ecef", E: "#3b5bdb", e: "#5ad1ff", w: "#b9b4d0" },
  },
  cardLeaf: {
    rows: ["kkkkkkkkkk", "kYYYYYYYYk", "kYEEEEEEYk", "kYEEEeEEYk", "kYEEeeEEYk", "kYEeeeeEYk", "kYEeeeeEYk", "kYEEeeEEYk", "kYYYYYYYYk", "kYwwwwwwYk", "kYwwwwYYYk", "kYwwwwwwYk", "kYYYYYYYYk", "kkkkkkkkkk"],
    palette: { k: OUTLINE, Y: "#ffcf3f", E: "#2f9e44", e: "#b2f2bb", w: "#b9b4d0" },
  },
  booster: {
    rows: ["k.kk.kk.kk.k", "kSSSSSSSSSSk", "kPPPPPPPPPPk", "kPPPPYYPPPPk", "kPPPYYYYPPPk", "kPYYYYYYYYPk", "kPPYYYYYYPPk", "kPPPYYYYPPPk", "kPPYYPPYYPPk", "kPPPPPPPPPPk", "kRRRRRRRRRRk", "kRWWWWWWWWRk", "kRRRRRRRRRRk", "kPPPPPPPPPPk", "kSSSSSSSSSSk", "k.kk.kk.kk.k"],
    palette: { k: OUTLINE, S: "#d0cde1", P: "#7048e8", Y: "#ffcf3f", R: "#e5262d", W: "#ffffff" },
  },
  // Loca coffee-bean buddy (original mascot)
  bean: {
    rows: ["....kkkk....", "..kkBBBBkk..", ".kBhhBBbBBk.", ".kBhBBbBBBk.", "kBBBBbBBBBBk", "kBWkBbBWkBBk", "kBWkbBBWkBBk", "kBBBbBBBBBBk", "kBBbBpBBpBBk", ".kBbBBBBBBk.", ".kkBBBBBBkk.", "...kkkkkk...", "...kk..kk..."],
    palette: { k: OUTLINE, B: "#8a5a3b", b: "#5c3a22", h: "#c08a5c", W: "#ffffff", p: "#ff8fa3" },
  },
  // wooden signpost (level markers in the scrolling hero)
  sign: {
    rows: ["kkkkkkkkkkkkkk", "kOOOOOOOOOOOOk", "kOooooooooooOk", "kOooooooooooOk", "kOooooooooooOk", "kOOOOOOOOOOOOk", "kkkkkkkkkkkkkk", ".....kOOk.....", ".....kOOk.....", ".....kOOk.....", ".....kOOk.....", "....kkkkkk...."],
    palette: { k: OUTLINE, O: "#b5652b", o: "#d9894a" },
  },
  hill: {
    rows: ["......kkkk......", "....kkGGGGkk....", "...kGGgGGGGGk...", "..kGGGGGGgGGGk..", ".kGGgGGGGGGGGGk.", "kGGGGGGGgGGGGGGk"],
    palette: { k: OUTLINE, G: "#2f7a4a", g: "#43d17a" },
  },
  // LOCA MART medal (joined an event, +1 point); `trophy` = 1st place (+2)
  medal: {
    rows: ["kkk..kkk", "kRRk.kBk", ".kRRkBk.", "..kRBk..", "..kkkk..", ".kYYYYk.", "kYyYYYOk", "kYYyYYOk", "kYYYYYOk", ".kOOOOk.", "..kkkk.."],
    palette: { k: OUTLINE, R: "#e5262d", B: "#3b5bdb", Y: "#ffcf3f", y: "#fff1a8", O: "#c98a00" },
  },
  // juara 3: silver medal (juara 1 = `trophy`, juara 2 = `medal`)
  medalSilver: {
    rows: ["kkk..kkk", "kRRk.kBk", ".kRRkBk.", "..kRBk..", "..kkkk..", ".kSSSSk.", "kSwSSSgk", "kSSwSSgk", "kSSSSSgk", ".kggggk.", "..kkkk.."],
    palette: { k: OUTLINE, R: "#e5262d", B: "#3b5bdb", S: "#d4dbe6", w: "#ffffff", g: "#8a94a6" },
  },
  // navbar player search
  magnifier: {
    rows: ["...kkkk.....", "..kWWWWk....", ".kWwWWWWk...", "kWwWWWWWWk..", "kWWWWWWWWk..", "kWWWWWWWWk..", "kWWWWWWWWk..", ".kWWWWWWk...", "..kWWWWkkk..", "...kkkkYYk..", ".......kYYk.", "........kYYk", ".........kkk"],
    palette: { k: OUTLINE, W: "#9fe3ff", w: "#ffffff", Y: "#ffcf3f" },
  },
  // speech bubble (contact strip)
  chat: {
    rows: ["kkkkkkkkkkk.", "kWWWWWWWWWWk", "kWkWWkWWkWWk", "kWWWWWWWWWWk", "kWWWWWWWWWWk", ".kkkkWkkkkk.", "....kWk.....", ".....k......"],
    palette: { k: OUTLINE, W: "#ffffff" },
  },
  trophy: {
    rows: ["kkkkkkkkkkkk", "kYYYYYYYYYYk", "kYyYYYYYYoYk", "kYyYYYYYYoYk", ".kYYYYYYYok.", "..kYYYYYok..", "...kkYYkk...", "....kYok....", "...kYYYok...", "..kkkkkkkk..", "..kOOOOOOk..", "..kkkkkkkk.."],
    palette: { k: OUTLINE, Y: "#ffcf3f", y: "#fff1a8", o: "#c98a00", O: "#7a3e14" },
  },
  // original pixel fox spirit (kitsune) for the EVENT section: sitting body, one fluffy tail (repeated + rotated), fox-fire
  kitsuneBody: {
    rows: [".k............k.", ".kk..........kk.", ".kPk........kPk.", ".kPWk......kWPk.", ".kWWWkkkkkkWWWk.", "kWWWWWWWWWWWWWWk", "kWWkkWWWWWWkkWWk", "kWWkkWWWWWWkkWWk", "kWMWWWWkkWWWWMWk", ".kWWWWWWWWWWWWk.", "..kkWWWWWWWWkk..", "...kWWWYYWWWk...", "..kWWWWYYWWWWk..", ".kWWWWWWWWWWWWk.", ".kWWLWWWWWWLWWk.", ".kWWLWWWWWWLWWk.", ".kWWLkWWWWkLWWk.", ".kkkkkkkkkkkkkk."],
    palette: { k: OUTLINE, W: "#fbf6ff", L: "#cbb8f0", P: "#ff8fb8", M: "#e0457b", Y: "#ffcf3f" },
  },
  kitsuneTail: {
    rows: ["...kk...", "..kWWk..", ".kWWWWk.", ".kWWWWk.", "kWWWWLWk", "kWWWLLWk", "kLWWLLWk", "kLLWWLLk", "kLLLWLLk", ".kLLLLk.", ".kLLLLk.", ".kPLLPk.", "..kPPk..", "..kPPk..", "...kk..."],
    palette: { k: OUTLINE, W: "#fbf6ff", L: "#cbb8f0", P: "#9d6bff" },
  },
  foxfire: {
    rows: ["...c...", "..cc...", "..ccc..", ".cccc..", ".ccWcc.", "ccWWWcc", "ccWWWcc", ".ccWcc.", "..ccc.."],
    palette: { c: "#c77dff", W: "#fbe8ff" },
  },
  heartPink: {
    rows: [".RR.RR.", "RWRRRRR", "RRRRRRR", ".RRRRR.", "..RRR..", "...R..."],
    palette: { R: "#ff6fae", W: "#ffd1e6" },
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
  check: {
    rows: ["......c", ".....cc", "c...cc.", "cc.cc..", ".ccc...", "..c...."],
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
