const ws = new globalThis.WebSocket('ws://127.0.0.1:9222/devtools/page/AE956269C929D88A7902C2FFE370D1DD');

ws.onopen = () => {
  ws.send(JSON.stringify({
    id: 1,
    method: 'Runtime.evaluate',
    params: {
      expression: `(() => {
        const portal = document.querySelector('nextjs-portal');
        if (portal && portal.shadowRoot) {
          return portal.shadowRoot.innerHTML;
        }
        return 'No shadowRoot on portal';
      })()`
    }
  }));
};

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  if (data.id === 1) {
    console.log('Error portal content:');
    console.log(data.result?.result?.value);
    ws.close();
  }
};
