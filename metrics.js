function summarize(ticks) {
    if (!ticks.length) return {avgt: NaN, p90t: NaN, maxt: NaN};
    const sorted = ticks.slice().sort((a,b) => a-b);
    return {
        avgt: sorted.reduce((a,b) => a+b, 0) / sorted.length,
        p90t: sorted[Math.ceil(sorted.length * 0.9)-1],
        maxt: sorted.at(-1)
    };
}

function request(worker, id, callback, timeout) {
    const timer = setTimeout(() => finish(null), timeout);
    function exit() { finish(null); }
    function finish(data) {
        if (!worker.callbacks[id]) return;
        delete worker.callbacks[id];
        clearTimeout(timer);
        worker.off('exit', exit);
        callback(data);
    }
    worker.callbacks[id] = finish;
    worker.once('exit', exit);
    try {
        worker.send({id}, err => { if (err) exit(); });
    } catch { exit(); }
}

function stream(res, interval, count, close) {
    let blocked = false, done = false;
    function cleanup() {
        if (done) return;
        done = true;
        clearInterval(timer);
        close();
    }
    res.once('close', cleanup);
    res.once('error', cleanup);
    res.on('drain', () => { blocked = false; });
    const timer = setInterval(() => {
        if (blocked || res.destroyed || res.writableEnded) return;
        blocked = !res.write('ping');
        count();
    }, interval);
    res.writeHead(200);
    blocked = !res.write('Welcome!');
}
module.exports = {summarize, request, stream};