"""Convert the IFCT 2017 composition CSV (npm @ifct2017/compositions) into compact per-100g JSON.

Usage: python3 -I scripts/build-ifct.py path/to/index.csv src/data/ifct.json
IFCT values are in grams per 100 g (energy in kJ); we convert to the units the app uses.
"""
import csv, json, sys

src, out = sys.argv[1], sys.argv[2]
rows = list(csv.reader(open(src, encoding="utf-8")))
keys = [h.split("; ")[1] for h in rows[0]]

def num(r, k, scale=1.0):
    v = r.get(k, "")
    try:
        f = float(v)
    except ValueError:
        return None
    return round(f * scale, 3)

foods = []
for row in rows[1:]:
    r = dict(zip(keys, row))
    kj = num(r, "enerc")
    n = {
        "kcal": round(kj / 4.184, 1) if kj is not None else None,
        "protein": num(r, "protcnt"),
        "carbs": num(r, "choavldf"),
        "fat": num(r, "fatce"),
        "fiber": num(r, "fibtg"),
        "sugar": num(r, "fsugar"),
        "satFat": num(r, "fasat"),
        "transFat": num(r, "fatrn"),
        "cholesterol": num(r, "cholc", 1000),   # g -> mg
        "sodium": num(r, "na", 1000),
        "potassium": num(r, "k", 1000),
        "calcium": num(r, "ca", 1000),
        "iron": num(r, "fe", 1000),
        "magnesium": num(r, "mg", 1000),
        "zinc": num(r, "zn", 1000),
        "phosphorus": num(r, "p", 1000),
        "vitA": num(r, "vita", 1e6),            # g -> µg
        "vitC": num(r, "vitc", 1000),           # g -> mg
        "vitD": num(r, "vitd", 1e6),            # g -> µg
        "vitE": num(r, "vite", 1000),           # g -> mg
        "vitB6": num(r, "vitb6c", 1000),
        "folate": num(r, "folsum", 1e6),        # g -> µg
    }
    n = {k: v for k, v in n.items() if v is not None}
    local = r.get("lang", "")
    hindi = ""
    for part in local.split(";"):
        part = part.strip()
        if part.startswith("H. "):
            hindi = part[3:]
    foods.append({"id": "ifct:" + r["code"], "name": r["name"], "group": r["grup"], "alt": hindi, "n": n})

json.dump(foods, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(foods), "foods")
