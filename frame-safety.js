'use strict';

// GroTeck: eindeutiger Rückweg für Worker-Anfragen.
// Jede angelegte Anfrage wird höchstens einmal abgeschlossen.
function attachWorkerRequests(worker, timeoutMs) {
    var pending = Object.create(null);
    var nextId = 1;
    var stopped = null;

    function settle(id, err, data) {
        var entry = pending[id];
        if (!entry) return false;
        delete pending[id];
        clearTimeout(entry.timer);
        entry.callback(err, data);
        return true;
    }

    function stop(err) {
        if (stopped) return;
        stopped = err;
        Object.keys(pending).forEach(function(id) { settle(id, stopped); });
    }

    worker.on('message', function(data) {
        if (data && Number.isSafeInteger(data.id)) settle(data.id, null, data);
    });
    worker.on('disconnect', function() { stop(new Error('worker disconnected')); });
    worker.on('exit', function() { stop(new Error('worker exited')); });
    worker.on('error', function(err) { stop(err); });

    worker.requestData = function(callback) {
        if (stopped) return callback(stopped);
        if (!Number.isSafeInteger(nextId)) return callback(new Error('request IDs exhausted'));
        var id = nextId++;
        pending[id] = {
            callback: callback,
            timer: setTimeout(function() {
                settle(id, new Error('worker response timed out'));
            }, timeoutMs)
        };
        try {
            worker.send({id: id}, function(err) {
                if (err) settle(id, err);
            });
        } catch (err) {
            // A synchronous callback may already have completed this request.
            if (!settle(id, err)) throw err;
        }
    };
    return worker;
}

// The entire frame is a known set of obligations. Mark every result or failure
// once, never decrement twice and never silently fill missing data with zeros.
function collectFrame(tasks, timeoutMs, callback) {
    var pending = Object.create(null);
    var results = Object.create(null);
    var errors = [];
    var remaining = tasks.length;
    var completed = false;
    var timer;

    tasks.forEach(function(task) {
        if (pending[task.id]) throw new Error('duplicate task ID: ' + task.id);
        pending[task.id] = true;
    });

    function finish() {
        if (completed || remaining !== 0) return;
        completed = true;
        clearTimeout(timer);
        callback(errors, results);
    }

    function settle(id, err, value) {
        if (!pending[id]) return false;
        delete pending[id];
        if (err) errors.push({id: id, error: String(err.message || err)});
        else results[id] = value;
        remaining--;
        finish();
        return true;
    }

    timer = setTimeout(function() {
        Object.keys(pending).forEach(function(id) {
            settle(id, new Error('frame task timed out'));
        });
    }, timeoutMs);
    if (!remaining) return finish();

    tasks.forEach(function(task) {
        // A task can complete synchronously. All task IDs were registered first.
        try {
            task.run(function(err, value) { settle(task.id, err, value); });
        } catch (err) {
            if (!settle(task.id, err)) throw err;
        }
    });
}

module.exports = {attachWorkerRequests: attachWorkerRequests, collectFrame: collectFrame};
