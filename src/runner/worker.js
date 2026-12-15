// Python worker (SDD §7). Student code runs here, never on the page.
let pyodide = null;

self.onmessage = async (event) => {
  const msg = event.data;

  if (msg.type === 'init') {
    try {
      self.postMessage({ type: 'status', text: 'Getting Python ready…' });
      const { loadPyodide } = await import(/* @vite-ignore */ `${msg.pyodideUrl}pyodide.mjs`);
      pyodide = await loadPyodide({ indexURL: msg.pyodideUrl });
      self.postMessage({ type: 'ready', version: pyodide.version });
    } catch (err) {
      self.postMessage({ type: 'init-error', error: String(err?.message || err) });
    }
    return;
  }

  if (msg.type === 'run') {
    let stdout = '';
    pyodide.setStdout({ batched: (line) => { stdout += line + '\n'; } });
    try {
      pyodide.runPython(msg.code, { filename: 'main.py' });
      self.postMessage({ type: 'result', runId: msg.runId, ok: true, stdout });
    } catch (err) {
      self.postMessage({ type: 'result', runId: msg.runId, ok: false, stdout, error: String(err?.message || err) });
    }
  }
};
