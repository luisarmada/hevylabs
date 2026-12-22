import {mkdir,readdir,readFile,writeFile,copyFile} from 'node:fs/promises'

await mkdir('dist',{recursive:true})
// Explicit allowlist keeps local credentials, marketing and tests out of the asset upload.
const assets=['account.css','app.js','auth.js','demos.js','history.js','motion.js','routine-save.css',
  'routine-save.js','routine.css','routine.js','skills.js','skilltree.svg','style.css','theme.js']
for(const name of await readdir('dist')){
  if(![...assets,'index.html','privacy.html','_headers'].includes(name)) throw Error('Unexpected upload file: '+name)
}
for(const file of assets){
  await copyFile('../public/'+file,'dist/'+file)
}
async function render(file,edits){
  let html=await readFile('../public/'+file,'utf8')
  for(const [from,to] of edits){
    const changed=html.replace(from,to)
    if(changed===html) throw Error('Review hosted privacy wording for '+file+' before deployment: '+from)
    html=changed
  }
  await writeFile('dist/'+file,html)
}
await render('index.html',[
  ['Hevy sends account and training data to this device.',
   'Luis Armada operates Skilltree. Your browser and Cloudflare process your account and training data to provide these features.'],
  ['Continue if you agree to these uses. Decline in Hevy if you see extra permissions.',
   'Disconnect in Manage data to withdraw consent. Decline extra permissions in Hevy.</p><p><label><input type="checkbox" required name="consent" value="yes" form="authorize"> I’m 16 or older and explicitly consent to the uses above, including processing any health information in my training data.</label>']
])
await render('privacy.html',[
  ['local development version','Cloudflare-hosted version'],
  ['offline','without linking Hevy'],
  ['the local server','Skilltree'],
  ['without storing personal notes locally','without keeping a permanent copy of your notes'],
  [/Your browser and the Skilltree server.*?workout history\./,
   'Luis Armada is the operator. Your browser and Cloudflare Workers process requests. Cloudflare hosts this site and stores encrypted records in an EU-jurisdiction D1 database. Requests, including IP addresses and training data, can be processed outside Europe. Cloudflare’s <a href="https://www.cloudflare.com/cloudflare-customer-dpa/">data processing agreement</a> describes transfer safeguards, including standard contractual clauses where applicable. Hevy handles sign-in and API requests. Hevy image hosts receive your IP address and browser request information. Skilltree uses no advertising or analytics services.'],
  ['your consent.','your explicit consent, including for any health data in workout records.'],
  ['What stays on your device','Device and server storage'],
  [/The local server encrypts.*?ten minutes\./,
   'Skilltree encrypts account details, consent time and version, and OAuth tokens in D1 for up to 30 days per login. Signing out deletes that session and its previews. Exercise links, routine references, selections and substitutions last up to 30 days from sign-in. History is processed in memory. Encrypted image URLs expire after 30 minutes. Encrypted routine previews, which may include existing notes, expire after ten minutes. Keyed identifiers, counters and expiration times support account separation and rate limits. Login and rate-limit records expire within ten minutes.'],
  ['The server clears expired records on startup and during hourly cleanup.',
   'Scheduled cleanup runs every ten minutes. Isolated D1 recovery copies may persist for seven days. Erasures must be reapplied before restored data is used.'],
  [/local cleanup runs.*?immediately\./,
   'Skilltree deletes the account records when it detects revoked access. Checks run while connected pages are visible and in background batches for stored sessions. Detection can be delayed, especially if you signed out everywhere.'],
  ['For local server copies without an active connection, contact the operator for deletion instructions.',
   'If you cannot sign in, contact the operator to request deletion.']
])
await copyFile('_headers','dist/_headers')
