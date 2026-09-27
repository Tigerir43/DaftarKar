"""Loads a page in a real browser, computes EasyList cosmetic CSS for its DOM with
@ghostery/adblocker (same filters uBlock Origin / ABP / AdGuard ship by default),
injects it like a content blocker does, and reports whether the Continue button is visible."""
import json, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
from selenium import webdriver
from selenium.webdriver.firefox.options import Options as FF
from selenium.webdriver.edge.options import Options as EDGE
from selenium.webdriver.chrome.options import Options as CH

url, browser, w, h, tag = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
hub = sys.argv[6] if len(sys.argv) > 6 else 'http://localhost:4444/wd/hub'
o = {'firefox': FF, 'edge': EDGE, 'chrome': CH}[browser]()
if browser == 'firefox' and w < 500:
    # Responsive/mobile mode: profile userChrome.css lifts Firefox's 500px minimum window width.
    from selenium.webdriver.firefox.firefox_profile import FirefoxProfile
    prof = FirefoxProfile(os.path.join(HERE, 'ffprof'))
    prof.set_preference('toolkit.legacyUserProfileCustomizations.stylesheets', True)
    prof.set_preference('general.useragent.override', 'Mozilla/5.0 (Android 14; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0')
    o.profile = prof
if browser in ('edge', 'chrome') and w < 500:
    o.add_experimental_option('mobileEmulation', {'deviceMetrics': {'width': w, 'height': h, 'pixelRatio': 3}, 'userAgent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0 Mobile Safari/537.36 EdgA/153.0'})
d = webdriver.Remote(hub, options=o)
d.set_window_rect(0, 0, w, h + 85)
d.get(url); time.sleep(1)
dom = d.execute_script("""const c=new Set(),i=new Set(),hr=new Set();document.querySelectorAll('*').forEach(e=>{e.classList.forEach(x=>c.add(x));if(e.id)i.add(e.id);if(e.href)hr.add(e.href)});return JSON.stringify({classes:[...c],ids:[...i],hrefs:[...hr]})""")
css = subprocess.run(['node', os.path.join(HERE, 'cosmetic.mjs'), url, dom], capture_output=True, text=True).stdout
ours = [c for c in json.loads(dom)['classes'] if f'.{c},' in css + ',' or f'.{c}\n' in css + '\n']
probe = """const a=document.querySelector('#pt-install-continue')||document.querySelector('a[href*="step=setup"]');
if(!a) return {found:false,vw:innerWidth,vh:innerHeight};
const r=a.getBoundingClientRect(), cs=getComputedStyle(a); const bar=document.querySelector('.pa-install-bar a, .ad-install-bar a, [data-install-bar] a');
const br=bar&&bar.getBoundingClientRect();
return {found:true,vw:innerWidth,vh:innerHeight,display:cs.display,top:Math.round(r.top),bottom:Math.round(r.bottom),
 visibleNoScroll: cs.display!=='none' && r.height>0 && r.top>=0 && r.bottom<=innerHeight,
 barVisible: !!br && br.height>0 && br.top>=0 && br.bottom<=innerHeight}"""
before = d.execute_script(probe)
d.execute_script("const s=document.createElement('style');s.textContent=arguments[0].replace(/\\n?$/,'')+'{display:none!important}';document.documentElement.appendChild(s);", css.strip().rstrip(',') if css.strip() else 'x-none')
time.sleep(0.3)
after = d.execute_script(probe)
d.save_screenshot(tag + '.png')
print(json.dumps({'tag': tag, 'ua': d.execute_script('return navigator.userAgent').split(')')[-1].strip(), 'blockedClassesOnPage': ours, 'noBlocker': before, 'withEasyList': after}, ensure_ascii=False))
d.quit()
