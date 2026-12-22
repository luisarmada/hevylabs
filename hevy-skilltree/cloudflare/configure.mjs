import {readFile,writeFile} from 'node:fs/promises'
const [database,origin,mode='disabled']=process.argv.slice(2)
if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(database)||!/^https:\/\/[a-z0-9.-]+$/.test(origin)
  ||new URL(origin).origin!==origin||!['enabled','disabled'].includes(mode)){
  throw Error('Usage: npm run configure -- DATABASE_UUID https://skilltree.YOUR-SUBDOMAIN.workers.dev [enabled|disabled]')
}
const config=JSON.parse(await readFile('wrangler.json','utf8'))
config.d1_databases[0].database_id=database
config.vars={HEVY_ORIGIN:origin,HEVY_ENABLED:String(mode==='enabled')}
await writeFile('wrangler.live.json',JSON.stringify(config,null,2)+'\n')
console.log('Deployment target',origin,'Hevy linking',mode)
