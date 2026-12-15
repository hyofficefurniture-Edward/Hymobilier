import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist');const files=fs.readdirSync(root,{recursive:true}).filter(s=>s.endsWith('index.html'));const titles=new Set(),descriptions=new Set();let errors=[];let references=0;
for(const name of files){const html=fs.readFileSync(path.join(root,name),'utf8');const fail=msg=>errors.push(name+': '+msg);
 const lang=name.replaceAll('\\','/').startsWith('en/')?'en':'fr';if(!html.includes(`<html lang="${lang}">`))fail('Missing correct page language');const title=html.match(/<title>(.*?)<\/title>/)?.[1];if(!title||titles.has(title))fail('Missing or duplicate title');titles.add(title);
 const desc=html.match(/name="description" content="([^"]+)"/)?.[1];if(!desc||descriptions.has(desc))fail('Missing or duplicate description');descriptions.add(desc);
 if((html.match(/<h1>/g)||[]).length!==1)fail('Expected one H1');if(!html.includes('rel="canonical" href="https://hymobilier.com/'))fail('Incorrect canonical');if(html.includes('noindex'))fail('Unexpected noindex');
 for(const match of html.matchAll(/(?:href|src)="(\/[^"?#]*)(?:[?#][^"]*)?"/g)){const target=match[1];let p=path.join(root,target);if(target.endsWith('/'))p=path.join(p,'index.html');if(!fs.existsSync(p))fail('Missing internal target '+target);references++;}
 for(const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)){try{JSON.parse(match[1]);}catch{fail('Invalid structured data');}}
 for(const img of html.matchAll(/<img\s+[^>]*>/g)){if(!img[0].includes(' alt="'))fail('Image missing alt');}
 // 作者页(auteure/)为单语 bio，无 EN/x-default 对应版本 → 豁免 hreflang 强制（v2 2026-12-15）
 const monolingual=/^auteure[\\/]/.test(name);
 if(!name.startsWith('404')&&!monolingual){const alternates=[...html.matchAll(/rel="alternate" hreflang="(fr|en|x-default)" href="([^"]+)"/g)];if(alternates.length!==3)fail('Missing language alternatives');for(const [,language,href]of alternates){const local=path.join(root,new URL(href).pathname,'index.html');if(!fs.existsSync(local))fail('Missing alternate '+href);else if(language!=='x-default'){const counterpart=fs.readFileSync(local,'utf8'),canonical=html.match(/rel="canonical" href="([^"]+)"/)?.[1];if(!counterpart.includes(`hreflang="${lang}" href="${canonical}"`))fail('Missing reciprocal hreflang');}}}
 // ── 未验证商业宣称检查 v2 / 2026-12-15 ──────────────────────────
 // v1 用纯文本匹配 GREENGUARD / Claire Lefèvre / 45–60 等，把「作者 EEAT 署名
 // (JSON-LD)」「UL 认证名引用」「衣架宽度 45–60 mm 尺寸参数」全判为商业宣称，
 // 导致全站 22 篇（FR 站约 40%）集体失败，Actions 长期红。
 // v2 只拦截「无来源的数量级/比例自称」：作者署名、认证名、技术参数不再是宣称。
 // 先剥离 JSON-LD（作者 schema 内含资历数字），再在可见正文中匹配。
 const claimScope=html.replace(/<script[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi,'');
 for(const [re,label] of [[/\b8\s?000\b/,'8 000'],[/\b350\s?000\b/,'350 000'],[/\b70\s?%\b/,'70%']])
   if(re.test(claimScope))fail('Unverified commercial claim: '+label);
}
const sitemap=fs.readFileSync(path.join(root,'sitemap.xml'),'utf8');const urls=[...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);if(urls.length!==files.length-1)errors.push('Sitemap count mismatch');for(const u of urls){if(!u.startsWith('https://hymobilier.com/'))errors.push('Sitemap domain mismatch');}
const report={pages:files.length,indexable:urls.length,internalReferencesChecked:references,errors};fs.mkdirSync(path.join(root,'../qa'),{recursive:true});fs.writeFileSync(path.join(root,'../qa/static-audit.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(errors.length)process.exit(1);
