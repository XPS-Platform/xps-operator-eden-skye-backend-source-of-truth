import test from "node:test";
import assert from "node:assert/strict";
import { searchSavedKnowledge } from "../src/lib/xps-knowledge.server.js";
import { buildTextChunks, INDEX_VERSION } from "../src/lib/knowledge-core.js";
import { SOURCE_FOLDERS, CANONICAL_FOLDER, sourceVersion } from "../src/lib/xps-document-sync.server.js";

function fixture(options = {}) {
  const stamp = "2026-12-18T21:00:00.000Z";
  const meta = { id:"source-1", name:"Approved operating guide.md", mimeType:"text/markdown", parents:[SOURCE_FOLDERS[0].id],
    version:"1", modifiedTime:stamp, trashed:false, capabilities:{canDownload:true} };
  const index = { id:"index-1", file_id:meta.id, root_id:SOURCE_FOLDERS[0].id, version_id:"version-1", source_version:sourceVersion(meta),
    title:meta.name,mime_type:meta.mimeType,sha256:"a".repeat(64),source_modified_at:stamp,captured_at:stamp,indexed_at:stamp,index_version:INDEX_VERSION,
    chunks:buildTextChunks(new TextEncoder().encode("# Refresh schedule\nThe approved document refresh runs hourly at minute40.\n"),meta.mimeType),
    file_uri:"private://must-not-leave-server", authority:"administrator" };
  const doc = { id:"doc-1",file_id:meta.id,root_id:SOURCE_FOLDERS[0].id,source_status:"active",snapshot_status:"ready",knowledge_status:"ready",
    knowledge_index_id:index.id,latest_version_id:index.version_id,source_version:index.source_version, ...options.doc };
  const version = {id:index.version_id,file_id:meta.id,source_version:index.source_version,sha256:index.sha256,mime_type:index.mime_type,
    verified_at:stamp,file_uri:"private://snapshot"};
  const calls = [];
  const service = { entities:{
    XpsDocument:{filter:async(q,{limit})=>{assert.equal(limit,33);assert.deepEqual(q.root_id.$in,SOURCE_FOLDERS.map(x=>x.id));return {items:[doc],has_more:!!options.more};}},
    XpsKnowledgeIndex:{get:async()=>({...index,...options.index})},
    XpsDocumentVersion:{get:async()=>({...version,...options.version})},
  }, connectors:{getConnection:async()=>({accessToken:options.noToken?null:"server-only-fake-oauth"})} };
  const fetchImpl=async(url,init)=>{
    calls.push(String(url));assert.equal(new URL(url).hostname,"www.googleapis.com");assert.equal(init.redirect,"manual");
    assert.equal(init.headers.Authorization,"Bearer server-only-fake-oauth");assert.ok(init.signal);
    const id=new URL(url).pathname.split("/").at(-1);
    if(SOURCE_FOLDERS.some(f=>f.id===id))return Response.json({id,mimeType:"application/vnd.google-apps.folder",parents:[options.rootMoved?"different-root":CANONICAL_FOLDER]});
    if(options.http)return new Response("PRIVATE_PROVIDER_BODY",{status:options.http});
    return Response.json({...meta,...options.metadata});
  };
  return {service,fetchImpl,calls,index};
}
const search = async(f,query="document refresh schedule")=>searchSavedKnowledge(f.service,{query,limit:4},{fetchImpl:f.fetchImpl});

test("authorized current evidence returns bounded source provenance without private storage authority",async()=>{
  const f=fixture(),r=await search(f);
  assert.equal(r.status,"ready");assert.equal(r.passages.length,1);assert.equal(r.coverage.verified_sources,1);
  const p=r.passages[0];assert.match(p.excerpt,/minute40/);assert.equal(p.source_version,f.index.source_version);
  assert.equal(p.source_url,"https://drive.google.com/file/d/source-1/view");
  assert.equal(p.sha256,f.index.sha256);assert.equal(p.version_id,"version-1");
  assert.equal(/private:\/\/|server-only-fake-oauth|administrator/.test(JSON.stringify(r)),false);
  assert.equal(f.calls.length,3);
});

test("source version, trash, folder, filename and permission changes suppress stale passages",async()=>{
  for(const metadata of[{version:"2"},{trashed:true},{parents:["elsewhere"]},{name:"ADMIN Notes.md"},{capabilities:{canDownload:false}},{mimeType:"application/pdf"}]){
    const r=await search(fixture({metadata}));assert.equal(r.passages.length,0);assert.equal(r.status,"source_unavailable");assert.equal(r.coverage.excluded_stale_matches,1);
  }
  for(const http of[401,403,404,302]){const r=await search(fixture({http}));assert.equal(r.passages.length,0);assert.equal(JSON.stringify(r).includes("PRIVATE_PROVIDER_BODY"),false);}
});

test("source root relocation, mismatched hash, source pointer, or index version fails closed",async()=>{
  for(const opts of[{rootMoved:true},{version:{sha256:"b".repeat(64)}},{version:{file_id:"another-file"}},
    {version:{verified_at:"invalid"}},{index:{source_version:"old"}},{index:{root_id:"elsewhere"}},
    {index:{index_version:"unreviewed-v2"}},{doc:{latest_version_id:"wrong"}},{noToken:true},{more:true}]){
    await assert.rejects(search(fixture(opts)),/KNOWLEDGE_/);
  }
});

test("no evidence and invalid queries never call Google or invent a passage",async()=>{
  const f=fixture();const r=await search(f,"zebracorn amphitheatre");assert.equal(r.status,"no_results");assert.deepEqual(r.passages,[]);assert.equal(f.calls.length,0);
  await assert.rejects(search(f," "));assert.equal(f.calls.length,0);
});

test("pending indexes do not expose former versions and report their coverage",async()=>{
  const f=fixture({doc:{knowledge_status:"pending",knowledge_index_id:""}});const r=await search(f);
  assert.equal(r.coverage.pending_documents,1);assert.equal(r.coverage.indexed_documents,0);assert.deepEqual(r.passages,[]);assert.equal(f.calls.length,0);
});


test("duplicate catalog sources with different versions cannot release a stale passage",async()=>{
  const f=fixture();const original=f.service.entities.XpsDocument.filter;
  f.service.entities.XpsDocument.filter=async(...args)=>{const page=await original(...args);page.items.push({...page.items[0],id:"duplicate",latest_version_id:"another-version",source_version:"old"});return page;};
  await assert.rejects(search(f),/KNOWLEDGE_DUPLICATE_SOURCE/);
  assert.equal(f.calls.length,0);
});
