"""Browser smoke test for the tournament manage page (audit log + API access panels).

Serves the built web app, mocks every /api call, and drives it with Playwright.
No backend or database needed.

Setup (once):   pip install playwright   (uses your installed Chrome, no browser download)
Run:            cd apps/web && npx ng build --configuration development
                python scripts/e2e/tournament-manage-smoke.py
Env overrides:  CHROME_PATH (default: auto-detect), PORT (default 4211)
"""
import json, threading, http.server, socketserver, os, re, sys
from playwright.sync_api import sync_playwright
import shutil
REPO=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
ROOT=os.path.join(REPO,'apps','web','dist','hockeyspare-web','browser')
PORT=int(os.environ.get('PORT','4211'))
CHROME=os.environ.get('CHROME_PATH') or shutil.which('google-chrome') or shutil.which('chrome') or shutil.which('chromium') or r'C:\Program Files\Google\Chrome\Application\chrome.exe'
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=ROOT,**k)
    def do_GET(s):
        p=s.path.split('?')[0]
        if not os.path.exists(ROOT+p) or p=='/': s.path='/index.html'
        return super().do_GET()
    def log_message(s,*a): pass
socketserver.TCPServer.allow_reuse_address=True
srv=socketserver.TCPServer(("127.0.0.1",PORT),H); threading.Thread(target=srv.serve_forever,daemon=True).start()

TID='t1'
T={'id':TID,'name':'Test Cup','description':'d','rules':'r','startDate':'2026-12-20T00:00:00Z','endDate':'2026-12-21T00:00:00Z',
 'registrationMode':'OPEN','registrationDeadline':None,'registrationFeeCents':0,'contactName':'','contactEmail':'','contactPhone':'',
 'createdById':'u1','games':[],'mediaAssets':[],'volunteerShifts':[],'teams':[],'brackets':[],'sponsors':[],'announcements':[],'venues':[],'infoListings':[],'lostFoundItems':[],
 'status':'PUBLISHED','logoUrl':None}
USER={'id':'u1','email':'o@x.com','firstName':'Olive','lastName':'Owner','createdAt':'2026-01-01T00:00:00Z','appRole':'ADMIN'}
state={'keys':[], 'hooks':[], 'seq':0}
AUDIT=[{'id':'a1','action':'GAME_ADDED','detail':'Game A3 added','createdAt':'2026-12-10T12:00:00Z','user':{'id':'u1','email':'o@x.com','firstName':'Olive','lastName':'Owner'}},
       {'id':'a2','action':'TEAM_ADDED','detail':'Team Bears','createdAt':'2026-12-10T13:00:00Z','user':None}]
unmatched=[]; calls=[]
def handle(route):
    req=route.request; u=req.url.split('/api',1)[1].split('?')[0]; m=req.method
    calls.append((m,u))
    def ok(b,s=200): route.fulfill(status=s,content_type='application/json',body=json.dumps(b))
    if u==f'/tournaments/{TID}' and m=='GET': return ok(T)
    if u.endswith('/audit-log'): return ok(AUDIT)
    if u.endswith('/api-keys') and m=='GET': return ok(state['keys'])
    if u.endswith('/api-keys') and m=='POST':
        state['seq']+=1; lab=json.loads(req.post_data)['label']
        k={'id':f'k{state["seq"]}','label':lab,'keyPrefix':'hsk_abcd','revokedAt':None,'lastUsedAt':None,'createdAt':'2026-12-11T00:00:00Z'}
        state['keys'].append(k); return ok({**k,'key':'hsk_abcd_SECRETVALUE123'},201)
    mm=re.search(r'/api-keys/(\w+)$',u)
    if mm and m in('DELETE','POST','PATCH'):
        for k in state['keys']:
            if k['id']==mm.group(1): k['revokedAt']='2026-12-11T01:00:00Z'
        return ok({})
    if u.endswith('/webhooks') and m=='GET': return ok(state['hooks'])
    if u.endswith('/webhooks') and m=='POST':
        state['seq']+=1; b=json.loads(req.post_data)
        h={'id':f'h{state["seq"]}','url':b['url'],'secret':b.get('secret') or 'autosecret'}
        state['hooks'].append(h); return ok(h,201)
    mm=re.search(r'/webhooks/(\w+)$',u)
    if mm and m=='DELETE':
        state['hooks']=[h for h in state['hooks'] if h['id']!=mm.group(1)]; return ok({})
    if m=='GET': unmatched.append(u); return ok({'message':'nf'},404)
    unmatched.append(m+' '+u); return ok({})

