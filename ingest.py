"""Build local streets and sparse Sunday-first hour counts. Run from repo root."""
import csv,json,io,zipfile,re,datetime,collections
roads=[]
index=collections.defaultdict(list)
def add(name,key,ranges,path):
    if not name or len(path)<2:return
    ranges=[int(v or 0) for v in ranges]
    r=dict(name=name,id=int(key),ranges=ranges,path=[[round(x,5),round(y,5)] for x,y in path],counts=collections.Counter(),total=0)
    roads.append(r)
    index[name.upper()].append(r)

for d in csv.DictReader(open('raw/roads.csv')):
    if d['FEATURE_CODE_DESC'] in ('Local','Collector','Major Arterial','Minor Arterial'):
        add(d['LINEAR_NAME_FULL'],d['CENTRELINE_ID'],[d[k] for k in ('LOW_NUM_ODD','HIGH_NUM_ODD','LOW_NUM_EVEN','HIGH_NUM_EVEN')],json.loads(d['geometry'])['coordinates'])
machines=collections.Counter()
dates={}
violations=collections.defaultdict(collections.Counter)
stats=collections.Counter()
archive=zipfile.ZipFile('raw/tickets.zip')
for filename in archive.namelist():
    if not filename.lower().endswith('.csv'):continue
    for row in csv.reader(io.TextIOWrapper(archive.open(filename),encoding='latin1')):
        if len(row)<10 or not row[1].isdigit():continue
        stats['records']+=1
        _,day,code,desc,_,time,where,address,*rest=row
        if where.strip() not in ('NR','OPP','AT') or any(rest[:2]) or re.search('PRIVATE|LOT|GARAGE|PARKING FACILITY',desc):continue
        m=re.fullmatch(r'(\d+) (.+)',address.strip().upper())
        if not m or len(time)!=4 or not time.isdigit() or int(time[:2])>=24 or int(time[2:])>=60:continue
        stats['eligible']+=1
        n=int(m[1])
        i=0 if n%2 else 2
        hits=[r for r in index.get(m[2],[]) if 0<r['ranges'][i]<=n<=r['ranges'][i+1]]
        if len(hits)!=1:continue
        if day not in dates:dates[day]=int(datetime.datetime.strptime(day,'%Y%m%d').strftime('%w'))*24
        r=hits[0]
        if desc in ('PARK MACHINE-REQD FEE NOT PAID','PARK-FAIL TO ACTIVATE MACHINE'):
            machines[r['id']]+=1
        r['counts'][dates[day]+int(time[:2])]+=1
        r['total']+=1
        violations[r['id']][desc]+=1
        stats['matched']+=1
for r in roads:r['top']=next(iter(dict(violations[r['id']].most_common(1))),'')
print(stats,len(roads),len(dates),min(dates),max(dates))
json.dump(roads,open('public/roads.json','w'),separators=(',',':'))

with open('public/machines.json','w') as out:
    json.dump(machines,out,separators=(',',':'))
