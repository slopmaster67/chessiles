// Gumpherd's chat box. His lines come the way a friend types them: three dots first, then the words.
// root: the box. say(lines) queues them and returns when the last one is shown. hush() drops everything at once.
export function createChat(root) {
  let queue = Promise.resolve(), turn = 0, fade = 0
  const wait = ms => new Promise(k => setTimeout(k, ms)), make = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text })
  function bubble(text, token) {
    const old = root.querySelectorAll('.gm'); if (old.length >= 3) old[0].remove() // the three latest lines stay, like a conversation scrolling up
    const m = make('div', 'gm typing'); m.append(make('i'), make('i'), make('i')); root.append(m); requestAnimationFrame(() => m.classList.add('on'))
    return wait(text === '…' ? 700 : 520 + text.length * 24).then(() => { if (token !== turn) return; m.replaceChildren(text); m.classList.remove('typing') })
  }
  return {
    say(lines) {
      turn++; clearTimeout(fade); root.replaceChildren(); queue = Promise.resolve() // what he says now replaces what he said before
      lines = [].concat(lines); if (lines[0] !== '…') lines = ['…', ...lines] // he always starts with the dots
      const token = turn; root.classList.remove('gone')
      return queue = queue.then(async () => { for (const text of [].concat(lines)) { if (token !== turn) return; await bubble(text, token); await wait(420) } if (token === turn) { fade = setTimeout(() => { root.classList.add('gone'); setTimeout(() => { if (root.classList.contains('gone')) { root.replaceChildren() } }, 900) }, 12000) } })
    },
    hush() { turn++; clearTimeout(fade); root.replaceChildren(); queue = Promise.resolve() }
  }
}
