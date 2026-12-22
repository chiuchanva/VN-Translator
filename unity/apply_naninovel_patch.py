#!/usr/bin/env python3
"""Apply a VN Translator Naninovel patch to data.unity3d without loading the large file.
Usage: python apply_naninovel_patch.py ORIGINAL.apk PATCH.json OUTPUT.unity3d
The original APK/bundle is never altered; this does not sign or install an APK.
"""
import argparse, bisect, csv, hashlib, io, json, os, re, struct, tempfile, zipfile
from pathlib import Path

def check(value,message="Cấu trúc tệp không khớp."):
    if not value: raise ValueError(message)
def align(n,k=4): return (n+k-1)//k*k
def cstr(b,p):
    q=b.index(0,p);check(q-p<=4096);return b[p:q].decode('utf-8'),q+1
def st(b,p):
    check(p>=0 and p+4<=len(b));n=struct.unpack_from('<I',b,p)[0];q=align(p+4+n);check(q<=len(b));return b[p+4:p+4+n].decode('utf-8'),q
def digest(b): return hashlib.sha256(b).hexdigest()

def lz4(data,size,flag):
    mode=flag&63
    if mode==0:check(len(data)==size);return data
    check(mode in (2,3),"Kiểu nén Unity chưa hỗ trợ.")
    p=0;out=bytearray()
    def length(n):
        nonlocal p
        if n!=15:return n
        while True:
            check(p<len(data));x=data[p];p+=1;n+=x;check(n<=size)
            if x!=255:return n
    while p<len(data):
        t=data[p];p+=1;l=length(t>>4)
        check(p+l<=len(data) and len(out)+l<=size);out.extend(data[p:p+l]);p+=l
        if p==len(data):break
        check(p+2<=len(data));dist=data[p]|(data[p+1]<<8);p+=2;check(0<dist<=len(out))
        n=length(t&15)+4;check(len(out)+n<=size)
        pattern=out[-dist:];out.extend((pattern*((n+dist-1)//dist))[:n])
    check(len(out)==size);return bytes(out)

class Bundle:
    def __init__(self,path,entry):
        self.fd=open(path,'rb');self.base=0;self.size=os.path.getsize(path)
        if zipfile.is_zipfile(path):
            with zipfile.ZipFile(path) as z:
                f=z.getinfo(entry);check(f.compress_type==0,"Giải nén data.unity3d trước nếu APK nén tệp này.")
            self.fd.seek(f.header_offset);h=self.fd.read(30);n,e=struct.unpack_from('<HH',h,26)
            check(self.fd.read(n).decode('utf-8')==entry)
            self.base=f.header_offset+30+n+e;self.size=f.file_size
        h=self.read(0,min(self.size,512));check(h.startswith(b'UnityFS\0'))
        self.version=struct.unpack_from('>I',h,8)[0];check(self.version in (6,7,8))
        self.packer,p=cstr(h,12);self.revision,p=cstr(h,p)
        size,packed,raw,flags=struct.unpack_from('>QIII',h,p);p+=20
        check(size==self.size and packed<=8*1024*1024 and raw<=8*1024*1024 and flags&64 and (not flags&0x200 or self.version==8))
        if self.version>=7:p=align(p,16)
        mp=size-packed if flags&128 else p;dp=p if flags&128 else p+packed
        if flags&0x200:dp=align(dp,16)
        data_end=mp if flags&128 else size
        b=lz4(self.read(mp,packed),raw,flags);n=struct.unpack_from('>I',b,16)[0];q=20;at=0;self.blocks=[];check(n<200000)
        for _ in range(n):
            s,c,f=struct.unpack_from('>IIH',b,q);q+=10
            check(dp+c<=data_end and s<=16*1024*1024);self.blocks.append((at,s,dp,c,f));at+=s;dp+=c
        self.total=at;self.starts=[x[0] for x in self.blocks]
        n=struct.unpack_from('>I',b,q)[0];q+=4;check(n<20000);self.nodes=[]
        for _ in range(n):
            off,len_,fl=struct.unpack_from('>QQI',b,q);q+=20;name,q=cstr(b,q)
            check(off+len_<=at);self.nodes.append([off,len_,fl,name])
        self.cache={}
    def close(self):self.fd.close()
    def read(self,p,n):
        check(0<=p<=self.size and p+n<=self.size);self.fd.seek(self.base+p);b=self.fd.read(n);check(len(b)==n);return b
    def decoded(self,i):
        if i not in self.cache:
            at,s,p,c,f=self.blocks[i];self.cache[i]=lz4(self.read(p,c),s,f)
            if len(self.cache)>8:self.cache.pop(next(iter(self.cache)))
        return self.cache[i]
    def spans(self,p,n):
        check(0<=p<=self.total and p+n<=self.total)
        i=max(0,bisect.bisect_right(self.starts,p)-1)
        while i<len(self.blocks):
            at,s,cp,c,f=self.blocks[i]
            if at>=p+n:break
            a=max(p,at);b=min(p+n,at+s)
            if b>a:yield i,a-at,b-at
            i+=1
    def fetch(self,p,n):
        check(n<=32*1024*1024);return b''.join(self.decoded(i)[a:b] for i,a,b in self.spans(p,n))
    def node(self,name):return next(x for x in self.nodes if x[3]==name)
    def directory(self,node):
        off,size,_,_=node;h=self.fetch(off,48);version=struct.unpack_from('>I',h,8)[0];check(version in (22,23) and h[16]==0)
        sz,base=struct.unpack_from('>QQ',h,24);check(sz==size and base<=16*1024*1024)
        data=self.fetch(off,base);_,p=cstr(data,48);p+=4;check(data[p]==0);p+=1;n=struct.unpack_from('<I',data,p)[0];p+=4;types=[]
        for _ in range(n):cid=struct.unpack_from('<i',data,p)[0];types.append(cid);p+=23+(16 if cid==114 else 0);check(p<=base)
        n=struct.unpack_from('<I',data,p)[0];p=align(p+4);check(n<500000 and p+n*24<=base)
        objs={}
        for i in range(n):
            entry=p+i*24;pid,rel,ln,tid=struct.unpack_from('<qQII',data,entry);check(tid<len(types) and base+rel+ln<=size)
            objs[str(pid)]=(base+rel,ln,types[tid],entry)
        return data,objs

def field_rewrite(body,edits):
    grouped={}
    for e in edits:grouped.setdefault(e['fieldOffset'],[]).append(e)
    out=[];cursor=0
    for at,es in sorted(grouped.items()):
        check(at>=cursor and at%4==0 and at+4<=len(body));ln=struct.unpack_from('<I',body,at)[0];end=align(at+4+ln);check(end<=len(body))
        old=body[at+4:at+4+ln];parts=[];p=0
        for e in sorted(es,key=lambda x:x['sub']):
            i=e['sub'];v=e['old'].encode('utf-8');new=e['value'].encode('utf-8')
            check(i>=p and i+len(v)<=len(old) and old[i:i+len(v)]==v,"Văn bản gốc không khớp patch.")
            check(len(new)<=1024*1024 and b'\0' not in new)
            parts.extend([old[p:i],new]);p=i+len(v)
        parts.append(old[p:]);payload=b''.join(parts)
        out.extend([body[cursor:at],struct.pack('<I',len(payload)),payload,b'\0'*(align(len(payload))-len(payload))]);cursor=end
    out.append(body[cursor:]);return b''.join(out)

def english_fields(data,kind,locale="en"):
    p=28
    def u():
        nonlocal p
        check(p+4<=len(data));v=struct.unpack_from('<I',data,p)[0];p+=4;return v
    def span():
        nonlocal p
        at=p;n=u();a=p;p=align(p+n);check(n<=1048576 and p<=len(data));return (at,a,n)
    def text(f):return data[f[1]:f[1]+f[2]].decode('utf-8')
    def field():return text(span())
    def loc(f):
        raw=text(f);old=raw.strip()
        return (f[0],len(raw[:len(raw)-len(raw.lstrip())].encode('utf-8')),old)
    name=field();result={}
    if kind=='i2':
        check(name=='I2Languages' and (u(),u(),u())==(0,0,1));n=u();check(0<n<=100000);terms=[];width=0
        for _ in range(n):
            key=field();typ=u();count=u();check(0<count<=128 and typ<=32);width=width or count;check(count==width)
            fields=[span() for _ in range(count)];flags=u();check(flags==count);p=align(p+flags);check(p<=len(data));touch=u();check(touch in (0,count))
            for _ in range(touch):span()
            terms.append((key,typ,fields))
        check((u(),u(),u())==(0,1,0));count=u();check(count==width);langs=[]
        for _ in range(count):field();langs.append(field().lower());u()
        check(langs.count(locale)==1);idx=langs.index(locale)
        for key,typ,fields in terms:
            if typ==0:check(key not in result);result[key]=loc(fields[idx])
    else:
        check(name.lower().endswith('.book') and u()==0);sheets=u();check(0<sheets<=256)
        for sheet in range(sheets):
            rows=u();check(0<rows<=100000);en=cmd=-1
            for i in range(rows):
                index=u();n=u();check(n<=256);fields=[span() for _ in range(n)];check(u()<=1 and u()<=1)
                if i==0:
                    h=[text(f) for f in fields];en=next((j for j,v in enumerate(h) if v.strip().lower()==('english' if locale=='en' else 'japanese')),-1);cmd=h.index('Command') if 'Command' in h else -1
                    if en>=0:check(cmd>=0 and 'Text' in h)
                elif en>=0 and en<n and cmd<n and text(fields[cmd]).strip() in ('','Selection','WaitPopup'):
                    key=f'{sheet}:{index}';check(key not in result);result[key]=loc(fields[en])
            check(':' in field())
            for _ in range(5):u()
        check(p==len(data))
    return result

def localized_fields(raw,kind):
    p=28;out={};seen=set()
    def field():
        nonlocal p
        at=p;v,p=st(raw,p);check(len(v)<=1048576 and '\0' not in v);return at,v
    def u():
        nonlocal p
        check(p+4<=len(raw));v=struct.unpack_from('<I',raw,p)[0];p+=4;return v
    def locale(v):return bool(re.fullmatch(r'[A-Za-z]{2,3}(?:[-_][A-Za-z0-9]{2,8})*',v))
    def cell(key,lang):
        check(key and len(key)<=512 and locale(lang));at,v=field();_,h=field()
        check(re.fullmatch(r'[A-Fa-f0-9]{64}|',h));identity=key+'|'+lang.lower();check(identity not in seen);seen.add(identity)
        if lang.split('-')[0].lower()=='en' and v.strip():
            out[identity]=(at,len(v[:len(v)-len(v.lstrip())].encode('utf8')),v.strip())
    _,name=field();check(name and len(name)<=256)
    if kind=='story':
        n=u();check(0<n<=50000)
        for _ in range(n):
            _,key=field();check(re.fullmatch(r'[^|]+\|[a-f0-9]{32}\|(?:OBJECTIVE|[A-Z_]+:[a-f0-9]+)',key,re.I))
            _,lang=field();cell(key,lang)
    elif kind=='catalog':
        _,fallback=field();check(locale(fallback));n=u();check(0<n<=128);languages=set()
        for _ in range(n):
            _,lang=field();check(locale(lang) and lang not in languages);languages.add(lang);field();p+=36;check(p<=len(raw))
        count=u();check(0<count<=30000)
        for _ in range(count):
            _,key=field();check(re.fullmatch(r'[A-Za-z0-9_.:-]+',key));k=u();check(0<k<=n)
            for _ in range(k):
                _,lang=field();check(lang in languages);cell(key,lang)
    else:check(False)
    check(p==len(raw));return out

def patch_bundle(bundle,patch,output):
    check(patch['format']=='VN_NANINOVEL_PATCH_V1' and (patch.get('targetLocale') in ('en','ja') or patch.get('schema')=='generic-text-ui' and re.fullmatch(r'[a-z]{2,3}',patch.get('targetLocale',''))) and patch['bundleSize']==bundle.size,"Sai APK gốc.")
    res=bundle.node('resources.assets');meta,objs=bundle.directory(res);check(digest(meta)==patch['resourcesMetadataSHA256'],"Dữ liệu gốc không khớp.")
    gm=bundle.node('globalgamemanagers');_,gos=bundle.directory(gm);rm=next(o for o in gos.values() if o[2]==147)
    b=bundle.fetch(gm[0]+rm[0],rm[1]);n=struct.unpack_from('<I',b)[0];p=4;allowed={};scenario_paths={}
    schema=patch.get('schema','naninovel');i2=schema in ('i2','i2-utage');generic=schema=='generic-text-ui'
    for _ in range(n):
        path,p=st(b,p);fid,pid=struct.unpack_from('<iq',b,p);p+=12
        low=path.lower();
        if low.startswith('scenariodata/'):scenario_paths[str(pid)]=path
        prefix='naninovel/localization/'+patch['targetLocale']+'/'
        if low.startswith(prefix):allowed[str(pid)]=low[len(prefix):]
        if i2 and low=='i2languages':allowed[str(pid)]='i2languages'
    dirs={'resources.assets':(res,meta,objs)}
    book_scripts=set()
    if generic:
        for name in {e.get('node','resources.assets') for e in patch['edits']}:
            if name=='resources.assets':continue
            node=bundle.node(name);m,o=bundle.directory(node);check(digest(m)==patch.get('nodeSignatures',{}).get(name),"Metadata text không khớp.");dirs[name]=(node,m,o)
    elif any(e.get('node','resources.assets')!='resources.assets' for e in patch['edits']):
        check(schema=='i2-utage');node=bundle.node('sharedassets0.assets');m,o=bundle.directory(node)
        check(digest(m)==patch.get('nodeSignatures',{}).get(node[3]),"Metadata Utage không khớp.")
        dirs[node[3]]=(node,m,o)
        scriptnode=bundle.node('globalgamemanagers.assets');_,scripts=bundle.directory(scriptnode)
        raw=bundle.fetch(scriptnode[0],scriptnode[1])
        for pid,(at,size,c,entry) in scripts.items():
            if c==115 and st(raw,at)[0]=='AdvImportBook':book_scripts.add(int(pid))
    group={}
    for e in patch['edits']:
        name=e.get('node','resources.assets');pid=e['pid']
        if generic:check(name in dirs)
        elif name=='resources.assets':check(pid in allowed and allowed[pid]==e['path'],"Patch không thuộc tài nguyên tiếng Anh.")
        else:check(schema=='i2-utage' and name=='sharedassets0.assets' and e['path']=='utage/book')
        group.setdefault(name,{}).setdefault(pid,[]).append(e)
    check(group,"Không có bản dịch thay đổi.")
    signatures={(x.get('node','resources.assets'),x['pid']):x for x in patch['objects']}
    replacements=[];delta=0;node_deltas={};expected={}
    for name,groups in group.items():
        node,meta,objs=dirs[name];dmeta=bytearray(meta);local_delta=0;cursor=0;count=0
        for pid,o in sorted(objs.items(),key=lambda x:x[1][0]):
            at,s,c,entry=o;check(at>=cursor);cursor=at+s
            struct.pack_into('<Q',dmeta,entry+8,at-len(meta)+local_delta)
            if pid not in groups:continue
            key=(name,pid);check(c in (49,114) and key in signatures)
            original=bundle.fetch(node[0]+at,s);check(digest(original)==signatures[key]['sha256'],"Dữ liệu văn bản gốc không khớp.")
            if generic:
                descriptor=signatures[key];record_kind=descriptor.get('recordKind') if descriptor.get('kind')=='localized-records' else None
                if record_kind:check(c==114);record_fields=localized_fields(original,record_kind)
                else:check(descriptor.get('fieldOffset')==groups[pid][0]['fieldOffset'])
                for e in groups[pid]:
                    check(e['path']==descriptor['path'] and (record_kind or e['fieldOffset']==descriptor['fieldOffset']))
                    if record_kind:
                        check(record_fields.get(e['key'])==(e['fieldOffset'],e['sub'],e['old']),'Chỉ sửa giá trị English đã xác minh.')
                    elif descriptor.get('kind')=='textasset':
                        name_text,field_at=st(original,0);check(c==49 and name_text==e['path'] and field_at==e['fieldOffset'] and e['sub']==0 and e['key']=='textasset')
                        old_text,end=st(original,field_at);check(end==len(original) and old_text==e['old'])
                        fmt=e.get('sourceFormat','json');check(fmt==descriptor.get('sourceFormat','json'))
                        if fmt=='json':json.loads(e['value'])
                        elif fmt=='table':
                            sep=e.get('separator');check(sep in (',',';','\t') and sep==descriptor.get('separator'))
                            before=list(csv.reader(io.StringIO(old_text.lstrip('\ufeff'),newline=''),delimiter=sep,strict=True))
                            after=list(csv.reader(io.StringIO(e['value'].lstrip('\ufeff'),newline=''),delimiter=sep,strict=True))
                            check(before and len(before)==len(after) and before[0]==after[0])
                            if patch['targetLocale']=='en':
                                column=[i for i,h in enumerate(before[0]) if re.fullmatch(r'(?:english|en|eng)(?:[-_ (][\w )-]+)?',h.strip(),re.I)]
                            else:
                                lang=patch['targetLocale'];check(descriptor.get('locale')==lang)
                                names={'ja':'japanese|jpn|jp|日本語','zh':'chinese|simplified chinese|traditional chinese|中文|简体中文|繁體中文|zho|chi','ko':'korean|kor|한국어','ru':'russian|rus|русский','fr':'french|fra|français','de':'german|deu|deutsch','es':'spanish|spa|español','pt':'portuguese|por','it':'italian|ita','th':'thai|ไทย','ar':'arabic','vi':'vietnamese|tiếng việt','id':'indonesian','tr':'turkish','pl':'polish','uk':'ukrainian','he':'hebrew','hi':'hindi'}
                                label='(?:'+re.escape(lang)+'|'+names.get(lang,re.escape(lang))+')'
                                column=[i for i,h in enumerate(before[0]) if (h.lower()!='id' or lang!='id') and re.fullmatch(r'(?:'+label+r'(?:[-_ (][\w )-]+)?|(?:text|value|message|dialogue)[-_ ]*'+label+r'|'+label+r'[-_ ]*(?:text|value|message|dialogue))',h.strip(),re.I)]

                            check(len(column)==1)
                            for a,b in zip(before[1:],after[1:]):
                                check(len(a)==len(b) and all(x==y for i,(x,y) in enumerate(zip(a,b)) if i!=column[0]),'Không được sửa cột ngoài ngôn ngữ nguồn.')
                        elif fmt=='unityScenarioLine':
                            check(name=='resources.assets' and scenario_paths.get(pid)==descriptor.get('resourceName'),'Không phải tài nguyên kịch bản đã xác minh.')
                            # Convert JS UTF-16 offsets to Python Unicode indices, and
                            # permit edits only to full non-directive scenario lines.
                            def units(t):return len(t.encode('utf-16-le'))//2
                            fields={}
                            for m in re.finditer(r'[^\r\n]+',old_text):
                                line=m[0];value=line.strip()
                                if not value or re.match(r'^(?:[#@;]|//|/\*|\{|\[|<\?)',value):continue
                                if re.match(r'^(?:[\w.$]+\s*=|(?:if|while|for|return|function|class)\s*\()',value,re.I):continue
                                if patch['targetLocale'] in ('zh','ja') and not re.search(r'[\u3400-\u9fff\u3040-\u30ff]',value):continue
                                start=m.start()+len(line)-len(line.lstrip());end=m.start()+len(line.rstrip())
                                fields[units(old_text[:start])]=(units(old_text[:end]),start,end,value)
                            after=[];cursor=0;changes=e.get('changes',[])
                            check(changes)
                            for change in sorted(changes,key=lambda x:x['start']):
                                f=fields.get(change['start']);v=change['v']
                                check(f and f[0]==change['end'] and f[3]==change['s'] and f[1]>=cursor and not re.search(r'[\r\n\0]',v) and not re.match(r'^\s*[#@;]',v),'Không được thay lệnh kịch bản.')
                                after.extend((old_text[cursor:f[1]],v));cursor=f[2]
                            after.append(old_text[cursor:]);check(''.join(after)==e['value'],'Bản vá thay đổi phần ngoài text.')
                        else:check(False,'Dạng TextAsset chưa hỗ trợ xuất bản vá.')
                    else:
                        _,field_at=st(original,28);extra=e['fieldOffset']-field_at-96
                        check(c==114 and descriptor.get('kind')=='ui' and extra in (0,16))
                        check(struct.unpack_from('<I',original,field_at+28)[0]<=1 and struct.unpack_from('<I',original,field_at+32+extra)[0]<=1 and struct.unpack_from('<I',original,field_at+36+extra)[0]==0)
                        _,end=st(original,e['fieldOffset']);check(end==len(original))
            if i2:
                if name!='resources.assets':
                    fid,scriptid=struct.unpack_from('<iq',original,16)
                    check(fid==1 and scriptid in book_scripts,"Không phải AdvImportBook.")
                records=english_fields(original,'i2' if name=='resources.assets' else 'utage',patch['targetLocale'])
                for e in groups[pid]:
                    check(records.get(e['key'])==(e['fieldOffset'],e['sub'],e['old']),"Chỉ sửa ô English đã chọn.")
            body=field_rewrite(original,groups[pid]);expected[key]=body;count+=1;struct.pack_into('<I',dmeta,entry+16,len(body))
            pad=(s-len(body))%16;replacements.append((node[0]+at,node[0]+at+s,body+b'\0'*pad));local_delta+=len(body)+pad-s
        check(count==len(groups));struct.pack_into('>Q',dmeta,24,node[1]+local_delta)
        replacements.append((node[0],node[0]+len(meta),bytes(dmeta)));node_deltas[name]=local_delta;delta+=local_delta
    replacements.sort(key=lambda x:x[0])
    # Keep complete unaffected compressed blocks byte-for-byte. Only changed
    # blocks / partial edges are emitted as standard uncompressed blocks.
    plan=[]
    def raw(b):
        for i in range(0,len(b),131072):
            x=b[i:i+131072]
            if x:plan.append((len(x),len(x),0,x))
    def unchanged(a,end):
        for i,x,y in bundle.spans(a,end-a):
            at,s,cp,c,f=bundle.blocks[i]
            if x==0 and y==s:plan.append((s,c,f,cp))
            else:raw(bundle.decoded(i)[x:y])
    p=0
    for a,b,data in replacements:
        check(a>=p and b>=a);unchanged(p,a);raw(data);p=b
    unchanged(p,bundle.total)
    check(sum(x[0] for x in plan)==bundle.total+delta)
    nodes=[]
    for off,s,f,n in bundle.nodes:
        off+=sum(node_deltas.get(other,0) for a,z,_,other in bundle.nodes if a+z<=off)
        s+=node_deltas.get(n,0)
        nodes.append((off,s,f,n))
    info=b'\0'*16+struct.pack('>I',len(plan))+b''.join(struct.pack('>IIH',s,c,f) for s,c,f,_ in plan)+struct.pack('>I',len(nodes))+b''.join(struct.pack('>QQI',o,s,f)+n.encode()+b'\0' for o,s,f,n in nodes)
    head=bytearray(b'UnityFS\0'+struct.pack('>I',bundle.version)+bundle.packer.encode()+b'\0'+bundle.revision.encode()+b'\0')
    at=len(head);head.extend(struct.pack('>QIII',0,len(info),len(info),0x240 if bundle.version==8 else 64))
    if bundle.version>=7:head.extend(b'\0'*(align(len(head),16)-len(head)))
    padding=b'\0'*((-(len(head)+len(info)))%16 if bundle.version==8 else 0)
    size=len(head)+len(info)+len(padding)+sum(x[1] for x in plan);struct.pack_into('>Q',head,at,size)
    output=Path(output);check(not output.exists(),"Tệp đích đã có; chọn tên khác.")
    tmp=output.with_name(output.name+'.partial');check(not tmp.exists(),"Tệp .partial đã có.")
    try:
        with tmp.open('xb') as f:
            f.write(head);f.write(info);f.write(padding)
            for s,c,flags,x in plan:f.write(bundle.read(x,c) if isinstance(x,int) else x)
        check(tmp.stat().st_size==size)
        # Verify emitted directory, target paths and exact updated fields.
        reopened=Bundle(tmp,patch['entry'])
        try:
            newdirs={}
            for (name,pid),body in expected.items():
                if name not in newdirs:
                    node=reopened.node(name);_,newobjs=reopened.directory(node);newdirs[name]=(node,newobjs)
                node,newobjs=newdirs[name];at,s,*_=newobjs[pid]
                check(reopened.fetch(node[0]+at,s)==body,"Kiểm tra xuất thất bại.")
        finally:reopened.close()
        os.replace(tmp,output);print(f"Đã ghi {output} ({size:,} bytes), {len(group)} đối tượng.")
    except BaseException:
        if tmp.exists():tmp.unlink()
        raise

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('original');ap.add_argument('patch');ap.add_argument('output');args=ap.parse_args()
    check(Path(args.original).resolve()!=Path(args.output).resolve(),"Không ghi đè lên tệp gốc.")
    patch=json.loads(Path(args.patch).read_text(encoding='utf-8-sig'));b=Bundle(args.original,patch['entry'])
    try:patch_bundle(b,patch,args.output)
    finally:b.close()
if __name__=='__main__':main()
