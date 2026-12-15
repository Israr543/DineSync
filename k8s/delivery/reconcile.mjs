import {readFileSync} from 'node:fs'
import {request} from 'node:https'
const account='/var/run/secrets/kubernetes.io/serviceaccount/'
const repo='Israr543/DineSync'
function apply(image){
 return new Promise((resolve,reject)=>{
 const req=request('https://kubernetes.default.svc/apis/apps/v1/namespaces/dinesync/deployments/web',{method:'PATCH',ca:readFileSync(account+'ca.crt'),headers:{Authorization:'Bearer '+readFileSync(account+'token','utf8'),'Content-Type':'application/strategic-merge-patch+json'},timeout:12000},r=>{
 r.resume()
 if(r.statusCode!==200)reject(Error('Kubernetes returned '+r.statusCode))
 else resolve()
 })
 req.on('error',reject)
 req.on('timeout',()=>req.destroy(Error('Kubernetes timed out')))
 req.end(JSON.stringify({spec:{template:{spec:{containers:[{name:'web',image}]}}}}))
 })
}
async function reconcile(){
 const r=await fetch('https://api.github.com/repos/'+repo+'/releases/latest',{headers:{'User-Agent':'DineSync-local-deployment'},signal:AbortSignal.timeout(12000)})
 if(r.status===404){console.log('Waiting for first main release');return}
 if(!r.ok)throw Error('GitHub returned '+r.status)
 const release=await r.json(),image=release.body.trim()
 if(!/^deploy-\d+-\d+$/.test(release.tag_name)||!/^ghcr\.io\/israr543\/dinesync@sha256:[a-f0-9]{64}$/.test(image))throw Error('Unexpected deployment identity')
 await apply(image)
 console.log(JSON.stringify({desired:image,release:release.tag_name}))
}
for(;;){
 try{await reconcile()}catch(e){console.error(e.message)}
 await new Promise(resolve=>setTimeout(resolve,75000))
}
