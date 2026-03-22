require('dotenv').config();
const express = require('express');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(express.json());

// Route /api/* to functions in api/
app.all('/api/:fn', async (req, res) => {
  const fnName = req.params.fn;
  try {
    const handler = require(path.join(__dirname, 'api', fnName));
    await handler(req, res);
  } catch (err) {
    if (err.code === 'MODULE_NOT_FOUND') {
      return res.status(404).json({ error: `API function not found: ${fnName}` });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Serve static files from this directory
app.use(express.static(__dirname));

// Fallback to index.html
app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`TruVs dev server running at http://localhost:${PORT}`);
});
