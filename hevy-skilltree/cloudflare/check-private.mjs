import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const {vars:{HEVY_ORIGIN}}=JSON.parse(await readFile('wrangler.test.json'))
for(const path of ['/','/auth.js','/api/session','/auth/login','/oauth/callback']){
  const res=await fetch(HEVY_ORIGIN+path,{redirect:'manual',cache:'no-store'})
  assert.equal(res.status,401,path+' must require a password')
  assert.match(res.headers.get('WWW-Authenticate')||'',/^Basic /)
  assert.equal(res.headers.get('Cache-Control'),'no-store')
  console.log(path,'requires a password')
}
