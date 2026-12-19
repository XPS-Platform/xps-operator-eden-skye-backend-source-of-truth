import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { approvedProfile, APPROVED_PROFILE_ID, APPROVED_PROFILE_OWNER } from "../src/lib/approved-profile.js";

async function handlers(file, overrides = {}) {
  const source=readFileSync(new URL(file,import.meta.url),"utf8");
  const context=vm.createContext({console});
  let schema; schema=new Proxy(()=>schema,{get:()=>schema,apply:()=>schema});
  const createServerFn=()=>{const chain={middleware:()=>chain,validator:()=>chain,handler:fn=>fn};return chain;};
  const bindings={createServerFn,z:schema,requireUser:{},...overrides};
  const names=new Map();
  for(const match of source.matchAll(/import\s*\{([^}]+)\}\s*from\s*["']([^"']+)["'];/g)){
    names.set(match[2],match[1].split(",").map(x=>x.trim()));
  }
  const module=new vm.SourceTextModule(source,{context});
  await module.link(name=>new vm.SyntheticModule(names.get(name),function(){
    for(const key of names.get(name))this.setExport(key,bindings[key]??(()=>{throw new Error("Unexpected downstream operation");}));
  },{context}));
  await module.evaluate();return module.namespace;
}
test("ordinary members cannot reach global briefing, Tavus creation, or native voice start/end",async()=>{
  let calls=0;const forbidden=()=>{calls++;throw new Error("Provider reached");};
  const context={user:{id:"ordinary-member",role:"user"},getBase44:forbidden};
  const server=await handlers("../src/lib/server-fns.js",{buildBriefing:forbidden,createTavusConversation:forbidden});
  const voice=await handlers("../src/lib/voice-fns.js",{createVoiceSession:forbidden,endVoiceSession:forbidden});
  for(const [fn,data]of[[server.getBriefing,{}],[server.startTavusSession,{}],[voice.startVoiceCall,{sdp:"synthetic"}],[voice.endVoiceCall,{sessionId:"someone-else"}]]){
    await assert.rejects(fn({context,data}),/admin/);
  }
  assert.equal(calls,0);
});
test("admin can reach intended briefing and native voice operations",async()=>{
  const context={user:{id:"admin",role:"admin"},getBase44:()=>({asServiceRole:{}})};
  const server=await handlers("../src/lib/server-fns.js",{buildBriefing:async()=>({ok:true})});
  assert.equal((await server.getBriefing({context})).ok,true);
  const voice=await handlers("../src/lib/voice-fns.js",{createVoiceSession:async()=>({sessionId:"mock"}),endVoiceSession:async()=>({ok:true})});
  assert.equal((await voice.startVoiceCall({context,data:{sdp:"synthetic"}})).sessionId,"mock");
  assert.equal((await voice.endVoiceCall({context,data:{sessionId:"mock"}})).ok,true);
});
test("profile selection uses one approved identity and creator, never a newer record",async()=>{
  const seen=[];const service={entities:{AgentProfile:{get:async(id)=>{seen.push(id);return {id,created_by_id:APPROVED_PROFILE_OWNER,name:"Eden"};},filter:()=>{throw new Error("Newest profile must not be selected");}}}};
  assert.equal((await approvedProfile(service)).name,"Eden");assert.deepEqual(seen,[APPROVED_PROFILE_ID]);
  service.entities.AgentProfile.get=async()=>({id:APPROVED_PROFILE_ID,created_by_id:"unapproved-creator"});
  await assert.rejects(approvedProfile(service),/unavailable/);
});
