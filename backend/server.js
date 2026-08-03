const express = require('express');
const fs = require('fs/promises');
const path = require('path');

const app = express();
const PORT = 3000;
const DATA_DIR = path.join(__dirname, '..', 'data');

app.use(express.json({ limit: '10mb' }));

async function readJson(fileName) {
    const filePath = path.join(DATA_DIR, fileName);
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
}

async function writeJson(fileName, data) {
    const filePath = path.join(DATA_DIR, fileName);
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}

app.get('/api/budget-data', async (_req, res) => {
    try {
        const data = await readJson('budget-data.json');
        res.json(data);
    } catch (err) {
        console.error('GET /api/budget-data failed:', err);
        res.status(500).json({ error: 'Failed to read budget data' });
    }
});

app.post('/api/budget-data', async (req, res) => {
    try {
        await writeJson('budget-data.json', req.body);
        res.json({ ok: true });
    } catch (err) {
        console.error('POST /api/budget-data failed:', err);
        res.status(500).json({ error: 'Failed to write budget data' });
    }
});

app.get('/api/budget-template', async (_req, res) => {
    try {
        const data = await readJson('budget-template.json');
        res.json(data);
    } catch (err) {
        console.error('GET /api/budget-template failed:', err);
        res.status(500).json({ error: 'Failed to read budget template' });
    }
});

app.get('/api/budget-workflow', async (_req, res) => {
    try {
        const data = await readJson('budget-workflow.json');
        res.json(data);
    } catch (err) {
        console.error('GET /api/budget-workflow failed:', err);
        res.status(500).json({ error: 'Failed to read budget workflow' });
    }
});

app.listen(PORT, () => {
    console.log(`Finance Review backend listening on http://localhost:${PORT}`);
});
