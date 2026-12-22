const {templates,matchesType}=require('./custom-exercise.cjs')
function restoreLinks(session,items){
  const byId=new Map(items.map(item=>[String(item.id),item]))
  for(const [name,id] of session.savedLinks){
    const item=byId.get(String(id))
    if(!item?.is_custom || !matchesType(templates.get(name),item.type)) continue
    if(!session.custom.has(name)) session.custom.set(name,{id,unit:item.type==='duration'?'s':'reps'})
  }
  delete session.savedLinks
}
module.exports={restoreLinks}
