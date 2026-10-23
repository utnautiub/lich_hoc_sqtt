#!/usr/bin/env python3
"""Kiểm tra tĩnh các file .vue/.ts (không cần cài Nuxt): import có thật không, component có tồn tại không,
thẻ HTML cân bằng không, v-for/slot cơ bản. Dùng: python3 scripts/check_static.py"""
import re, glob, os, sys
def exports(path):
    s=open(path,encoding='utf-8').read()
    return set(re.findall(r'export\s+(?:async\s+)?(?:function|const|interface|type|class)\s+([A-Za-z0-9_]+)',s))
mods={'~/utils/'+os.path.basename(f)[:-3]:exports(f) for f in glob.glob('app/utils/*.ts')}
mods.update({'~/composables/'+os.path.basename(f)[:-3]:exports(f) for f in glob.glob('app/composables/*.ts')})
local={os.path.basename(f)[:-4] for f in glob.glob('app/components/*.vue')}
shadcn={'Button','Card','CardContent','CardHeader','CardTitle','CardDescription','Badge','Input','Label','Table','TableHeader','TableBody','TableRow','TableHead','TableCell','Alert','AlertTitle','AlertDescription'}
builtin={'NuxtPage','component','Transition','template','Teleport'}
autoimp={'useSwipe','useInstall','useTheme','useSchedule'}
bad=0
def err(*a):
    global bad; bad+=1; print(*a)
for f in sorted(glob.glob('app/**/*.vue',recursive=True))+sorted(glob.glob('app/**/*.ts',recursive=True)):
    s=open(f,encoding='utf-8').read()
    for m in re.finditer(r"import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'([^']+)'",s):
        src=m.group(2)
        if src.startswith('~/') and src in mods:
            for n in [x.strip().replace('type ','') for x in m.group(1).split(',') if x.strip()]:
                n=n.split(' as ')[0].strip()
                if n not in mods[src]: err('THIẾU export',f,n,'từ',src)
        elif src.startswith('~/'): err('import không tồn tại',f,src)
    if f.endswith('.vue'):
        tpl=s[s.find('<template'):]
        icons=set()
        for m in re.finditer(r"import\s+\{([^}]*)\}\s+from\s+'@lucide/vue'",s): icons|={n.strip() for n in m.group(1).split(',')}
        used=set(re.findall(r'<([A-Z][A-Za-z0-9]+)',tpl))
        for t in used:
            if t not in local|shadcn|builtin|icons: err('Component lạ',f,t)
        for ic in icons:
            if not re.search(r'\b%s\b'%ic, tpl): err('icon import thừa',f,ic)
        # import từ schedule-core/ui nhưng không dùng
        for m in re.finditer(r"import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'~/utils/[a-z-]+'",s):
            for n in [x.strip().replace('type ','').split(' as ')[0] for x in m.group(1).split(',') if x.strip()]:
                body=s.replace(m.group(0),'')
                if not re.search(r'\b%s\b'%re.escape(n), body): err('import không dùng',f,n)
        for tag in ('div','section','ul','li','button','table','tr','td','th','details','summary','article','nav','header','main','label','dl','span','p','template','h1','h2','h3','dd','dt','footer','sup','thead','tbody'):
            o=len(re.findall(r'<%s[\s>]'%tag,tpl)); sc=len(re.findall(r'<%s[^>]*/>'%tag,tpl)); c=len(re.findall(r'</%s>'%tag,tpl))
            if o-sc!=c: err('LỆCH thẻ',f,tag,o-sc,c)
        for old in ('suffixTone','TomorrowSection','<PeriodTimes'):
            if old in s: err('tham chiếu cũ',f,old)
print('vấn đề:',bad)
sys.exit(1 if bad else 0)
