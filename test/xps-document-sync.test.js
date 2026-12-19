import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { runDocumentRefresh, acquireLease, excludedName, containsCredential, readBounded, SOURCE_FOLDERS, CANONICAL_FOLDER, SYNC_SCOPE } from "../src/lib/xps-document-sync.server.js";

const clone=v=>structuredClone(v);
function matches(row,q){
  return Object.entries(q).every(([k,v])=>{
    if(v&&typeof v==="object"){
      if("$in"in v)return v.$in.includes(row[k]);
      if("$lte"in v)return row[k]<=v.$lte;
      if("$gt"in v)return row[k]>v.$gt;
    }
    return row[k]===v;
  });
}
function entity(initial=[]){
  const rows=clone(initial);
  return {rows,
    async filter(q,{limit=100}={}){const all=rows.filter(r=>matches(r,q));return{items:clone(all.slice(0,limit)),has_more:all.length>limit,next_cursor:null};},
    async get(id){const r=rows.find(x=>x.id===id);if(!r)throw new Error("not found");return clone(r);},
    async create(data){const r={...clone(data),id:"row-"+rows.length};rows.push(r);return clone(r);},
    async update(id,data){const r=rows.find(x=>x.id===id);if(!r)throw new Error("not found");Object.assign(r,clone(data));return clone(r);},
    async updateMany(q,data){assert.equal(typeof q.id,"string");const found=rows.filter(r=>matches(r,q));found.forEach(r=>Object.assign(r,clone(data.$set)));return{success:true,updated:found.length,has_more:false};}
  };
}
function fixture(options={}){
  const entities={XpsDocument:entity(),XpsDocumentVersion:entity(),XpsDocumentSyncRun:entity(),XpsKnowledgeIndex:entity(),
    XpsDocumentSyncControl:entity([{id:"control",scope:SYNC_SCOPE,enabled:true,lease_owner:"",lease_expires_at:0,last_full_at:0,last_integrity_at:0}])};
  let sourceExists=true,uploads=0,metadataReads=0;
  const bytes=new TextEncoder().encode(options.content??"Approved document\n");
  const meta={id:"source-1",name:"guide.md",mimeType:"text/markdown",parents:[SOURCE_FOLDERS[0].id],
    version:"1",modifiedTime:"2026-12-18T12:00:00Z",size:String(bytes.length),capabilities:{canDownload:true}};
  const blobs=new Map();
  const base44={asServiceRole:{entities,connectors:{getConnection:async()=>({accessToken:"fake-test-oauth"})},
    integrations:{Core:{
      UploadPrivateFile:async({file})=>{uploads+=1;const id="private/"+uploads;blobs.set(id,new Uint8Array(await file.arrayBuffer()));return{file_uri:id};},
      CreateFileSignedUrl:async({file_uri})=>({signed_url:"https://snapshot.invalid/"+file_uri}),
    }}}};
  const fetch=async(input,init={})=>{
    const url=new URL(input);
    if(url.hostname==="snapshot.invalid"){
      assert.equal(init.headers?.Authorization,undefined);
      const saved=blobs.get(url.pathname.slice(1));
      return new Response(options.corruptSnapshot?"wrong":saved);
    }
    assert.equal(url.hostname,"www.googleapis.com");
    assert.equal(init.headers.Authorization,"Bearer fake-test-oauth");assert.equal(init.redirect,"manual");
    const id=url.pathname.split("/").at(-1);
    if(SOURCE_FOLDERS.some(f=>f.id===id))return Response.json({id,mimeType:"application/vnd.google-apps.folder",parents:[options.badRoot?"other-parent":CANONICAL_FOLDER],trashed:false});
    if(id==="files"){
      if(options.emptyPages) return Response.json({files:[],nextPageToken:"repeat"});
      if(options.listFailure) return new Response("",{status:403});
      const first=url.searchParams.get("q").includes(SOURCE_FOLDERS[0].id);
      return Response.json({files:sourceExists&&first?Array.from({length:options.fileCount||1},(_,i)=>({...meta,id:"source-"+(i+1)})):[]});
    }
    assert.match(id,/^source-[0-9]+$/);
    if(url.searchParams.get("alt")==="media")return new Response(bytes);
    metadataReads+=1;
    return Response.json({...meta,version:options.sourceRace?"2":"1",parents:options.sourceMove?["other-folder"]:meta.parents});
  };
  if(options.seedOldVersions){
    for(let i=1;i<=(options.fileCount||1);i+=1){
      const uri="private/seed-"+i;blobs.set(uri,bytes);
      entities.XpsDocumentVersion.rows.push({id:"seed-"+i,file_id:"source-"+i,source_version:"1:"+meta.modifiedTime+":",file_uri:uri,
        sha256:createHash("sha256").update(bytes).digest("hex"),size_bytes:bytes.length,mime_type:"text/markdown",captured_at:"2026-12-18T12:00:00Z",verified_at:"2020-01-01T00:00:00Z"});
    }
  }
  return {base44,entities,fetch,blobs,get uploads(){return uploads;},get metadataReads(){return metadataReads;},removeSource(){sourceExists=false;}};
}
async function withFetch(f,fn){
  const previous=globalThis.fetch;globalThis.fetch=f.fetch;
  try{return await fn();}finally{globalThis.fetch=previous;}
}

