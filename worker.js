var config = JSON.parse(process.env.WORKER_CONFIG || "{}");

// Workers can share any TCP connection
// In this case its a HTTP server
var server = require('http').createServer();

if (config.setNoDelay)
    server.on('connection', function(socket) {
        socket.setNoDelay(); // Disable Nagle's alg.
    });

var connections = 0;
var packets = 0;
server.on('request', function(req, res) {
    connections++;
    require('./metrics').stream(res, config.pingInterval, () => packets++, () => connections--);
});

server.listen(config.port, '127.0.0.1');


// Gather statistics.
function hrtime() { var hr = process.hrtime(); return hr[0]*1e3 + hr[1]*1e-6; }

var lastTimes = {};
function timeFromLast(name) { 
    var curt = hrtime();
    var res = 0;
    if (lastTimes[name])
        res = curt - lastTimes[name];
    lastTimes[name] = curt;
    return res;
}

// Make high-frequency sampling of event loop.
var ticks = [];
setInterval(function() {
    const delta = timeFromLast('tick');
    if (delta > 0 && ticks.length < 1000) ticks.push(delta);
}, config.samplingInterval);

// Respond on data request.
process.on('message', function(param) {
    process.send({
        id: param.id, // Identify this is an answer to particular request.
        timeFromLast: timeFromLast('message'),
        ticks: ticks,
        mem: process.memoryUsage(),
        conns: connections,
        packets: packets,
    });
    
    ticks.length = 0;
});

// ==== GC =====================================================================
if (typeof gc === 'function')
    setInterval(gc, config.gcInterval);
