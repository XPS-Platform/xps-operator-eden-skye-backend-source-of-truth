import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createPrivateKey, generateKeyPairSync, randomUUID, sign, webcrypto } from "node:crypto";

const source = readFileSync(new URL("../src/lib/eden-host.server.js", import.meta.url), "utf8");
const NOW = 2_000_000_000;
const grant = (patch = {}) => ({ id: "database-1", jti: "ticket-1", subject: "test-admin",
  room: "no-real-room", identity: "test-caller", expires_at: NOW + 600,
  access_token: "x".repeat(64), tools: ["agent_brief"], revoked: false, claimed_by: "unclaimed", ...patch });
const matches = (row, query) => Object.entries(query).every(([k,v]) =>
  v && typeof v === "object" ? Object.hasOwn(v,"$gt") && row[k] > v.$gt : row[k] === v);

async function harness(options = {}) {
  const rows = structuredClone(options.rows ?? [grant()]);
  const calls = [], revokes = [], requests = [], requestDetails = [];
  const entity = {
    async filter(q, {limit = 100} = {}) {
      const found = rows.filter(r=>matches(r,q));
      return {items:structuredClone(found.slice(0,limit)),has_more:found.length>limit};
    },
    async create(data) { const row={...structuredClone(data),id:"created-"+rows.length}; rows.push(row); return structuredClone(row); },
    update(id,data) {
      revokes.push(id);
      if(options.revokeError==="sync") throw new Error("synthetic revoke failure");
      if(options.revokeError==="async") return Promise.reject(new Error("synthetic revoke failure"));
      const row=rows.find(r=>r.id===id);
      if(!row) return Promise.reject(new Error("wrong entity ID"));
      Object.assign(row,structuredClone(data)); return Promise.resolve(structuredClone(row));
    },
    async updateMany(q,data) {
      calls.push(structuredClone({q,data}));
      assert.equal(typeof q.id,"string"); assert.ok(data.$set);
      const found=rows.filter(r=>matches(r,q));
      found.forEach(r=>Object.assign(r,structuredClone(data.$set)));
      options.afterCas?.(rows);
      return options.receipt ?? {success:true,updated:found.length,has_more:false};
    },
  };
  const base44={asServiceRole:{entities:{EdenGrant:entity,User:{get:async id=>{if(options.userError)throw new Error("synthetic user unavailable");return {id,role:options.role??"admin"};}}}}};
  const keys=generateKeyPairSync("ed25519");
  const values={LIVEKIT_URL:"wss://unit-test.invalid",LIVEKIT_API_KEY:"fake-key",LIVEKIT_API_SECRET:"fake-secret",
    EDEN_ADMISSION_PRIVATE_KEY:keys.privateKey.export({type:"pkcs8",format:"pem"}),EDEN_HOST_TOKEN:"fake-host-token"};
  let signatures=0;
  const context=vm.createContext({
    Buffer, TextEncoder, URL, AbortSignal,
    Date:class extends Date { static now(){return NOW*1000;} },
    crypto:{subtle:{importKey:(...a)=>webcrypto.subtle.importKey(...a),sign:async(...a)=>{
      signatures+=1; if(options.failJoinSigning&&signatures===3)throw new Error("synthetic join failure");
      return webcrypto.subtle.sign(...a);
    }}},
    fetch:async(url,init)=>{
      const method=new URL(url).pathname.split("livekit.")[1]; requests.push(method);
      requestDetails.push({method,body:JSON.parse(init.body)});
      assert.equal(init.redirect,"manual"); assert.ok(init.signal);
      return method===options.failMethod ? options.structuredNotFound ? Response.json({code:'not_found',msg:'synthetic room missing'},{status:404}) : new Response("BODY_MUST_NOT_ESCAPE",{status:options.failStatus || 500}):Response.json({});
    },
  });
  const runtime=new vm.SyntheticModule(["secrets"],function(){this.setExport("secrets",{get:n=>values[n]});},{context});
  const cryptoModule=new vm.SyntheticModule(["createPrivateKey","randomUUID","sign"],function(){
    this.setExport("createPrivateKey",createPrivateKey);this.setExport("randomUUID",randomUUID);this.setExport("sign",sign);
  },{context});
  const module=new vm.SourceTextModule(source,{context});
  await module.link(name=>{if(name==="base44:runtime")return runtime;if(name==="node:crypto")return cryptoModule;throw new Error(name);});
  await module.evaluate();
  return {host:module.namespace,base44,rows,calls,revokes,requests,requestDetails};
}
const admit=h=>h.host.admitEden({base44:h.base44,subject:"test-admin",displayName:"Test",tools:["agent_brief"]});

