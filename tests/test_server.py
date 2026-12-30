"""Test de projectopslag: python3 -m unittest discover tests"""
import http.client
import json
import os
import sys
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

TMP = tempfile.TemporaryDirectory()
os.environ.update(DRAED_DATA=TMP.name, DRAED_GEBRUIKERS='jan')
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'server'))
import draed  # noqa: E402

P = {'formaat': 'draed', 'schemas': [{'naam': 'a'}]}


class Test(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        (Path(TMP.name) / 'projecten').mkdir()
        cls.s = ThreadingHTTPServer(('127.0.0.1', 0), draed.Vraag)
        threading.Thread(target=cls.s.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.s.shutdown()
        cls.s.server_close()

    def vraag(self, methode, pad, body=None, wie='jan', **kop):
        c = http.client.HTTPConnection('127.0.0.1', self.s.server_port, timeout=5)
        kop = {k.replace('_', '-'): v for k, v in kop.items()}
        if wie:
            kop['Remote-User'] = wie
        c.request(methode, pad, body if body is None or isinstance(body, bytes) else json.dumps(body), kop)
        r = c.getresponse()
        uit = r.status, r.getheader('ETag'), r.read()
        c.close()
        return uit

    def test_bewaren_en_conflict(self):
        u = '/api/projecten/Mijn%20huis'
        code, t1, _ = self.vraag('PUT', u, P)
        self.assertEqual(code, 200)
        self.assertEqual(self.vraag('GET', u)[1], t1)
        self.assertEqual(self.vraag('PUT', u, P)[0], 412)  # bestaat al
        nieuw = {**P, 'net': 'x'}
        self.assertEqual(self.vraag('PUT', u, nieuw, If_Match=t1)[0], 200)
        code, _, b = self.vraag('PUT', u, P, If_Match=t1)  # verouderd
        self.assertEqual(code, 412)
        self.assertTrue(json.loads(b)['etag'])
        self.assertEqual(json.loads(self.vraag('GET', u)[2]), nieuw)
        versies = list((Path(TMP.name) / 'versies' / 'Mijn huis').glob('*.json'))
        self.assertEqual([json.loads(v.read_text()) for v in versies], [P])
        self.assertIn('Mijn huis', [p['naam'] for p in json.loads(self.vraag('GET', '/api/projecten')[2])])

    def test_automatisch_bewaren_spaart_versies(self):
        u, tag = '/api/projecten/auto', None
        for i in range(4):
            kop = {'If_Match': tag} if tag else {}
            code, tag, _ = self.vraag('PUT', u, {**P, 'net': str(i)}, Draed_Auto='1', **kop)
            self.assertEqual(code, 200)
        versies = Path(TMP.name) / 'versies' / 'auto'
        self.assertEqual(len(list(versies.glob('*.json'))), 1)
        code, tag, _ = self.vraag('PUT', u, P, If_Match=tag)  # zelf bewaren houdt altijd een versie bij
        self.assertEqual(len(list(versies.glob('*.json'))), 2)
        code, t, b = self.vraag('HEAD', u)
        self.assertEqual((code, t, b), (200, tag, b''))

    def test_toegang(self):
        for wie in (None, '', 'piet'):
            self.assertEqual(self.vraag('GET', '/api/projecten', wie=wie)[0], 403)
            self.assertEqual(self.vraag('PUT', '/api/projecten/x', P, wie=wie)[0], 403)

    def test_foute_invoer(self):
        for naam in ('..%2Fx', '%2E%2E', 'a%2Fb', 'a.b', '', 'a%0A', 'a%00', 'x' * 61):
            self.assertEqual(self.vraag('PUT', '/api/projecten/' + naam, P)[0], 400, naam)
        for body in (b'geen json', b'[]', {'formaat': 'draed', 'schemas': []}):
            self.assertEqual(self.vraag('PUT', '/api/projecten/fout', body)[0], 400)

    def test_statisch(self):
        self.assertEqual(self.vraag('GET', '/', wie=None)[0], 200)
        self.assertEqual(self.vraag('GET', '/src/app.js', wie=None)[0], 200)
        t = self.vraag('GET', '/')[1]
        self.assertEqual(self.vraag('GET', '/', If_None_Match='W/' + t)[0], 304)
        for pad in ('/CLAUDE.md', '/server/draed.py', '/src/../CLAUDE.md', '/src/%2e%2e/prive/thuis.draed.json', '//etc/passwd', '/src', '/%00'):
            self.assertEqual(self.vraag('GET', pad)[0], 404, pad)


if __name__ == '__main__':
    unittest.main()
