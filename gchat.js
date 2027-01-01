// Gumpherd's words: one bubble over his head. Three dots first, the way a friend types, then the words, and the next ones take their place.
// root: the box. say(lines) returns when the last one is shown. hush() drops everything at once.
export function createChat(root) {
  let turn = 0, fade = 0
  const wait = ms => new Promise(k => setTimeout(k, ms)), dots = () => [0, 1, 2].map(() => document.createElement('i'))
  const snug = m => { const r = document.createRange(); r.selectNodeContents(m); const lines = [...r.getClientRects()]; if (lines.length > 1) m.style.width = Math.ceil(Math.max(...lines.map(l => l.width))) + 27 + 'px' } // no wider than its longest line
  return {
    async say(lines) { // what he says now replaces what he said before
      const token = ++turn, m = document.createElement('div'); m.className = 'gm typing'; clearTimeout(fade); root.classList.remove('gone'); root.replaceChildren(m); requestAnimationFrame(() => m.classList.add('on'))
      lines = [].concat(lines)
      for (const text of lines) {
        m.classList.add('typing'); m.style.width = ''; m.replaceChildren(...dots()); await wait(400 + text.length * 10); if (token !== turn) return
        m.classList.remove('typing'); m.replaceChildren(text); snug(m); await wait(text === lines.at(-1) ? 420 : 700 + text.length * 38); if (token !== turn) return // as long as it takes to read
      }
      fade = setTimeout(() => { root.classList.add('gone'); fade = setTimeout(() => root.replaceChildren(), 900) }, 7000)
    },
    hush() { turn++; clearTimeout(fade); root.replaceChildren() }
  }
}
