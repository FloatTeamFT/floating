// 触发器服务：提供简单的 cron 调度与 HTTP 触发能力
// 依赖：仅使用 Node 内置模块，避免额外安装

const http = require('http');

const CRON_FIELDS = [
    { name: 'minute', min: 0, max: 59, getter: (d) => d.getMinutes() },
    { name: 'hour', min: 0, max: 23, getter: (d) => d.getHours() },
    { name: 'dayOfMonth', min: 1, max: 31, getter: (d) => d.getDate() },
    { name: 'month', min: 1, max: 12, getter: (d) => d.getMonth() + 1 },
    { name: 'dayOfWeek', min: 0, max: 6, getter: (d) => d.getDay() }
];

function parseCronSegment(segment, min, max) {
    if (segment === '*') return () => true;
    const values = new Set();
    const parts = segment.split(',');
    for (const part of parts) {
        const stepSplit = part.split('/');
        const rangePart = stepSplit[0];
        const step = stepSplit[1] ? Number(stepSplit[1]) : 1;
        if (!Number.isInteger(step) || step <= 0) continue;
        const rangeSplit = rangePart.split('-');
        let start = rangeSplit[0] === '*' ? min : Number(rangeSplit[0]);
        let end = rangeSplit[1] ? Number(rangeSplit[1]) : start;
        if (!Number.isInteger(start) || !Number.isInteger(end)) continue;
        start = Math.max(min, start);
        end = Math.min(max, end);
        for (let v = start; v <= end; v += step) values.add(v);
    }
    return (value) => values.has(value);
}

function createCronMatcher(expr) {
    const parts = expr.trim().split(/\s+/);
    if (parts.length !== 5) throw new Error(`无效 cron 表达式: ${expr}`);
    const matchers = parts.map((seg, idx) => parseCronSegment(seg, CRON_FIELDS[idx].min, CRON_FIELDS[idx].max));
    return (date) => matchers.every((match, idx) => match(CRON_FIELDS[idx].getter(date)));
}

function createCronScheduler({ logger = console } = {}) {
    const tasks = [];
    let timer = null;

    function scheduleNextTick() {
        const now = new Date();
        const msUntilNextMinute = 60000 - (now.getSeconds() * 1000 + now.getMilliseconds());
        timer = setTimeout(runTasks, msUntilNextMinute);
    }

    function runTasks() {
        const now = new Date();
        tasks.forEach((task) => {
            try {
                if (task.matcher(now)) task.fn(now);
            } catch (err) {
                logger.error('[trigger] cron 任务异常', task.name, err);
            }
        });
        scheduleNextTick();
    }

    return {
        add(cronExpr, name, fn) {
            const matcher = createCronMatcher(cronExpr);
            tasks.push({ cronExpr, name, fn, matcher });
            logger.info(`[trigger] 已注册 cron 任务: ${name} @ ${cronExpr}`);
        },
        start() {
            if (timer) clearTimeout(timer);
            scheduleNextTick();
        },
        stop() {
            if (timer) clearTimeout(timer);
            timer = null;
        }
    };
}

function startHttpTrigger({ port = 3030, host = '127.0.0.1', secret = '', handlers = {}, logger = console } = {}) {
    const server = http.createServer(async (req, res) => {
        const url = new URL(req.url || '/', `http://${req.headers.host || host}`);
        if (secret && req.headers['x-trigger-secret'] !== secret) {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ ok: false, error: 'unauthorized' }));
        }
        if (req.method === 'GET' && url.pathname === '/health') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ ok: true, status: 'healthy' }));
        }
        if (req.method === 'POST' && url.pathname === '/trigger') {
            let body = '';
            req.on('data', (chunk) => { body += chunk; });
            req.on('end', async () => {
                try {
                    const parsed = body ? JSON.parse(body) : {};
                    const action = parsed.action;
                    const payload = parsed.payload || {};
                    const handler = handlers[action];
                    if (!handler) {
                        res.writeHead(404, { 'Content-Type': 'application/json' });
                        return res.end(JSON.stringify({ ok: false, error: 'unknown action' }));
                    }
                    const result = await handler(payload);
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    return res.end(JSON.stringify({ ok: true, result }));
                } catch (error) {
                    logger.error('[trigger] HTTP 触发失败', error);
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    return res.end(JSON.stringify({ ok: false, error: error.message }));
                }
            });
            return;
        }
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'not found' }));
    });

    server.listen(port, host, () => {
        logger.info(`[trigger] HTTP 触发已启动: http://${host}:${port}`);
    });

    const close = () => new Promise((resolve) => server.close(() => resolve()));

    return { server, close };
}

module.exports = {
    createCronScheduler,
    startHttpTrigger
};
