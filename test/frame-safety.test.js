'use strict';
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {test} = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const {attachWorkerRequests, collectFrame} = require('../frame-safety');

class Worker extends EventEmitter {
    constructor(send) {
        super();
        this.process = {pid: 321};
        this.sent = [];
        this.sendImpl = send;
    }
    send(data, callback) {
        this.sent.push(data);
        if (this.sendImpl) this.sendImpl(data, callback);
    }
}
const data = id => ({id, ticks:[1,2], timeFromLast:3, mem:{heapUsed:1,heapTotal:2}, conns:2, packets:5});

test('one response settles once, duplicate and foreign ID ignored', () => {
    const w=attachWorkerRequests(new Worker(),1000);
    const calls=[];
    w.requestData((err,value)=>calls.push([err,value]));
    w.emit('message', data(999));
    w.emit('message', null);
    assert.equal(calls.length,0);
    w.emit('message', data(1));
    w.emit('message', data(1));
    w.emit('exit');
    assert.deepEqual(calls,[[null,data(1)]]);
});

test('different workers can have the same local request ID', () => {
    const a=attachWorkerRequests(new Worker(),1000), b=attachWorkerRequests(new Worker(),1000);
    const calls=[];
    a.requestData((err,value)=>calls.push(['a',err,value.id]));
    b.requestData((err,value)=>calls.push(['b',err,value.id]));
    b.emit('message',data(1)); a.emit('message',data(1));
    assert.deepEqual(calls,[['b',null,1],['a',null,1]]);
});

test('worker exit fails outstanding requests exactly once', () => {
    const w=attachWorkerRequests(new Worker(),1000);
    const calls=[];
    w.requestData(err=>calls.push(err.message));
    w.requestData(err=>calls.push(err.message));
    w.emit('exit');
    w.emit('disconnect');
    w.emit('message',data(1));
    w.requestData(err=>calls.push(err.message));
    assert.deepEqual(calls,['worker exited','worker exited','worker exited']);
    assert.equal(w.sent.length,2);
});

test('disconnection fails request even without exit', () => {
    const w=attachWorkerRequests(new Worker(),1000);
    let result;
    w.requestData(err=>result=err.message);
    w.emit('disconnect');
    assert.equal(result,'worker disconnected');
});

test('worker error closes outstanding requests', () => {
    const w=attachWorkerRequests(new Worker(),1000);
    let result;
    w.requestData(err=>result=err.message);
    w.emit('error',new Error('channel error'));
    assert.equal(result,'channel error');
});

test('send callback error settles once', () => {
    const w=attachWorkerRequests(new Worker((_,cb)=>cb(new Error('send failed'))),1000);
    let calls=0;
    w.requestData(err=>{assert.equal(err.message,'send failed');calls++;});
    w.emit('message',data(1));
    assert.equal(calls,1);
});

test('send throw settles once', () => {
    const w=attachWorkerRequests(new Worker(()=>{throw new Error('send threw');}),1000);
    let calls=0;
    w.requestData(err=>{assert.equal(err.message,'send threw');calls++;});
    w.emit('message',data(1));
    assert.equal(calls,1);
});

test('missing response times out; late response ignored', async () => {
    const w=attachWorkerRequests(new Worker(),15);
    let calls=0;
    await new Promise(resolve=>w.requestData(err=>{
        assert.equal(err.message,'worker response timed out');calls++;resolve();
    }));
    w.emit('message',data(1));
    assert.equal(calls,1);
});

test('frame registers all obligations before synchronous callbacks', () => {
    let calls=0, deferred;
    collectFrame([
        {id:'a',run:cb=>{cb(null,1);cb(null,2);}},
        {id:'b',run:cb=>{deferred=cb;}}
    ],1000,(errs,values)=>{assert.deepEqual(errs,[]);assert.equal(values.a,1);assert.equal(values.b,3);calls++;});
    assert.equal(calls,0);
    deferred(null,3);deferred(null,4);
    assert.equal(calls,1);
});

test('failed or timed-out frame obligations are explicit', async () => {
    let late;
    const result=await new Promise(resolve=>collectFrame([
        {id:'a',run:cb=>cb(new Error('failure'))},
        {id:'b',run:cb=>{late=cb;}}
    ],15,(errors,values)=>resolve({errors,values})));
    assert.deepEqual(result.errors.map(x=>x.id).sort(),['a','b']);
    assert.deepEqual(Object.keys(result.values),[]);
    late(null,123);
    assert.deepEqual(Object.keys(result.values),[]);
});

