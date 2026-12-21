const {test}=require('node:test')
const assert=require('node:assert/strict')
const {loadImages,verified}=require('../exercise-images.cjs')
const {routes,simplifiedIndices}=require('../public/skills.js')

test('image allowlist matches the audit and only those skills',()=>{
  const audit=require('node:fs').readFileSync(require('node:path').join(__dirname,'../docs/exercise-images.md'),'utf8')
  const matches=[...audit.matchAll(/^\| (.*?) \| Match \| .*? \| `([A-F0-9]+)`/gm)]
  assert.deepEqual(verified,new Map(matches.map(m=>[m[2],m[1]])))
  assert.equal(verified.size,35)
  const names=new Set(verified.values())
  assert.equal(Object.values(routes).flat().filter(([n])=>names.has(n)).length,35)
  const visible=Object.keys(routes).flatMap(b=>[...simplifiedIndices(b)].map(i=>routes[b][i][0]))
  assert.equal(visible.filter(n=>names.has(n)).length,26)
})

test('only valid thumbnails for matching standard ids survive pagination and detail fallback',async()=>{
  const url='https://example.org/pull.jpg'
  const seen=[]
  const result=await loadImages(async suffix=>{
    seen.push(suffix)
    if(suffix==='/9F9C164B')return Response.json({id:'9F9C164B',thumbnail_url:url})
    const exercise_templates=seen.length===1?[
      {id:'other',title:'Pull Up',thumbnail_url:url},
      {id:'B9380898',is_custom:true,thumbnail_url:url},
      {id:'29083183',thumbnail_url:'http://example.org/test'},
      {id:'0E608350',thumbnail_url:null}
    ]:[{id:'1B2B1E7C',thumbnail_url:url},{id:'9F9C164B'}]
    return Response.json({page_count:2,exercise_templates})
  })
  assert.deepEqual(seen,['?page=1&pageSize=100','?page=2&pageSize=100','/9F9C164B'])
  assert.deepEqual(result.images,{'Pull-up':url,'Muscle-up':url})
  assert.equal((await loadImages(async()=>new Response(null,{status:429}))).status,429)
})
