"""Tekent een proper grondplan (SVG) uit een lijst muren, ramen, deuren en labels.

Gebruik: python tools/plan_uit_muren.py invoer.json > plan.svg
invoer.json: {"w":..,"h":..,"muren":[["h"|"v",begin,einde,middellijn,dikte],..],
              "ramen":[["h"|"v",begin,einde,middellijn,dikte],..],
              "deuren":[[x1,y1,x2,y2],..]  (scharnierpunt, einde van het deurblad),
              "labels":[["Keuken",x,y],..]}
De muren gebruik je ook als "muren" van de verdieping in een dræd-project, zodat punten erop aansluiten.
"""
import json, math, sys

def svg(d):
    W, H = d["w"], d["h"]
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">', '<g fill="#2B2F33">']
    for ax, a, b, c, t in d.get("muren", []):
        o.append(f'<rect x="{a}" y="{c-t/2}" width="{b-a}" height="{t}"/>' if ax == "h" else f'<rect x="{c-t/2}" y="{a}" width="{t}" height="{b-a}"/>')
    o.append('</g><g fill="#fff" stroke="#2B2F33" stroke-width="1.6">')
    for ax, a, b, c, t in d.get("ramen", []):
        if ax == "h":
            o.append(f'<rect x="{a}" y="{c-t/2+1}" width="{b-a}" height="{t-2}"/><line x1="{a}" y1="{c}" x2="{b}" y2="{c}"/>')
        else:
            o.append(f'<rect x="{c-t/2+1}" y="{a}" width="{t-2}" height="{b-a}"/><line x1="{c}" y1="{a}" x2="{c}" y2="{b}"/>')
    o.append('</g>')
    for x1, y1, x2, y2 in d.get("deuren", []):
        L = math.hypot(x2-x1, y2-y1); sx = 1 if x2 > x1 else -1; ex = x1 + sx*L
        sweep = 1 if (y2 < y1) == (sx > 0) else 0
        o.append(f'<rect x="{min(x1,ex)}" y="{y1-10}" width="{abs(ex-x1)}" height="20" fill="#fff"/>')
        o.append(f'<path d="M{x1} {y1}L{x2} {y2}" stroke="#2B2F33" stroke-width="3" fill="none"/>')
        o.append(f'<path d="M{x2} {y2}A{L:.1f} {L:.1f} 0 0 {sweep} {ex:.1f} {y1}" stroke="#2B2F33" stroke-width="1.2" stroke-dasharray="5 4" fill="none"/>')
    for t, x, y in d.get("labels", []):
        o.append(f'<text x="{x}" y="{y+7}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="22" fill="#6E747C">{t}</text>')
    o.append('</svg>')
    return "".join(o)

if __name__ == "__main__":
    print(svg(json.load(open(sys.argv[1]))))