test('duplicate task IDs rejected and empty frame completes', () => {
    assert.throws(()=>collectFrame([{id:'x',run:()=>{}},{id:'x',run:()=>{}}],15,()=>{}),/duplicate/);
    let calls=0;
    collectFrame([],15,(errors,values)=>{assert.equal(errors.length,0);assert.equal(Object.keys(values).length,0);calls++;});
    assert.equal(calls,1);
});

// Integration: execute server.js in a VM with mocked cluster, filesystem,
// fake server scheduler and no actual sockets, processes or cloud services.
function serverFixture(mode,source) {
    const workers={}; let w; const logs=[];
    const fakeCluster={workers,setupMaster(){},fork(){
        w=new Worker((req,cb)=>{
            if(cb) cb(null);
            if(mode==='ok') setImmediate(()=>w.emit('message',data(req.id)));
            if(mode==='error') setImmediate(()=>w.emit('exit',1,null));
            if(mode==='malformed') setImmediate(()=>w.emit('message',{id:req.id}));
        });
        workers[1]=w;return w;
    }};
    const fakeFs={
        readFile(file,enc,cb){
            setImmediate(()=>{
                if(file==='/proc/stat') return cb(null,'cpu 10 0 2 40 0 0 0 0 0 0\n');
                if(file==='/proc/meminfo') return cb(null,'MemTotal: 1000 kB\nMemFree: 500 kB\nBuffers: 1 kB\nCached: 2 kB\nSwapCached: 0 kB\nShmem: 0 kB\nMapped: 0 kB\nSlab: 0 kB\nVmallocUsed: 0 kB\nSwapTotal: 0 kB\nSwapFree: 0 kB\n');
                if(mode==='procError' && file==='/proc/321/stat') return cb(new Error('proc missing'));
                return cb(null,Array(24).fill('1').join(' '));
            });
        },
        createWriteStream(){return {write:s=>logs.push(s),end(){}};},
        statSync(){return {size:0};}
    };
    const context={
        console:{log(){},error:(...x)=>logs.push(x.join(' '))},
        process:{pid:123,hrtime:process.hrtime,on(){}},
        setTimeout(){return 1;},clearTimeout(){},
        require(name){
            if(name==='cluster')return fakeCluster;
            if(name==='os')return {cpus:()=>mode==='noWorkers'?[]:[{}]};
            if(name==='child_process')return {exec:(arg,cb)=>cb(null,'4096')};
            if(name==='fs')return fakeFs;
            if(name==='./frame-safety')return require('../frame-safety');
            throw new Error('unexpected module: '+name);
        }
    };
    vm.createContext(context);
    vm.runInContext(source||fs.readFileSync(path.join(__dirname,'../server.js'),'utf8'),context);
    return {context,get worker(){return w;},logs};
}
function completeFrame(mode) {
    const fixture=serverFixture(mode);
    if(mode==='procError') setImmediate(()=>fixture.worker.emit('message',data(1)));
    return new Promise(resolve=>fixture.context.requestAsyncDataFrame(1,resolve));
}

test('integrated successful frame retains real totals', async()=>{
    const result=await completeFrame('ok');
    assert.equal(result.errors.length,0);
    assert.equal(result.totals.conns,2);
    assert.equal(result.totals.packets,5);
});

test('integrated worker failure finishes frame without fake totals', async()=>{
    const result=await completeFrame('error');
    assert.equal(result.errors.length,1);
    assert.equal(result.errors[0].id,'data:1');
    assert.equal(result.totals,undefined);
});

test('integrated malformed worker response is incomplete',async()=>{
    const result=await completeFrame('malformed');
    assert.equal(result.errors[0].error,'invalid worker data');
    assert.equal(result.totals,undefined);
});

test('integrated proc failure is incomplete',async()=>{
    const result=await completeFrame('procError');
    assert.equal(result.errors[0].id,'proc:1');
    assert.equal(result.totals,undefined);
});

test('integrated empty worker pool is incomplete, not zero totals',async()=>{
    const result=await completeFrame('noWorkers');
    assert.equal(result.errors[0].error,'no workers available');
    assert.equal(result.totals,undefined);
});

test('incomplete frame not written to ordinary CSV by iterate',async()=>{
    const f=serverFixture('error');
    f.context.iterate(9);
    await new Promise(resolve=>setImmediate(()=>setImmediate(resolve)));
    assert.equal(f.logs.length,1);
    assert.match(f.logs[0],/Incomplete frame 9/);
});
