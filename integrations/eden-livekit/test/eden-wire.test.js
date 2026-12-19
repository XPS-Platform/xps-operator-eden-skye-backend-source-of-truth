import {test} from 'node:test';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {initializeLogger} from '@livekit/agents';
import {realtime} from '@livekit/agents-plugin-openai';
import {voiceInstructions} from '../src/eden-voice.js';
import {loadConfig} from '../src/config.js';
const req=createRequire(import.meta.url);
const {WebSocketServer}=createRequire(req.resolve('@livekit/agents'))('ws');
initializeLogger({pretty:false,level:'silent'});
test('Loopback only: GPT-Live serializes the voice, style and distinct backend before the first turn', {timeout:15000},async()=>{
  const server=new WebSocketServer({host:'127.0.0.1',port:0});
  await once(server,'listening');
  const cfg=loadConfig({});
  const {port}=server.address();
  const conn=once(server,'connection',{signal:AbortSignal.timeout(4000)});
  const live=new realtime.GPTLiveModel({
    model:cfg.model,voice:cfg.voice,baseURL:'http://127.0.0.1:'+port+'/v1',apiKey:'offline-fixture',
    delegation:'responses',responsesOptions:{model:cfg.backendModel,instructions:'Read only XPS summaries.',parallelToolCalls:false,maxOutputTokens:1000},
    connOptions:{maxRetry:0,retryIntervalMs:100,timeoutMs:3000}
  });
  const session=live.session();session.on('error',()=>{});
  const started=performance.now();
  try{
    await session._updateSession(voiceInstructions);
    const [socket,request]=await conn;
    const [data]=await once(socket,'message',{signal:AbortSignal.timeout(4300)});
    const event=JSON.parse(data.toString());
    assert.equal(request.url,'/v1/live/sessions');
    assert.equal(event.type,'session.start');
    assert.equal(event.session.model,'gpt-live-1.1');
    assert.equal(event.session.audio.output.voice,'gleam');
    assert.equal(event.session.instructions,voiceInstructions);
    assert.equal(event.session.delegation.type,'responses');
    assert.equal(event.session.delegation.responses.model,'gpt-6.1-sol');
    assert.equal(event.session.delegation.responses.instructions,'Read only XPS summaries.');
    assert.equal(event.session.delegation.responses.parallel_tool_calls,false);
    console.log('Local socket elapsed ms',+(performance.now()-started).toFixed(1),'style bytes',Buffer.byteLength(event.session.instructions));
    socket.send(JSON.stringify({type:'session.started',session:{id:'local-xps-test'}}));
  }finally{
    const close=typeof session.close==='function'?session.close():session.closeConnection();
    for(const c of server.clients)c.terminate();
    server.close();
    await close;
    await live.close();
  }
});