test("only one different job wins, and winning-job retries resolve by real entity ID",async()=>{
  const h=await harness(); const jobs=["job-A","job-B"];
  const results=await Promise.all(jobs.map(jobId=>h.host.claimGrantRecord(h.base44,{jti:"ticket-1",jobId})));
  assert.equal(results.filter(Boolean).length,1);
  const winner=jobs[results.indexOf(true)],loser=jobs.find(x=>x!==winner);
  assert.equal(h.rows[0].claimed_by,winner);
  for(const {q,data}of h.calls){assert.equal(q.id,"database-1");assert.equal(q.jti,"ticket-1");assert.equal(q.claimed_by,"unclaimed");assert.equal(q.revoked,false);assert.equal(q.expires_at.$gt,NOW);assert.ok(data.$set.claimed_by);}
  assert.equal(await h.host.claimGrantRecord(h.base44,{jti:"ticket-1",jobId:winner}),true);
  assert.equal(await h.host.claimGrantRecord(h.base44,{jti:"ticket-1",jobId:loser}),false);
  assert.equal((await h.host.resolveGrantRecord(h.base44,{jti:"ticket-1",jobId:winner})).subject,"test-admin");
  assert.equal(await h.host.resolveGrantRecord(h.base44,{jti:"ticket-1",jobId:loser}),null);
});

test("revoked, missing-revocation, expired and malformed-expiry grants fail closed",async()=>{
  for(const patch of[{revoked:true},{revoked:undefined},{revoked:null},{expires_at:NOW},{expires_at:NOW-1},{expires_at:NaN},{expires_at:Infinity}]){
    const h=await harness({rows:[grant({claimed_by:"job-A",...patch})]});
    assert.equal(await h.host.claimGrantRecord(h.base44,{jti:"ticket-1",jobId:"job-A"}),false);
    assert.equal(await h.host.resolveGrantRecord(h.base44,{jti:"ticket-1",jobId:"job-A"}),null);
    assert.equal(await h.host.grantForToken(h.base44,"x".repeat(64),"agent_brief"),null);
  }
});

test("duplicate grants and unclaimed tokens cannot authorize reads",async()=>{
  const h=await harness({rows:[grant({claimed_by:"job-A"}),grant({id:"database-2",claimed_by:"job-A"})]});
  assert.equal(await h.host.claimGrantRecord(h.base44,{jti:"ticket-1",jobId:"job-A"}),false);
  assert.equal(await h.host.grantForToken(h.base44,"x".repeat(64),"agent_brief"),null);
  const empty=await harness();
  assert.equal(await empty.host.grantForToken(empty.base44,"x".repeat(64),"agent_brief"),null);
});

test("malformed CAS receipts and revocation before readback cannot claim",async()=>{
  for(const receipt of[{success:false,updated:1,has_more:false},{success:"yes",updated:1,has_more:false},{success:true,updated:2,has_more:false},{success:true,updated:1,has_more:true},{success:true,updated:1}]){
    const h=await harness({receipt});await assert.rejects(h.host.claimGrantRecord(h.base44,{jti:"ticket-1",jobId:"job-A"}),/claim could not be verified/);
  }
  const h=await harness({afterCas:rows=>{rows[0].revoked=true;}});
  assert.equal(await h.host.claimGrantRecord(h.base44,{jti:"ticket-1",jobId:"job-A"}),false);
});

test("dispatch failure revokes actual ID and deletes room without exposing provider body",async()=>{
  const h=await harness({rows:[],failMethod:"AgentDispatchService/CreateDispatch"});
  await assert.rejects(admit(h),e=>{assert.match(e.message,/CreateDispatch.*500/);assert.equal(e.message.includes("BODY_MUST_NOT_ESCAPE"),false);return true;});
  assert.equal(h.rows[0].revoked,true);assert.notEqual(h.rows[0].id,h.rows[0].jti);
  assert.deepEqual(h.revokes,[h.rows[0].id]);
  assert.deepEqual(h.requests,["RoomService/CreateRoom","AgentDispatchService/CreateDispatch","RoomService/DeleteRoom"]);
});

test("both cleanup attempts run even if revocation throws synchronously",async()=>{
  for(const revokeError of["sync","async"]){
    const h=await harness({rows:[],failMethod:"AgentDispatchService/CreateDispatch",revokeError});
    await assert.rejects(admit(h),/cleanup needs administrator review/);
    assert.equal(h.revokes.length,1);assert.ok(h.requests.includes("RoomService/DeleteRoom"));
  }
});

test("join-token signing failure also revokes grant and removes room",async()=>{
  const h=await harness({rows:[],failJoinSigning:true});
  await assert.rejects(admit(h),/synthetic join failure/);
  assert.equal(h.rows[0].revoked,true);assert.ok(h.requests.includes("RoomService/DeleteRoom"));
});

