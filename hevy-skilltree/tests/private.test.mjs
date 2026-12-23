import gate from '../cloudflare/private.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const origin='https://skilltree-test.example'
const env={HEVY_ORIGIN:origin,TEST_PASSWORD:'fake-test-password-for-fixtures',HEVY_ENABLED:'false',
  ASSETS:{fetch(r){assert.equal(r.headers.get('authorization'),null);assert.equal(r.headers.get('cookie'),null);return new Response('asset')}}}
const auth='Basic '+Buffer.from('tester:'+env.TEST_PASSWORD).toString('base64')
const call=(path,authorization='',settings=env)=>gate.fetch(new Request(new URL(path,origin),{headers:{authorization,cookie:'fake=fixture'}}),settings,{})
for(const path of ['/','/index.html','/auth.js','/privacy','/api/session','/auth/login','/oauth/callback']){
  test('Private access required for '+path,async()=>{
    const blocked=await call(path)
    assert.equal(blocked.status,401)
    assert.equal(blocked.headers.get('Cache-Control'),'no-store')
    assert.ok(blocked.headers.get('WWW-Authenticate').startsWith('Basic '))
    assert.equal((await call(path,auth.replace(/.$/,'!'))).status,401)
    assert.equal((await call(path,auth,{...env,TEST_PASSWORD:''})).status,403)
  })
}
test('The private site only accepts its configured HTTPS origin',async()=>{
  assert.equal((await call('https://other.example/',auth)).status,403)
  assert.equal((await call('http://skilltree-test.example/',auth)).status,403)
})
test('Authorized requests reach the app without leaking the password to assets',async()=>{
  assert.equal(await (await call('/',auth)).text(),'asset')
  assert.equal((await (await call('/api/session',auth)).json()).configured,false)
  assert.equal((await call('/oauth/callback',auth)).status,503)
})
