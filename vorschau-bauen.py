"""Baut aus app/ eine einzelne HTML-Datei zum Ausprobieren (ohne Server, Daten bleiben im Browser)."""
import base64,re,pathlib
R=pathlib.Path(__file__).parent; A=R/'app'; s=(A/'index.html').read_text('utf8')
b=lambda f:base64.b64encode((A/f).read_bytes()).decode()
s=re.sub(r'url\((vendor/[^)]+woff2)\)',lambda m:f'url(data:font/woff2;base64,{b(m[1])})',s)
s=s.replace('<script src="vendor/supabase.min.js"></script>\n','')
s=s.replace('<script src="config.js"></script>','').replace('<script src="demo.js"></script>','<script>\n'+(A/'demo.js').read_text('utf8')+'</script>')
s=s.replace('<link rel="manifest" href="manifest.json">\n','').replace('href="icon-192.png"',f'href="data:image/png;base64,{b("icon-192.png")}"')
s=s.replace("navigator.serviceWorker.register('sw.js')","Promise.reject()")
assert 'src="' not in s.split('<style>')[0]
o=R/'Spross-Vorschau.html'; o.write_text(s,'utf8'); print(o,len(s)//1024,'KB')
