#!/usr/bin/env python3
"""Builds public/data/cards.json from piltoverarchive.com/cards?page=N (robots.txt allows plain ?page=N only).
Polite: 1 request / 3s. Run manually when a new set drops:  python3 -I scripts/fetch-cards.py"""
import json, re, sys, time, urllib.request
BASE = "https://piltoverarchive.com/cards?page="
UA = "Mozilla/5.0 (compatible; LocaMartLibrary/1.0; contact: Coffee Loca Medan)"

def get(page):
    req = urllib.request.Request(BASE + str(page), headers={"User-Agent": UA})
    return urllib.request.urlopen(req, timeout=30).read().decode()

def variants(html):
    # RSC payload: self.__next_f.push([1,"<js string>"]) chunks; decode and concatenate
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)', html)
    text = "".join(json.loads('"' + c + '"') for c in chunks)
    i = text.find('"variants":[')
    if i < 0: return []
    i += len('"variants":')
    depth = 0; in_str = False; esc = False
    for j in range(i, len(text)):
        ch = text[j]
        if in_str:
            if esc: esc = False
            elif ch == "\\": esc = True
            elif ch == '"': in_str = False
        elif ch == '"': in_str = True
        elif ch == "[": depth += 1
        elif ch == "]":
            depth -= 1
            if depth == 0: return json.loads(text[i:j + 1])
    return []

if __name__ == "__main__":
    out, seen = [], set()
    last = int(sys.argv[1]) if len(sys.argv) > 1 else 40
    for p in range(1, last + 1):
        v = variants(get(p))
        new = [x for x in v if x["id"] not in seen]
        if not new: break
        for x in new: seen.add(x["id"])
        out += new
        print("page", p, len(new), "total", len(out), file=sys.stderr)
        time.sleep(3)
    rows = []
    for x in out:
        if not x.get("showInLibrary", True): continue
        c = x["card"]
        rows.append({"c": x["variantNumber"], "n": c["name"], "s": x["set"]["name"], "t": c["type"], "r": x["rarity"], "v": x.get("variantLabel") or "Standard",
                     "d": [d["name"] for d in c.get("colors", [])], "e": c.get("energy"), "m": c.get("might"), "p": c.get("power"),
                     "g": c.get("tags") or [], "x": c.get("description") or "", "a": x.get("artist") or "", "f": {"foil_only": 1, "both": 2}.get(x.get("foilMode"), 0)})
    import os; os.makedirs("public/data", exist_ok=True)
    json.dump(rows, open("public/data/cards.json", "w"), separators=(",", ":"), ensure_ascii=False)
    print("wrote", len(rows), "cards", file=sys.stderr)