test("private snapshot is hash-verified and repeat run creates no duplicate version",async()=>{
  const f=fixture();
  await withFetch(f,async()=>{
    const first=await runDocumentRefresh(f.base44,"auto");
    assert.equal(first.status,"completed");assert.equal(first.snapshots_created,1);assert.equal(first.snapshots_verified,1);
    assert.equal(first.full_reconciled,true);assert.equal(first.integrity_verified,true);
    const second=await runDocumentRefresh(f.base44,"auto");
    assert.equal(second.status,"completed");assert.equal(second.snapshots_created,0);assert.equal(f.uploads,1);
    assert.equal(f.entities.XpsDocumentVersion.rows.length,1);
    const version=f.entities.XpsDocumentVersion.rows[0];
    assert.equal(version.sha256,createHash("sha256").update(f.blobs.get(version.file_uri)).digest("hex"));
    assert.equal(f.entities.XpsDocumentSyncControl.rows[0].lease_expires_at,0);
  });
});

test("source disappearance creates tombstone and retains private version",async()=>{
  const f=fixture();
  await withFetch(f,async()=>{
    await runDocumentRefresh(f.base44);f.removeSource();
    const result=await runDocumentRefresh(f.base44,"reconcile");
    assert.equal(result.status,"completed");assert.equal(f.entities.XpsDocument.rows[0].source_status,"missing");
    assert.equal(f.entities.XpsDocumentVersion.rows.length,1);assert.equal(f.blobs.size,1);
  });
});

test("source version race and move fail before any private upload",async()=>{
  for(const option of[{sourceRace:true},{sourceMove:true},{badRoot:true}]){
    const f=fixture(option);
    await withFetch(f,async()=>{const r=await runDocumentRefresh(f.base44);assert.equal(r.status,"failed");assert.equal(f.uploads,0);assert.equal(f.entities.XpsDocumentSyncControl.rows[0].last_full_at,0);});
  }
});

test("failed scan and failed hash verification cannot report successful reconciliation",async()=>{
  for(const option of[{listFailure:true},{corruptSnapshot:true}]){
    const f=fixture(option);
    await withFetch(f,async()=>{
      const r=await runDocumentRefresh(f.base44);assert.equal(r.status,"failed");assert.equal(r.integrity_verified,false);
      assert.equal(f.entities.XpsDocumentSyncControl.rows[0].last_full_at,0);
      assert.equal(f.entities.XpsDocumentSyncControl.rows[0].lease_expires_at,0);
      assert.equal(f.entities.XpsDocumentSyncRun.rows.at(-1).status,"failed");
    });
  }
});

test("one scalar-ID lease permits only one simultaneous writer",async()=>{
  const c=entity([{id:"fixed",enabled:true,lease_expires_at:0}]),row=c.rows[0];
  const results=await Promise.all([acquireLease(c,row,"a",1),acquireLease(c,row,"b",1)]);
  assert.equal(results.filter(Boolean).length,1);assert.ok(["a","b"].includes(c.rows[0].lease_owner));
});

test("weekly verification advances beyond its first bounded batch",async()=>{
  const f=fixture({fileCount:21,seedOldVersions:true});
  await withFetch(f,async()=>{
    const a=await runDocumentRefresh(f.base44);assert.equal(a.status,"attention");assert.equal(a.snapshots_verified,20);assert.equal(a.pending_count,1);
    assert.equal(f.entities.XpsDocumentSyncControl.rows[0].last_integrity_at,0);
    const b=await runDocumentRefresh(f.base44);assert.equal(b.status,"attention");assert.equal(b.snapshots_verified,1);assert.equal(b.integrity_verified,true);
    assert.equal(b.knowledge_pending,1);
    const c=await runDocumentRefresh(f.base44);assert.equal(c.status,"completed");assert.equal(c.knowledge_ready,21);
  });
});

test("empty pages with continuation tokens hit the inventory page cap",async()=>{
  const f=fixture({emptyPages:true});
  await withFetch(f,async()=>{const r=await runDocumentRefresh(f.base44);assert.equal(r.status,"failed");assert.ok(r.error_codes.includes("INVENTORY_PAGE_LIMIT"));assert.equal(f.uploads,0);});
});

test("sensitive names and content are excluded; response bytes are bounded",async()=>{
  for(const n of[".env","eden-private.pem","ADMIN Notes.md","credentials.json","Secrets.txt"])assert.equal(excludedName(n),true);
  assert.equal(excludedName("Enterprise-Architecture-and-Approval-Package.md"),false);
  assert.equal(containsCredential(new TextEncoder().encode("-----BEGIN PRIVATE KEY-----"),"text/plain"),true);
  assert.equal(containsCredential(new TextEncoder().encode("Ordinary knowledge"),"text/plain"),false);
  await assert.rejects(readBounded(new Response("a".repeat(65)),64),/FILE_TOO_LARGE/);
  const f=fixture({content:"-----BEGIN PRIVATE KEY-----"});
  await withFetch(f,async()=>{const r=await runDocumentRefresh(f.base44);assert.equal(r.status,"attention");assert.equal(f.uploads,0);assert.ok(r.attention_codes.includes("SENSITIVE_CONTENT_EXCLUDED"));});
});


test("index creation budget preserves an already-ready index later in the same inventory",async()=>{
  const f=fixture({fileCount:11,seedOldVersions:true});
  await withFetch(f,async()=>{
    await runDocumentRefresh(f.base44);
    await runDocumentRefresh(f.base44);
    const existing=f.entities.XpsKnowledgeIndex.rows.find(x=>x.file_id==="source-11");
    assert.ok(existing);
    f.entities.XpsKnowledgeIndex.rows.splice(0,f.entities.XpsKnowledgeIndex.rows.length,existing);
    const result=await runDocumentRefresh(f.base44);
    assert.equal(result.knowledge_indexed,10);assert.equal(result.knowledge_ready,11);assert.equal(result.knowledge_pending,0);
    const doc=f.entities.XpsDocument.rows.find(x=>x.file_id==="source-11");
    assert.equal(doc.knowledge_status,"ready");assert.equal(doc.knowledge_index_id,existing.id);
  });
});
