// Visual matches only. See docs/exercise-images.md. Never use these as history evidence.
const verified=new Map(Object.entries({
  "29083183": "Chin-up",
  "B9380898": "Dead hang",
  "C7AE420A": "Scapular pull-up",
  "1B2B1E7C": "Pull-up",
  "9F9C164B": "Muscle-up",
  "425805F4": "Inverted row",
  "0E608350": "Front lever",
  "08590920": "Knee raise",
  "F8356514": "Leg raise",
  "B94E35E1": "Toes to bar",
  "6D54A050": "L-sit",
  "E3EDA509": "Side plank",
  "218DA87C": "Arch body hold",
  "4F5866F8": "Hyperextension",
  "AFC29472": "Dragon flag",
  "CC55119B": "Pallof press",
  "99D5F10E": "Kneeling ab wheel",
  "0EFE8162": "Pike push-up",
  "28BB4A95": "Parallel bar dip",
  "BE3615CF": "Handstand",
  "51A0EDAA": "Ring dip",
  "90B04F96": "Handstand push-up",
  "39C99849": "Incline push-up",
  "392887AA": "Push-up",
  "6575F52D": "Diamond push-up",
  "B140095E": "One-arm push-up",
  "AEA56BDC": "Ring push-up",
  "9694DA61": "Bodyweight squat",
  "CDA23948": "Glute bridge",
  "CBC0D834": "Single-leg bridge",
  "5BFF35BA": "Assisted pistol squat",
  "3FF6A22E": "Pistol squat",
  "108D7A14": "Nordic curl",
  "128A2381": "Step-up",
  "99B49684": "Reverse plank"
}))

async function loadImages(read,custom=null){
  const images={}
  const missingField=new Set()
  function add(item){
    const name=verified.get(item.id)
    if(!name || item.is_custom) return
    if(!Object.hasOwn(item,'thumbnail_url')) missingField.add(item.id)
    if(typeof item.thumbnail_url!=='string') return
    try{
      const url=new URL(item.thumbnail_url)
      if(url.protocol==='https:' && !url.username && !url.password) images[name]=url.href
    }catch{} // Leave the image slot blank for malformed URLs.
  }
  let pages=1
  for(let page=1;page<=pages;page++){
    const response=await read('?page='+page+'&pageSize=100')
    if(!response.ok) return {status:response.status}
    const data=await response.json()
    if(!Array.isArray(data.exercise_templates)) return {status:502}
    if(page===1) pages=Math.min(Number(data.page_count)||1,25)
    for(const item of data.exercise_templates){
      if(custom && item.is_custom) custom.push({id:item.id,type:item.type,is_custom:true})
      add(item)
    }
    if(!custom && Object.keys(images).length===verified.size) break
  }
  // The detail endpoint may include thumbnails omitted by a list response.
  for(const id of missingField){
    const response=await read('/'+id)
    if(response.status===404) continue
    if(!response.ok) return {status:response.status}
    const data=await response.json()
    const item=data.exercise_template ?? data
    if(item.id===id) add(item)
  }
  return {status:200,images}
}
module.exports={loadImages,verified}
