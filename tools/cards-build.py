# Baut aus eigenen Fotos ein Sammelkarten-Paket für die Dino-Lernwelt (läuft am PC, braucht Pillow).
#
#   python tools/cards-build.py <Ordner>
#
# Im Ordner liegt karten.json:
#   { "name": "Mein Paket", "quelle": "C:/Pfad/zu/den/Fotos",
#     "karten": [ { "datei": "foto1.jpg", "titel": "Wheelie", "ort": "Stadt", "stufe": 2,
#                   "werte": [70, 90, 40], "fokus": [0.5, 0.4] }, ... ] }
#   stufe: 1 normal, 2 selten, 3 episch, 4 legendär · werte: Mut, Technik, Tempo (1-99)
#   fokus: welcher Punkt des Fotos (x, y von 0 bis 1) beim Zuschneiden in der Mitte bleiben soll
#
# Ergebnis: <Ordner>/<name>.dinokarten – im Eltern-Bereich der App unter "Sammelkarten" laden.
# Das Paket bleibt auf dem Gerät. Eigene Fotos gehören nicht ins Repo.
import sys, json, io, pathlib, re
from PIL import Image, ImageOps

W, H = 600, 720  # Bildfeld der Karte (5:6)

folder = pathlib.Path(sys.argv[1])
cfg = json.loads((folder / 'karten.json').read_text(encoding='utf-8-sig'))
src = pathlib.Path(cfg.get('quelle') or folder)

items, blobs = [], []
for i, k in enumerate(cfg['karten']):
    im = ImageOps.exif_transpose(Image.open(src / k['datei'])).convert('RGB')
    fx, fy = k.get('fokus', [0.5, 0.5])
    scale = max(W / im.width, H / im.height)
    cw, ch = W / scale, H / scale  # Ausschnitt im Original
    x0 = max(min(fx * im.width - cw / 2, im.width - cw), 0)
    y0 = max(min(fy * im.height - ch / 2, im.height - ch), 0)
    cw, ch = min(cw, im.width - x0), min(ch, im.height - y0)
    im = im.resize((W, H), Image.LANCZOS, box=(x0, y0, x0 + cw, y0 + ch))
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=84, optimize=True)
    data = buf.getvalue()
    items.append({
        'id': 'f%02d' % (i + 1), 'titel': k['titel'], 'ort': k.get('ort', ''),
        'stufe': int(k.get('stufe', 1)), 'werte': k.get('werte', [50, 50, 50]), 'bytes': len(data),
    })
    blobs.append(data)

head = json.dumps({'name': cfg['name'], 'karten': items}, ensure_ascii=False)
out = folder / (re.sub(r'[^\w-]+', '-', cfg['name']).strip('-').lower() + '.dinokarten')
out.write_bytes(b'DINOKARTEN1\n' + head.encode('utf-8') + b'\n' + b''.join(blobs))
print('%d Karten, %.1f MB -> %s' % (len(items), out.stat().st_size / 1048576, out))
