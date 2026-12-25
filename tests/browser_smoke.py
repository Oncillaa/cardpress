"""CardPress acceptance: locally served nested path, real PDF content/geometry, offline file and touch UI.
Requires Python 3, Playwright, PyMuPDF and Chromium. Run with --screenshots to refresh docs.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import urlparse
import fitz
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
def passed(label): print('ok:',label,flush=True)
def download(p,kind):
    p.locator('#export').click()
    with p.expect_download() as job:p.locator('#'+kind).click()
    obj=job.value
    assert obj.failure() is None
    return Path(obj.path()).read_bytes()
def paste(p, text):
    p.locator('#import').click();p.locator('#paste').fill(text);p.locator('#apply-tsv').click()
def withfile(p, name, content):
    p.locator('#import').click()
    p.locator('#file').set_input_files({'name':name,'mimeType':'application/json' if name.endswith('.json') else 'text/plain','buffer':content})
def button_ids(p):return p.locator('#cardlist button').evaluate_all('(xs)=>xs.map(x=>x.dataset.id)')
def check_pdf(blob, stock, paper, edge, total):
    """Independent paper geometry: locate unique printed tag anchors, not browser DOM positions."""
    dims={'A4':(210,297),'Letter':(215.9,279.4)};w,h=dims[paper];cw,ch={'pocket':(85,55),'classic':(89,64)}[stock]
    col=int((w-20+3)//(cw+3));rows=int((h-20+3)//(ch+3));per=col*rows
    offset=(w-(col*cw+(col-1)*3))/2,(h-(rows*ch+(rows-1)*3))/2
    doc=fitz.open(stream=blob,filetype='pdf');pages=(total+per-1)//per
    assert len(doc)==pages*2, (paper,edge,len(doc),pages)
    points=72/25.4
    for i,pg in enumerate(doc):
        assert abs(pg.rect.width/points-w)<.5 and abs(pg.rect.height/points-h)<.5,(paper,pg.rect)
        words={v[4]:v[:4] for v in pg.get_text('words')}
        expected=list(range((i//2)*per+1,min((i//2+1)*per,total)+1))
        assert {k for k in words if k.startswith('TAG')}=={'TAG'+str(j).zfill(2) for j in expected}
        for j in expected:
            idx=(j-1)%per;r,c=divmod(idx,col)
            if i%2:
                if edge=='long':c=col-1-c
                else:r=rows-1-r
            word=words['TAG'+str(j).zfill(2)]
            actual=(word[0]/points,word[1]/points)
            target=(offset[0]+c*(cw+3)+4.8,offset[1]+r*(ch+3)+4.2)
            assert all(abs(a-e)<1.1 for a,e in zip(actual,target)),(i,j,actual,target)
            assert ('A' if i%2 else 'Q')+str(j).zfill(2) in words,(i,j)
    doc.close()

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--chromium',default=os.getenv('CHROMIUM_BIN'));parser.add_argument('--screenshots',action='store_true');args=parser.parse_args()
    subprocess.run(['node','tools/build-portable.mjs'],cwd=ROOT,check=True)
    sv=subprocess.Popen(['node','server.mjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True,env={**os.environ,'PORT':'0','BASE_PATH':'/apps/cardpress/'})
    try:
        u=sv.stdout.readline().strip()
        with tempfile.TemporaryDirectory() as dest,sync_playwright() as pw:
            tmp=Path(dest);br=pw.chromium.launch(executable_path=args.chromium,args=['--disable-dev-shm-usage'])
            c=br.new_context(locale='en-US',viewport={'width':1440,'height':1000},accept_downloads=True)
            p=c.new_page();p.set_default_timeout(6000);err=[];requests=[];bad=[]
            p.on('pageerror',lambda e:err.append(str(e)));p.on('request',lambda r:requests.append(r.url));p.on('response',lambda r:bad.append([r.status,r.url]) if r.status>=400 else None)
            p.on('dialog',lambda dialog:dialog.accept());p.goto(u)
            expect(p.locator('.carditem')).to_have_count(9);expect(p.locator('#report')).to_contain_text('Ready to print')
            assert p.evaluate('localStorage.length+sessionStorage.length')==0
            assert p.evaluate('document.documentElement.scrollWidth===innerWidth')
            if args.screenshots:p.screenshot(path=str(ROOT/'docs/desktop.png'),full_page=True)
            passed('relative-path app boot, synthetic deck and desktop proof')
            p.locator('#add').click();expect(p.locator('.carditem')).to_have_count(10);p.locator('#front').fill('Test card')
            p.locator('#clone').click();expect(p.locator('.carditem')).to_have_count(11)
            original=button_ids(p);p.locator('#up').click();assert button_ids(p)[-2:]==original[-2:][::-1]
            p.locator('#delete').click();expect(p.locator('.carditem')).to_have_count(10)
            p.locator('#save').click();assert p.evaluate('localStorage.length')==1;p.reload()
            expect(p.locator('.carditem')).to_have_count(10);p.locator('#forget').click();assert p.evaluate('localStorage.length')==0
            passed('structured add/duplicate/reorder/delete, explicit persistence and erase')
            # Literal text in content is data, never an executable element.
            paste(p,'front\tback\ttag\n"A </script> & <b>literal</b>"\t"line one\nline two"\tPrint')
            expect(p.locator('.carditem')).to_have_count(1);expect(p.locator('#front')).to_have_value('A </script> & <b>literal</b>')
            assert p.locator('.press-text b').count()==0
            data=json.loads(download(p,'json'));assert data['cards'][0]['back']=='line one\nline two'
            html=download(p,'html');assert b'&lt;/script&gt;' in html and b'<script ' not in html and b"script-src 'none'" in html
            f=tmp/'inert.html';f.write_bytes(html)
            pc=br.new_context(offline=True);q=pc.new_page();req=[];q.on('request',lambda r:req.append(r.url));q.goto(f.as_uri());assert q.locator('script,form').count()==0
            assert q.locator('.press-text').first.text_content()=='A </script> & <b>literal</b>'
            assert not any(url.startswith(('http:','https:')) for url in req);pc.close()
            passed('literal imported markup, quoted multiline TSV, JSON roundtrip, offline script-free printable HTML')
            p.locator('#front').fill('=literal');p.locator('#back').fill('-12');raw=download(p,'tsv').decode();safe=download(p,'safetsv').decode()
            assert '=literal\t-12' in raw and "'=literal\t'-12" in safe
            passed('spreadsheet-safe TSV differs explicitly from lossless TSV')
            badjson={**data,'version':55};withfile(p,'bad.json',json.dumps(badjson).encode());expect(p.locator('#import-error')).to_contain_text('Unsupported')
            expect(p.locator('#front')).to_have_value('=literal');p.locator('#import-dialog [data-close]').first.click()
            paste(p,'wrong one column');expect(p.locator('#import-error')).to_contain_text('2 or 3 columns');p.locator('#import-dialog [data-close]').first.click()
            assert len(button_ids(p))==1
            passed('malformed project and bad TSV are rejected without replacing the open deck')
            # Synthetic tags are unique so PDF coordinates can be checked independently on both faces.
            rows=['front\tback\ttag']+[f'Q{i:02}\tA{i:02}\tTAG{i:02}' for i in range(1,12)]
            paste(p,'\n'.join(rows));expect(p.locator('.carditem')).to_have_count(11)
            for paper,stock,edge in [('A4','pocket','long'),('A4','classic','short'),('Letter','classic','long'),('Letter','pocket','short')]:
                p.locator('#paper').select_option(paper);p.locator('#stock').select_option(stock);p.locator('#flip').select_option(edge)
                pdf=p.pdf(print_background=True,prefer_css_page_size=True);check_pdf(pdf,stock,paper,edge,11)
                h=download(p,'html');file=tmp/(paper+'-'+stock+'-'+edge+'.html');file.write_bytes(h)
                off=br.new_context(offline=True);oq=off.new_page();oq.goto(file.as_uri());other=oq.pdf(print_background=True,prefer_css_page_size=True);check_pdf(other,stock,paper,edge,11);off.close()
            passed('eight real Chromium PDFs: A4/Letter × both duplex edges in the editor and exported offline HTML; unique face anchors, partial sheets and actual media boxes')
            p.locator('#back').fill(('line\n'*90)[:449]);expect(p.locator('#report')).to_contain_text('Review before printing')
            p.locator('#export').click();p.locator('#html').click();expect(p.locator('#toast')).to_contain_text('Fix blank or overflowing')
            blob=p.pdf(prefer_css_page_size=True);doc=fitz.open(stream=blob,filetype='pdf');assert len(doc)==1 and 'overflowing' in doc[0].get_text();doc.close()
            p.locator('#back').fill('');expect(p.locator('#report')).to_contain_text('Both sides need text')
            passed('readability/required-side preflight blocks incomplete clipping in print; manual browser print gives a warning page')
            assert not err,err;assert not bad,bad
            assert not [r for r in requests if r.startswith(('https:','http:')) and urlparse(r).netloc!=urlparse(u).netloc],requests
            passed('no JS exceptions, response errors or external HTTP traffic')
            c.close()
            for width in [320,390,760,1024]:
                c=br.new_context(viewport={'width':width,'height':844},has_touch=True,is_mobile=width<=760,locale='ru-RU');q=c.new_page();q.goto(u)
                expect(q.locator('#print')).to_have_text('Печать / PDF');expect(q.locator('#num-cards')).to_have_text('09')
                assert q.evaluate('document.documentElement.scrollWidth')==width
                if width==390 and args.screenshots:q.screenshot(path=str(ROOT/'docs/mobile.png'),full_page=True)
                if width<=760:
                    q.locator('#side-back').tap();expect(q.locator('#side-back')).to_have_attribute('aria-pressed','true')
                    q.locator('[data-pick="c3"]').tap();expect(q.locator('#front')).to_have_value('Зачем открывать диафрагму?')
                    q.locator('[data-panel="setup"][type=button]').tap();q.locator('#flip').select_option('short')
                    expect(q.locator('#report')).to_contain_text('Можно печатать')
                c.close()
            passed('Russian touch proof → card editor → duplex settings; 320/390/760/1024 widths without horizontal overflow')
            c=br.new_context(offline=True,locale='en-US',accept_downloads=True);q=c.new_page();err=[];req=[];q.on('pageerror',lambda e:err.append(str(e)));q.on('request',lambda r:req.append(r.url))
            q.goto((ROOT/'dist/CardPress.html').resolve().as_uri());expect(q.locator('.carditem')).to_have_count(9)
            js=q.locator('script').inner_text();from base64 import b64encode
            digest=b64encode(hashlib.sha256(js.encode()).digest()).decode();assert digest in q.locator('meta[http-equiv="Content-Security-Policy"]').get_attribute('content')
            q.locator('#lang').click();expect(q.locator('#print')).to_have_text('Печать / PDF')
            paste(q,'front\tback\nЛинза\tОптический элемент')
            expect(q.locator('.carditem')).to_have_count(1);html=download(q,'html').decode();assert 'Линза' in html and 'Оптический элемент' in html
            assert not err,err;assert not [r for r in req if r.startswith(('http:','https:'))]
            passed('single-file editor offline, fixed script digest, language switch, edit and export')
            c.close();br.close()
    finally:sv.terminate();sv.wait()
if __name__=='__main__':main()
