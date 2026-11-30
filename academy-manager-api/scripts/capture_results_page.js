const ws = new globalThis.WebSocket('ws://127.0.0.1:9222/devtools/page/AE956269C929D88A7902C2FFE370D1DD');

ws.onopen = () => {
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.enable' }));
  ws.send(JSON.stringify({ id: 2, method: 'Log.enable' }));
  ws.send(JSON.stringify({ id: 3, method: 'Page.enable' }));
  ws.send(JSON.stringify({ id: 4, method: 'Page.navigate', params: { url: 'http://localhost:3000/results' } }));
};

const events = [];

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  if (data.method === 'Runtime.consoleAPICalled') {
    const text = data.params.args.map(a => a.value || a.description || JSON.stringify(a)).join(' ');
    console.log('[BROWSER CONSOLE]', data.params.type, text);
  } else if (data.method === 'Runtime.exceptionThrown') {
    console.error('[BROWSER EXCEPTION]', data.params.exceptionDetails?.exception?.description || data.params.exceptionDetails?.text);
  } else if (data.method === 'Log.entryAdded') {
    console.log('[BROWSER LOG]', data.params.entry?.level, data.params.entry?.text);
  }
};

setTimeout(() => {
  ws.send(JSON.stringify({
    id: 10,
    method: 'Runtime.evaluate',
    params: {
      expression: `JSON.stringify({
        url: window.location.href,
        title: document.title,
        heading: document.querySelector('h1')?.innerText,
        isLoading: Boolean(document.querySelector('.animate-pulse')),
        bodyPreview: document.body.innerText.slice(0, 300)
      })`
    }
  }));
}, 4000);

setTimeout(() => {
  ws.close();
}, 5000);