os.makedirs(os.path.join(os.path.dirname(__file__),'out'),exist_ok=True)
res=[]
def check(name,cond): res.append((name,bool(cond))); print(('PASS' if cond else 'FAIL'),name)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1280,'height':900})
    ctx.add_init_script("sessionStorage.setItem('token','tok');sessionStorage.setItem('auth_user',%s);localStorage.setItem('lang','en')"%json.dumps(json.dumps(USER)))
    pg=ctx.new_page(); errs=[]
    pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.route('**/api/**',handle)
    pg.goto(f'http://127.0.0.1:{PORT}/tournaments/{TID}/manage'); pg.wait_for_selector('app-tournament-manage-audit-log',timeout=20000)
    # audit log
    al=pg.locator('app-tournament-manage-audit-log')
    check('audit card present',al.count()==1)
    check('audit collapsed initially',al.locator('table').count()==0)
    al.get_by_role('button',name='Show').click(); pg.wait_for_selector('app-tournament-manage-audit-log table')
    check('audit rows (2)',al.locator('tbody tr').count()==2)
    check('audit label translated "Game added"',al.get_by_text('Game added').count()==1)
    check('audit shows owner name',al.get_by_text('Olive Owner').count()==1)
    check('audit shows System for no user',al.get_by_text('System').count()==1)
    al.locator('input').fill('A3'); check('filter A3 -> 1 row',al.locator('tbody tr').count()==1)
    al.locator('input').fill('zzz'); check('filter nomatch message',al.get_by_text('Nothing matches that filter.').count()==1)
    al.locator('input').fill('')
    al.get_by_role('button',name='Hide').click(); pg.wait_for_timeout(300); check('audit hides',al.locator('table').count()==0)
    al.screenshot(path=os.path.join(os.path.dirname(__file__),'out','audit.png'))
    # api access
    ac=pg.locator('app-tournament-manage-api-access')
    ac.scroll_into_view_if_needed()
    check('api card present',ac.count()==1)
    check('api empty state',ac.get_by_text('No API keys yet.').count()==1)
    ac.get_by_placeholder('e.g. Scoreboard app').fill('Scoreboard'); ac.get_by_role('button',name='Generate key').click()
    pg.wait_for_selector('app-tournament-manage-api-access >> text=Copy this key now')
    check('one-time key shown',ac.get_by_text('hsk_abcd_SECRETVALUE123').count()==1)
    check('key row listed Active',ac.locator('tbody tr').count()==1 and ac.get_by_text('Active').count()==1)
    check('label input reset',ac.get_by_placeholder('e.g. Scoreboard app').input_value()=='')
    ac.get_by_role('button',name='Revoke').click(); pg.wait_for_selector('app-tournament-manage-api-access >> text=Revoked')
    check('key revoked + banner cleared',ac.get_by_text('Revoked').count()==1 and ac.get_by_text('Copy this key now').count()==0)
    ac.get_by_placeholder('https://your-app.example.com/webhook').fill('https://h.example.com/x')
    ac.get_by_role('button',name='Add',exact=True).click(); pg.wait_for_selector('app-tournament-manage-api-access >> text=https://h.example.com/x')
    check('webhook added w/ autogen secret',ac.get_by_text('autosecret').count()==1)
    ac.screenshot(path=os.path.join(os.path.dirname(__file__),'out','api.png'))
    ac.locator('button',has_text='Remove').click(); pg.wait_for_selector('app-tournament-manage-api-access >> text=No webhooks yet.')
    check('webhook removed',ac.get_by_text('No webhooks yet.').count()==1)
    # remount sanity: reload shows persisted key
    pg.reload(); pg.wait_for_selector('app-tournament-manage-api-access'); pg.wait_for_selector('app-tournament-manage-api-access tbody tr')
    check('reload re-fetches keys',pg.locator('app-tournament-manage-api-access tbody tr').count()==1)
    errs=[e for e in errs if 'Failed to load resource' not in e and 'team role' not in e]; check('no app errors (network noise filtered)',not errs)
    if errs: print(errs[:5])
    b.close()
print('unmatched GETs:',sorted(set(unmatched)))
print(sum(1 for _,c in res if c),'/',len(res))
sys.exit(0 if all(c for _,c in res) else 1)