test("current nonadmin, deleted or unavailable users cannot claim, resolve, read or admit",async()=>{
  for(const options of [{role:"user"},{userError:true}]) {
    const h=await harness({...options,rows:[grant({claimed_by:"job-A"})]});
    assert.equal(await h.host.claimGrantRecord(h.base44,{jti:"ticket-1",jobId:"job-A"}),false);
    assert.equal(await h.host.resolveGrantRecord(h.base44,{jti:"ticket-1",jobId:"job-A"}),null);
    assert.equal(await h.host.grantForToken(h.base44,"x".repeat(64),"agent_brief"),null);
    await assert.rejects(admit(h),/access denied/);
    assert.equal(h.requests.length,0);
  }
});

const releaseRoom = 'xps-eden-00000000-1111-4222-8333-444444444444';
test('only exact claimed job can release; revoked/expired/demoted cleanup remains possible',async()=>{
  for(const patch of [{},{revoked:true},{expires_at:NOW-1}]) {
    const h=await harness({role:'user',rows:[grant({room:releaseRoom,claimed_by:'job-A',...patch})]});
    assert.equal(await h.host.releaseGrantRecord(h.base44,{jti:'ticket-1',jobId:'job-B'}),false);
    assert.equal(h.requests.length,0);
    assert.equal(await h.host.releaseGrantRecord(h.base44,{jti:'ticket-1',jobId:'job-A'}),true);
    assert.equal(h.rows[0].revoked,true);
    assert.equal(await h.host.resolveGrantRecord(h.base44,{jti:'ticket-1',jobId:'job-A'}),null);
    assert.deepEqual(h.requestDetails[0],{method:'RoomService/DeleteRoom',body:{room:releaseRoom}});
    assert.equal(await h.host.releaseGrantRecord(h.base44,{jti:'ticket-1',jobId:'job-A'}),true);
  }
});

test('ambiguous, unclaimed, malformed and changed release targets fail closed',async()=>{
  const row=grant({room:releaseRoom,claimed_by:'job-A'});
  for(const rows of [[row,{...row,id:'other'}],[{...row,claimed_by:'unclaimed'}],[{...row,room:'different-room'}]]) {
    const h=await harness({rows});
    assert.equal(await h.host.releaseGrantRecord(h.base44,{jti:'ticket-1',jobId:'job-A'}),false);
    assert.equal(h.requests.length,0);
  }
  const h=await harness({rows:[row],afterCas:rs=>{rs[0].room='xps-eden-aaaaaaaa-1111-4222-8333-444444444444';}});
  assert.equal(await h.host.releaseGrantRecord(h.base44,{jti:'ticket-1',jobId:'job-A'}),false);
  assert.equal(h.requests.length,0);
});

test('recognized room not_found is idempotent but generic404 and failures remain visible',async()=>{
  for(const options of[{failStatus:404,structuredNotFound:true},{failStatus:404},{failStatus:500}]) {
    const h=await harness({rows:[grant({room:releaseRoom,claimed_by:'job-A'})],failMethod:'RoomService/DeleteRoom',...options});
    const release=h.host.releaseGrantRecord(h.base44,{jti:'ticket-1',jobId:'job-A'});
    if(options.structuredNotFound) assert.equal(await release,true); else await assert.rejects(release,/DeleteRoom.*(?:404|500)/);
    assert.equal(h.rows[0].revoked,true);
  }
});

test('acceptance admission is signed, brief and cannot publish microphone or data',async()=>{
  const h=await harness({rows:[]});
  const result=await h.host.admitEden({base44:h.base44,subject:'test-admin',displayName:'Test',tools:['agent_brief','search_knowledge'],acceptanceTest:'knowledge-v1'});
  assert.equal(result.acceptanceTest,'knowledge-v1');
  assert.equal(result.expiresAt,NOW+120);
  const dispatch=h.requestDetails.find(x=>x.method==='AgentDispatchService/CreateDispatch');
  const ticket=JSON.parse(dispatch.body.metadata).admissionTicket;
  const claims=JSON.parse(Buffer.from(ticket.split('.')[1],'base64url'));
  assert.equal(claims.acceptanceTest,'knowledge-v1');
  const caller=JSON.parse(Buffer.from(result.participantToken.split('.')[1],'base64url'));
  assert.equal(caller.video.canPublish,false);assert.equal(caller.video.canPublishData,false);
  const bad=await harness({rows:[]});
  await assert.rejects(bad.host.admitEden({base44:bad.base44,subject:'test-admin',displayName:'Test',tools:['agent_brief'],acceptanceTest:'knowledge-v1'}),/Invalid acceptance mode/);
  assert.equal(bad.rows.length,0);
});
