// A note saved from a link (add-note.html, v8.49.1). That page is another window: this one is told of the new note, so a
// General notes list that is open shows it; and "Show me the note" there opens the app on it (#note=id).
// app: { list(): the open General notes window or null, reopen(list), open(note), get(id), say(text) }
export function noteLinks(app) {
  const m = /^#note=([\w-]+)$/.exec(location.hash || '');
  if (m) {
    history.replaceState(null, '', location.pathname + location.search);
    app.get(m[1]).then((n) => (n ? app.open(n) : app.say('That note is not on this device.'))).catch(() => app.say('That note could not be opened.'));
  }
  if (typeof BroadcastChannel !== 'function') return;
  new BroadcastChannel('kjv-notes').onmessage = (e) => {
    const title = e.data && e.data.title;
    if (!title) return;
    const tell = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', tell);
      const list = app.list();
      if (list) app.reopen(list);
      app.say('“' + title + '” is in your General notes, at the top of the list.');
    };
    document.addEventListener('visibilitychange', tell); // said when you are back on this window
    tell();
  };
}
