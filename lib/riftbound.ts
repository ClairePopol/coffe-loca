/** Riftbound legends (Standard printings) for the counter at /store/counter. Source: piltoverarchive.com/cards?types=legend
 *  (code = card number, art is embedded from their CDN: cdn.piltoverarchive.com/cards/<code>.webp). `colors` are the domain
 *  colours, used to tint the player panel. Add new sets by appending rows. */
export type Legend = { code: string; name: string; set: string; colors: string[] };

export const LEGENDS: Legend[] = [
  {"code": "OGN-247", "name": "Kai'Sa, Daughter of the Void", "set": "Origins", "colors": ["#CB222D", "#24769A"]},
  {"code": "OGN-249", "name": "Volibear, Relentless Storm", "set": "Origins", "colors": ["#e2710c", "#CB222D"]},
  {"code": "OGN-251", "name": "Jinx, Loose Cannon", "set": "Origins", "colors": ["#CB222D", "#6B4891"]},
  {"code": "OGN-253", "name": "Darius, Hand of Noxus", "set": "Origins", "colors": ["#CB222D", "#CDA902"]},
  {"code": "OGN-255", "name": "Ahri, Nine-Tailed Fox", "set": "Origins", "colors": ["#15AA71", "#24769A"]},
  {"code": "OGN-257", "name": "Lee Sin, Blind Monk", "set": "Origins", "colors": ["#e2710c", "#15AA71"]},
  {"code": "OGN-259", "name": "Yasuo, Unforgiven", "set": "Origins", "colors": ["#15AA71", "#6B4891"]},
  {"code": "OGN-261", "name": "Leona, Radiant Dawn", "set": "Origins", "colors": ["#15AA71", "#CDA902"]},
  {"code": "OGN-263", "name": "Teemo, Swift Scout", "set": "Origins", "colors": ["#24769A", "#6B4891"]},
  {"code": "OGN-265", "name": "Viktor, Herald of the Arcane", "set": "Origins", "colors": ["#CDA902", "#24769A"]},
  {"code": "OGN-267", "name": "Miss Fortune, Bounty Hunter", "set": "Origins", "colors": ["#e2710c", "#6B4891"]},
  {"code": "OGN-269", "name": "Sett, The Boss", "set": "Origins", "colors": ["#e2710c", "#CDA902"]},
  {"code": "OGS-017", "name": "Annie, Dark Child", "set": "Proving Grounds", "colors": ["#CB222D", "#6B4891"]},
  {"code": "OGS-019", "name": "Master Yi, Wuju Bladesman", "set": "Proving Grounds", "colors": ["#e2710c", "#15AA71"]},
  {"code": "OGS-021", "name": "Lux, Lady of Luminosity", "set": "Proving Grounds", "colors": ["#CDA902", "#24769A"]},
  {"code": "OGS-023", "name": "Garen, Might of Demacia", "set": "Proving Grounds", "colors": ["#e2710c", "#CDA902"]},
  {"code": "RAD-139", "name": "Ekko, Boy Who Shattered Time", "set": "Radiance", "colors": ["#CB222D", "#24769A"]},
  {"code": "RAD-141", "name": "Ziggs, Hexplosives Expert", "set": "Radiance", "colors": ["#CB222D", "#6B4891"]},
  {"code": "RAD-143", "name": "Mordekaiser, Iron Revenant", "set": "Radiance", "colors": ["#CB222D", "#CDA902"]},
  {"code": "RAD-145", "name": "Orianna, Lady of Clockwork", "set": "Radiance", "colors": ["#15AA71", "#24769A"]},
  {"code": "RAD-147", "name": "K'Sante, Pride of Nazumah", "set": "Radiance", "colors": ["#e2710c", "#15AA71"]},
  {"code": "RAD-149", "name": "Riven, The Exile", "set": "Radiance", "colors": ["#15AA71", "#6B4891"]},
  {"code": "RAD-151", "name": "Seraphine, Starry-Eyed Songstress", "set": "Radiance", "colors": ["#CDA902", "#24769A"]},
  {"code": "RAD-153", "name": "Evelynn, Agony's Embrace", "set": "Radiance", "colors": ["#e2710c", "#6B4891"]},
  {"code": "RAD-155", "name": "Jarvan IV, Exemplar of Demacia", "set": "Radiance", "colors": ["#e2710c", "#CDA902"]},
  {"code": "SFD-181", "name": "Rumble, Mechanized Menace", "set": "Spiritforged", "colors": ["#CB222D", "#24769A"]},
  {"code": "SFD-183", "name": "Lucian, Purifier", "set": "Spiritforged", "colors": ["#e2710c", "#CB222D"]},
  {"code": "SFD-185", "name": "Draven, Glorious Executioner", "set": "Spiritforged", "colors": ["#CB222D", "#6B4891"]},
  {"code": "SFD-187", "name": "Rek'Sai, Void Burrower", "set": "Spiritforged", "colors": ["#CB222D", "#CDA902"]},
  {"code": "SFD-189", "name": "Ornn, Fire Below the Mountain", "set": "Spiritforged", "colors": ["#15AA71", "#24769A"]},
  {"code": "SFD-193", "name": "Jax, Grandmaster at Arms", "set": "Spiritforged", "colors": ["#e2710c", "#15AA71"]},
  {"code": "SFD-195", "name": "Irelia, Blade Dancer", "set": "Spiritforged", "colors": ["#15AA71", "#6B4891"]},
  {"code": "SFD-197", "name": "Azir, Emperor of the Sands", "set": "Spiritforged", "colors": ["#15AA71", "#CDA902"]},
  {"code": "SFD-199", "name": "Ezreal, Prodigal Explorer", "set": "Spiritforged", "colors": ["#24769A", "#6B4891"]},
  {"code": "SFD-201", "name": "Renata Glasc, Chem-Baroness", "set": "Spiritforged", "colors": ["#CDA902", "#24769A"]},
  {"code": "SFD-203", "name": "Sivir, Battle Mistress", "set": "Spiritforged", "colors": ["#e2710c", "#6B4891"]},
  {"code": "SFD-205", "name": "Fiora, Grand Duelist", "set": "Spiritforged", "colors": ["#e2710c", "#CDA902"]},
  {"code": "UNL-181", "name": "Jhin, Virtuoso", "set": "Unleashed", "colors": ["#CB222D", "#24769A"]},
  {"code": "UNL-183", "name": "Rengar, Pridestalker", "set": "Unleashed", "colors": ["#e2710c", "#CB222D"]},
  {"code": "UNL-185", "name": "Pyke, Bloodharbor Ripper", "set": "Unleashed", "colors": ["#CB222D", "#6B4891"]},
  {"code": "UNL-187", "name": "Vi, Piltover Enforcer", "set": "Unleashed", "colors": ["#CB222D", "#CDA902"]},
  {"code": "UNL-189", "name": "Lillia, Bashful Bloom", "set": "Unleashed", "colors": ["#15AA71", "#24769A"]},
  {"code": "UNL-191", "name": "Master Yi, Wuju Master", "set": "Unleashed", "colors": ["#e2710c", "#15AA71"]},
  {"code": "UNL-193", "name": "Vex, Gloomist", "set": "Unleashed", "colors": ["#15AA71", "#6B4891"]},
  {"code": "UNL-195", "name": "Ivern, Green Father", "set": "Unleashed", "colors": ["#15AA71", "#CDA902"]},
  {"code": "UNL-197", "name": "Diana, Scorn of the Moon", "set": "Unleashed", "colors": ["#24769A", "#6B4891"]},
  {"code": "UNL-199", "name": "LeBlanc, Deceiver", "set": "Unleashed", "colors": ["#CDA902", "#24769A"]},
  {"code": "UNL-201", "name": "Kha'Zix, Voidreaver", "set": "Unleashed", "colors": ["#e2710c", "#6B4891"]},
  {"code": "UNL-203", "name": "Poppy, Keeper of the Hammer", "set": "Unleashed", "colors": ["#e2710c", "#CDA902"]},
  {"code": "VEN-139", "name": "Akali, Rogue Assassin", "set": "Vendetta", "colors": ["#CB222D", "#15AA71"]},
  {"code": "VEN-141", "name": "Renekton, Butcher of the Sands", "set": "Vendetta", "colors": ["#e2710c", "#CB222D"]},
  {"code": "VEN-143", "name": "Zed, Master of Shadows", "set": "Vendetta", "colors": ["#CB222D", "#6B4891"]},
  {"code": "VEN-145", "name": "Nasus, Curator of the Sands", "set": "Vendetta", "colors": ["#15AA71", "#24769A"]},
  {"code": "VEN-147", "name": "Shen, Eye of Twilight", "set": "Vendetta", "colors": ["#15AA71", "#CDA902"]},
  {"code": "VEN-149", "name": "Jayce, Defender of Tomorrow", "set": "Vendetta", "colors": ["#e2710c", "#24769A"]},
  {"code": "VEN-151", "name": "Mel, Soul's Reflection", "set": "Vendetta", "colors": ["#24769A", "#6B4891"]},
  {"code": "VEN-153", "name": "Ambessa, Matriarch of War", "set": "Vendetta", "colors": ["#e2710c", "#CDA902"]},
  {"code": "VEN-155", "name": "Kennen, Heart of the Tempest", "set": "Vendetta", "colors": ["#CDA902", "#6B4891"]},
]

export const legendByCode = (code: string | null | undefined) => (code ? LEGENDS.find((legend) => legend.code === code) ?? null : null);
/** "Kai'Sa, Daughter of the Void" → "Kai'Sa" */
export const legendShortName = (legend: Legend) => legend.name.split(",")[0];
/** Card art; `width` picks a smaller file (the CDN resizes) for thumbnails. */
export const legendImage = (legend: Legend, width = 640) => `https://cdn.piltoverarchive.com/cards/${legend.code}.webp?width=${width}`;
export const LEGEND_SETS = Array.from(new Set(LEGENDS.map((legend) => legend.set)));
