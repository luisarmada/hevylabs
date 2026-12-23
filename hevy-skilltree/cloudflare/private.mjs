import skilltree from './worker.mjs'
import {timingSafeEqual} from 'node:crypto'
import {Buffer} from 'node:buffer'

const deny=(code,challenge=false)=>new Response('Private Skilltree test', {
  status:code, headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
    'X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",
    ...(challenge?{'WWW-Authenticate':'Basic realm="Skilltree private test", charset="UTF-8"'}:{})}
})

export default {
  scheduled:skilltree.scheduled,
  async fetch(req,env,ctx) {
    const url=new URL(req.url)
    if(url.protocol!=='https:' || url.origin!==env.HEVY_ORIGIN || !env.TEST_PASSWORD || env.TEST_PASSWORD.length<20) return deny(403)
    const given=Buffer.from(req.headers.get('Authorization')||'')
    const expected=Buffer.from('Basic '+Buffer.from('tester:'+env.TEST_PASSWORD).toString('base64'))
    if(given.length!==expected.length || !timingSafeEqual(given,expected)) return deny(401,true)
    const clean=new Request(req)
    clean.headers.delete('Authorization')
    if(/^\/(api|oauth|auth)\//.test(url.pathname)) return skilltree.fetch(clean,env,ctx)
    clean.headers.delete('Cookie')
    const res=await env.ASSETS.fetch(clean)
    const out=new Response(res.body,res)
    out.headers.set('Cache-Control','private, no-store')
    out.headers.set('X-Robots-Tag','noindex, nofollow')
    return out
  }
}
