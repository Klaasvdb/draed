"""dræd op een eigen server: geeft de statische site en bewaart projecten.

Alleen Python-standaardbibliotheek. Heeft zelf geen login: draai dit achter een proxy die de
aangemelde gebruiker in de header Remote-User zet (Caddy + Authelia). Zonder toegelaten
gebruiker geeft de projectopslag niets prijs.
"""
import datetime as dt
import hashlib
import json
import mimetypes
import os
import re
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

WEB = Path(os.environ.get('DRAED_WEB', Path(__file__).resolve().parent.parent)).resolve()
DATA = Path(os.environ.get('DRAED_DATA', '/data'))
GEBRUIKERS = {g.strip() for g in os.environ.get('DRAED_GEBRUIKERS', '').split(',') if g.strip()}
POORT = int(os.environ.get('DRAED_POORT', '8000'))
MAX = 30 * 1024 * 1024
VERSIES = 100
AUTO_TUSSEN = 300  # seconden: bij automatisch bewaren hoogstens zo vaak een oude versie bijhouden
NAAM = re.compile(r'[^\W_][\w \-]{0,59}')
SLOT = threading.Lock()


def etag(inhoud):
    return '"' + hashlib.sha256(inhoud).hexdigest()[:32] + '"'


def pad_van(naam):
    return DATA / 'projecten' / (naam + '.json')


def schrijf(pad, inhoud):
    pad.parent.mkdir(parents=True, exist_ok=True)
    tmp = pad.with_suffix('.tmp')
    with open(tmp, 'wb') as f:
        f.write(inhoud)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, pad)


def bewaar_versie(naam, inhoud, auto=False):
    """Zet de vorige inhoud opzij voor ze overschreven wordt; de oudste versies vallen weg."""
    map_ = DATA / 'versies' / naam
    if auto and any(time.time() - p.stat().st_mtime < AUTO_TUSSEN for p in map_.glob('*.json')):
        return
    schrijf(map_ / (dt.datetime.now().strftime('%Y%m%d-%H%M%S-%f') + '.json'), inhoud)
    for oud in sorted(map_.glob('*.json'))[:-VERSIES]:
        oud.unlink()


class Vraag(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    server_version = 'draed'
    sys_version = ''
    timeout = 60

    def log_message(self, *a):
        pass

    def stuur(self, code, inhoud=b'', soort='application/json; charset=utf-8', **kop):
        if not isinstance(inhoud, bytes):
            inhoud = json.dumps(inhoud, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', soort)
        self.send_header('Content-Length', str(0 if code == 304 else len(inhoud)))
        self.send_header('Cache-Control', kop.pop('cache', 'no-store'))
        for k, v in kop.items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != 'HEAD' and code != 304:
            self.wfile.write(inhoud)

    def fout(self, code, tekst, **extra):
        self.close_connection = True  # de body is misschien niet gelezen
        self.stuur(code, {'fout': tekst, **extra}, Connection='close')

    def route(self):
        return urllib.parse.unquote(urllib.parse.urlsplit(self.path).path)

    def project(self, route):
        naam = route[len('/api/projecten/'):]
        return naam if NAAM.fullmatch(naam) and naam == naam.strip() else None

    def mag(self):
        if self.headers.get('Remote-User') in GEBRUIKERS:
            return True
        self.fout(403, 'Geen toegang')
        return False

    def do_GET(self):
        route = self.route()
        if route == '/gezond':
            return self.stuur(200, b'ok', 'text/plain')
        if route.startswith('/api/'):
            return self.mag() and self.api_get(route)
        self.statisch(route)

    do_HEAD = do_GET

    def api_get(self, route):
        if route == '/api/projecten':
            lijst = [{'naam': p.stem, 'gewijzigd': int(p.stat().st_mtime * 1000)}
                     for p in (DATA / 'projecten').glob('*.json')]
            return self.stuur(200, sorted(lijst, key=lambda p: -p['gewijzigd']))
        naam = self.project(route) if route.startswith('/api/projecten/') else None
        try:
            if not naam:
                raise FileNotFoundError
            inhoud = pad_van(naam).read_bytes()
        except FileNotFoundError:
            return self.fout(404, 'Dit project bestaat niet')
        self.stuur(200, inhoud, ETag=etag(inhoud))

    def do_PUT(self):
        if not self.mag():
            return
        route = self.route()
        if not route.startswith('/api/projecten/'):
            return self.fout(404, 'Onbekend adres')
        naam = self.project(route)
        if not naam:
            return self.fout(400, 'Gebruik voor de naam alleen letters, cijfers, spaties en streepjes (hoogstens 60 tekens)')
        try:
            lengte = int(self.headers.get('Content-Length', ''))
        except ValueError:
            return self.fout(411, 'Lengte ontbreekt')
        if not 0 < lengte <= MAX:
            return self.fout(413, 'Het project is te groot')
        inhoud = self.rfile.read(lengte)
        try:
            d = json.loads(inhoud)
            goed = (len(inhoud) == lengte and d['formaat'] == 'draed'
                    and isinstance(d['schemas'], list) and d['schemas'])
        except (ValueError, KeyError, TypeError):
            goed = False
        if not goed:
            return self.fout(400, 'Dit is geen dræd-project')
        with SLOT:
            pad = pad_van(naam)
            oud = pad.read_bytes() if pad.exists() else None
            # If-Match: wijzig enkel de versie die de editor geopend had. Zonder If-Match: enkel een nieuw project.
            if self.headers.get('If-Match') != (etag(oud) if oud is not None else None):
                return self.fout(412, 'Het project is intussen gewijzigd', etag=etag(oud) if oud is not None else None)
            if oud is not None and oud != inhoud:
                bewaar_versie(naam, oud, self.headers.get('Draed-Auto') == '1')
            schrijf(pad, inhoud)
        self.stuur(200, {'naam': naam}, ETag=etag(inhoud))

    def statisch(self, route):
        # Alleen de bestanden van de site zelf, nooit iets anders uit de map
        deel = 'index.html' if route == '/' else route.lstrip('/')
        pad = (WEB / deel).resolve() if '\0' not in deel else WEB
        toegelaten = pad == WEB / 'index.html' or any((WEB / m) in pad.parents for m in ('src', 'voorbeeld'))
        if not toegelaten or not pad.is_file():
            return self.fout(404, 'Niet gevonden')
        inhoud = pad.read_bytes()
        tag = etag(inhoud)
        # Caddy maakt er bij compressie een zwakke of aangevulde ETag van
        bekend = tag.strip('"') in self.headers.get('If-None-Match', '')
        soort = mimetypes.guess_type(pad.name)[0] or 'application/octet-stream'
        if soort.startswith('text/') or soort.endswith(('javascript', 'json')):
            soort += '; charset=utf-8'
        self.stuur(304 if bekend else 200, inhoud, soort, cache='no-cache', ETag=tag)


def main():
    if not GEBRUIKERS:
        print('Let op: DRAED_GEBRUIKERS is leeg, dus niemand kan aan de projecten', flush=True)
    (DATA / 'projecten').mkdir(parents=True, exist_ok=True)
    ThreadingHTTPServer(('', POORT), Vraag).serve_forever()


if __name__ == '__main__':
    main()
