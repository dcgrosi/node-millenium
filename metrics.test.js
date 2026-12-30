const test = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {summarize, request, stream} = require('./metrics');
test('pooled ticks', () => {
    assert.equal(summarize([...Array(10).fill(10),100]).avgt, 200/11);
    assert.ok(Number.isNaN(summarize([]).avgt));
});
test('timeout and worker exit release pending callbacks', async () => {
    for (const exit of [false,true]) {
        const w = Object.assign(new EventEmitter(), {callbacks:{},send(){}});
        const data = new Promise(resolve => request(w,1,resolve,10));
        if (exit) w.emit('exit');
        assert.equal(await data,null);
        assert.equal(w.listenerCount('exit'),0);
        assert.deepEqual(w.callbacks,{});
    }
});
test('pause until drain, clean up once', async () => {
    const r = Object.assign(new EventEmitter(), {writeHead(){},write(){return false;}});
    let sent = 0, closed = 0;
    stream(r, 5, () => sent++, () => closed++);
    try {
        await new Promise(resolve => setTimeout(resolve,25));
        assert.equal(sent,0);
        r.emit('drain');
        await new Promise(resolve => setTimeout(resolve,25));
        assert.equal(sent,1);
    } finally {
        r.emit('error',new Error('test'));
        r.emit('close');
    }
    assert.equal(closed,1);
});