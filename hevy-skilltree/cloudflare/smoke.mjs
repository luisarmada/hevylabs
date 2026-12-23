import {unstable_dev} from 'wrangler'
import assert from 'node:assert/strict'
const worker=await unstable_dev('worker.mjs',{config:'wrangler.json',ip:'127.0.0.1',port:0,local:true,experimental:{disableExperimentalWarning:true}})
try{
  for(const path of ['/','/privacy','/privacy.html','/index.html','/auth.js','/api/session','/.env','/server.cjs']){
    const response=await fetch('http://127.0.0.1:'+worker.port+path)
    const text=await response.text()
    console.log(path,response.status,text.length)
    assert.equal(response.status,['/.env','/server.cjs'].includes(path)?404:200)
    if(path==='/'){
      assert.match(text,/name="consent"/)
      assert.ok(response.headers.get('content-security-policy'))
    }
    if(path.startsWith('/privacy')) assert.match(text,/Cloudflare/)
    if(path==='/api/session'){
      const session=JSON.parse(text)
      assert.equal(session.configured,false)
      assert.equal(session.connected,false)
    }
  }
}finally{await worker.stop()}
