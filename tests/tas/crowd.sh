#!/bin/bash
# tests/tas/crowd.sh tag [root] [minutes=20]: 60 beginners in 6 processes, logs in shots/crowd/; stars after 5, 10 and 20 minutes, which stars, which glitches
R=$(cd "$(dirname "$0")/../.." && pwd); tag=$1; root=${2:-$R}; min=${3:-20}; cd "$root" || exit 1
mkdir -p $R/shots/crowd
for k in 1 11 21 31 41 51; do node tests/tas/naive.ts 10 $min $k > $R/shots/crowd/$tag-$k.log 2>&1 & done; wait
node -e '
const fs=require("fs"),[,R,tag]=process.argv,H=new Set("first mushrooms plaza plughole clocktower geode nostril slide terrace".split(" ")),people=[],sum={},stuck={};
for(const k of [1,11,21,31,41,51]){const s=fs.readFileSync(`${R}/shots/crowd/${tag}-${k}.log`,"utf8");if(/Error/.test(s))console.log("ERROR in",k,s.match(/.*Error.*/)[0]);
for(const m of s.matchAll(/^player \d+: \d+ stars \(([^)]*)\)/gm))people.push(m[1].split(", ").filter(Boolean).map(x=>{const [id,t]=x.split(" ");return{id,t:+t}}));
for(const m of s.matchAll(/^(\w+): (\d+)\/10, ([\d. ]+), x(\d+), ([\d.]+)/gm)){const e=sum[m[1]]??=0;sum[m[1]]=e+ +m[2];}
for(const m of s.match(/stuck for 8 s: (.*)/)?.[1].matchAll(/(-?\d+, -?\d+, -?\d+) \((\d+)\)/g)??[])stuck[m[1]]=(stuck[m[1]]??0)+ +m[2];}
const mid=a=>{a=a.slice().sort((x,y)=>x-y);return a[a.length>>1]},avg=a=>(a.reduce((x,y)=>x+y,0)/a.length).toFixed(2);
console.log(tag,people.length,"people");
for(const m of [2,5,10,20]){const all=people.map(p=>p.filter(s=>s.t<=m).length),h=people.map(p=>p.filter(s=>s.t<=m&&H.has(s.id)).length);console.log(`after ${String(m).padStart(2)} min: median ${mid(all)} (mean ${avg(all)}), honest ${mid(h)} (mean ${avg(h)}); honest 0/1/2/3/4+: ${[0,1,2,3].map(n=>h.filter(x=>x===n).length).join("/")}/${h.filter(x=>x>3).length}`);}
const st={};for(const p of people)for(const s of p)(st[s.id]??=[]).push(s.t);
console.log("stars:",Object.entries(st).sort((a,b)=>b[1].length-a[1].length).map(([id,t])=>`${id} ${t.length} (${mid(t).toFixed(1)})`).join(", "));
console.log("glitches:",Object.entries(sum).sort((a,b)=>b[1]-a[1]).map(x=>x.join(" ")).join(", "));
console.log("stuck:",Object.entries(stuck).sort((a,b)=>b[1]-a[1]).slice(0,14).map(([k,n])=>`${k} (${n})`).join("; "));' "$R" "$tag"
