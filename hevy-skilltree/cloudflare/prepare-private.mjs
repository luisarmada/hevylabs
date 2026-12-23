// Resolve the existing test Worker. Never provision a new Worker or database here.
import {readFile,writeFile} from 'node:fs/promises'

const name='skilltree-test'
const token=process.env.CLOUDFLARE_API_TOKEN
if(!token) throw Error('Set the SKILLTREE_CLOUDFLARE_API_TOKEN Actions secret')
async function get(path){
  const response=await fetch('https://api.cloudflare.com/client/v4'+path,{
    headers:{Authorization:'Bearer '+token},redirect:'error'
  })
  const data=await response.json()
  if(!response.ok || !data.success) throw Error('Cloudflare lookup failed (HTTP '+response.status+', code '+data.errors?.[0]?.code+')')
  return data.result
}

const accounts=await get('/accounts')
if(accounts.length!==1) throw Error('Scope the deployment token to one Cloudflare account')
const account=accounts[0].id
const base='/accounts/'+account
const {bindings}=await get(base+'/workers/scripts/'+name+'/settings')
const binding=(name,type)=>bindings.find(b=>b.name===name && b.type===type)
for(const key of ['TEST_PASSWORD','HEVY_CLIENT_ID','HEVY_CLIENT_SECRET','HEVY_STORAGE_KEY']){
  if(!binding(key,'secret_text')) throw Error('Missing Worker secret '+key)
}
const origin=binding('HEVY_ORIGIN','plain_text')?.text
if(!/^https:\/\/skilltree-test\.[a-z0-9-]+\.workers\.dev$/.test(origin) ||
   binding('HEVY_ENABLED','plain_text')?.text!=='true') throw Error('Unexpected test site settings')
const id=binding('DB','d1')?.id
if(!id) throw Error('Missing test database binding')
const db=await get(base+'/d1/database/'+encodeURIComponent(id))
if(db.uuid!==id || db.name!==name || db.jurisdiction!=='eu') throw Error('Expected the EU test database')
if(process.env.GITHUB_ACTIONS){
  for(const value of [account,id,origin]) console.log('::add-mask::'+value)
}

// The verification step already built the allowlisted dist directory.
const {compatibility_date,compatibility_flags,triggers}=JSON.parse(await readFile('wrangler.json'))
await writeFile('wrangler.test.json',JSON.stringify({
  name,account_id:account,main:'private.mjs',compatibility_date,compatibility_flags,triggers,
  workers_dev:true,preview_urls:false,observability:{enabled:false},
  assets:{binding:'ASSETS',directory:'./dist',html_handling:'auto-trailing-slash',run_worker_first:true},
  d1_databases:[{binding:'DB',database_name:name,database_id:id}],
  vars:{HEVY_ENABLED:'true',HEVY_ORIGIN:origin}
},null,2))
console.log('Verified private Worker bindings and EU test database')
