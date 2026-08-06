import { describe, it, expect } from 'vitest'
import { extractTextFromHtml, truncateTextToWords, MAX_POST_WORDS, MAX_HTML_CHARS } from '../html-text'

describe('extractTextFromHtml', () => {
  it('returns plain text for a short post unchanged', () => {
    const html = '<html><body><p>Hello world.</p></body></html>'
    expect(extractTextFromHtml(html)).toBe('Hello world.')
  })

  it('inserts paragraph breaks between block elements', () => {
    const html = '<html><body><p>One.</p><p>Two.</p><p>Three.</p></body></html>'
    expect(extractTextFromHtml(html)).toBe('One.\n\nTwo.\n\nThree.')
  })

  it('removes noise selectors (subscribe widgets, figures, footers)', () => {
    const html = `
      <html><body>
        <p>Real content.</p>
        <div class="subscribe-widget">SUBSCRIBE NOW</div>
        <figure><img src="x" alt="boom"><figcaption>caption</figcaption></figure>
        <footer>Disclaimer footer</footer>
        <div class="tweet">tweet embed</div>
      </body></html>
    `
    const out = extractTextFromHtml(html)
    expect(out).toContain('Real content.')
    expect(out).not.toContain('SUBSCRIBE')
    expect(out).not.toContain('caption')
    expect(out).not.toContain('Disclaimer')
    expect(out).not.toContain('tweet')
  })

  it('returns empty string for empty HTML', () => {
    expect(extractTextFromHtml('')).toBe('')
  })

  // Characterization tests (#163): these pin the exact current output shape so the
  // zero-mutation rewrite stays byte-identical. The key contract the rewrite must
  // not break is that ALL text is captured (not just text inside p/h1-h4/li), and
  // that a paragraph break is emitted ONLY after those block elements.

  it('keeps loose text outside the block selectors', () => {
    // <div> is not a block selector, so no break is inserted after it.
    const html = '<html><body><p>A.</p><div>Loose.</div></body></html>'
    expect(extractTextFromHtml(html)).toBe('A.\n\nLoose.')
  })

  it('keeps blockquote text even though blockquote is not a break selector', () => {
    const html = '<html><body><blockquote>Quoted.</blockquote></body></html>'
    expect(extractTextFromHtml(html)).toBe('Quoted.')
  })

  it('does not insert breaks around inline anchors inside a block', () => {
    const html = '<html><body><p>See <a href="x">link</a>.</p></body></html>'
    expect(extractTextFromHtml(html)).toBe('See link.')
  })

  it('collapses doubled breaks from a block nested in a block', () => {
    // <p> break + <li> break collapse to a single \n\n, then trim to bare text.
    const html = '<html><body><li><p>x</p></li></body></html>'
    expect(extractTextFromHtml(html)).toBe('x')
  })

  it('orders heading then paragraph with a single break', () => {
    const html = '<html><body><h1>T</h1><p>Body.</p></body></html>'
    expect(extractTextFromHtml(html)).toBe('T\n\nBody.')
  })

  it('emits a break only after block elements, not loose divs', () => {
    // Loose div text abuts the following text with no separator; the <p> adds one.
    const html = '<html><body><div>Top.</div><p>Mid.</p><div>Bottom.</div></body></html>'
    expect(extractTextFromHtml(html)).toBe('Top.Mid.\n\nBottom.')
  })

  it('inserts breaks between list items', () => {
    const html = '<html><body><ul><li>One</li><li>Two</li><li>Three</li></ul></body></html>'
    expect(extractTextFromHtml(html)).toBe('One\n\nTwo\n\nThree')
  })

  it('handles a mixed document of headings, inline links, lists, and loose text', () => {
    const html =
      '<html><body><h2>Head</h2><p>Para with <a href="#">a link</a> inside.</p>' +
      '<ul><li>item</li></ul><div>trailing div</div></body></html>'
    expect(extractTextFromHtml(html)).toBe('Head\n\nPara with a link inside.\n\nitem\n\ntrailing div')
  })

  it('does not append truncation marker when text is below the cap', () => {
    const html = '<p>short text</p>'
    expect(extractTextFromHtml(html, { truncationMarker: '\n\n[truncated]' })).toBe('short text')
  })

  it('preserves paragraph breaks across the truncation boundary', () => {
    const sentence = 'Lorem ipsum dolor sit amet consectetur adipiscing elit. '  // 8 words
    // 400 paragraphs × 8 words = 3200 words, well over MAX_POST_WORDS (2500)
    const paragraphs = Array.from({ length: 400 }, () => `<p>${sentence.trim()}</p>`).join('')
    const html = `<html><body>${paragraphs}</body></html>`

    const out = extractTextFromHtml(html, { truncationMarker: '\n\n[truncated]' })

    expect(out).toContain('\n\n')                    // paragraph breaks survived truncation
    expect(out.endsWith('\n\n[truncated]')).toBe(true)
    expect(out.split(/\s+/).length).toBeLessThanOrEqual(MAX_POST_WORDS + 5) // marker adds 1 word
  })
})

describe('truncateTextToWords', () => {
  it('returns the input unchanged when under the cap', () => {
    expect(truncateTextToWords('one two three.', 5)).toBe('one two three.')
  })

  it('returns the input unchanged when exactly at the cap', () => {
    expect(truncateTextToWords('one two three', 3)).toBe('one two three')
  })

  it('truncates at the last sentence boundary inside the kept slice', () => {
    const text = 'First sentence. Second sentence. Third sentence. Fourth sentence.'
    // 8 words; cap=6 cuts before "Fourth", then walkback to last ". " keeps
    // through "Second sentence." (the final ". " in the slice).
    const out = truncateTextToWords(text, 6)
    expect(out).toBe('First sentence. Second sentence.')
  })

  it('falls back to raw word slice when no sentence boundary is found', () => {
    const text = 'one two three four five six seven'
    expect(truncateTextToWords(text, 4)).toBe('one two three four')
  })

  it('appends the truncation marker only when truncation occurs', () => {
    expect(truncateTextToWords('short', 100, '[CUT]')).toBe('short')
    expect(truncateTextToWords('one two three four five', 3, '[CUT]')).toBe('one two three[CUT]')
  })

  it('preserves \\n\\n paragraph breaks within the kept slice', () => {
    const text = 'Para one.\n\nPara two has more words.\n\nPara three.'
    // 9 words, cap to 6 → keeps "Para one.\n\nPara two has more"
    const out = truncateTextToWords(text, 6)
    expect(out).toContain('\n\n')
  })

  it('handles empty input', () => {
    expect(truncateTextToWords('', 100)).toBe('')
  })
})

describe('extractTextFromHtml — MAX_HTML_CHARS payload cap', () => {
  // Guards the server-side fetch path: substack.ts hands us `body_html`
  // verbatim for any post whose URL a caller submits, so an attacker can size
  // this input by publishing a huge post on their own Substack.
  it('does not hand cheerio more than MAX_HTML_CHARS', () => {
    // The padding is an HTML *comment*, not text: it inflates the byte length
    // past the cap while contributing zero words, so MAX_POST_WORDS can't fire
    // and the HTML cap is the only thing that can drop BEYOND_THE_CAP. (A
    // text-node filler makes this test pass even with the cap removed.)
    const pad = '<!--' + 'x'.repeat(MAX_HTML_CHARS) + '-->'
    const html = `<html><body><p>keep</p>${pad}<p>BEYOND_THE_CAP</p></body></html>`
    expect(html.length).toBeGreaterThan(MAX_HTML_CHARS)

    const out = extractTextFromHtml(html)
    expect(out).toContain('keep')
    expect(out).not.toContain('BEYOND_THE_CAP')
    // Sanity: the word cap is genuinely not the mechanism under test here.
    expect(out.split(/\s+/).length).toBeLessThan(MAX_POST_WORDS)
  })

  it('leaves a document under the cap byte-identical in output', () => {
    const html = '<html><body><p>Small post.</p></body></html>'
    expect(extractTextFromHtml(html)).toBe('Small post.')
  })

  it('never emits a lone high surrogate when the cut lands mid-pair', () => {
    // '\u{1F600}' is a surrogate pair (2 UTF-16 units). Build a body whose
    // MAX_HTML_CHARS boundary falls between the two halves.
    const head = '<html><body><p>'
    const pad = 'a'.repeat(MAX_HTML_CHARS - head.length - 1)
    const html = `${head}${pad}\u{1F600}</p></body></html>`

    const out = extractTextFromHtml(html)
    for (const unit of out) {
      const code = unit.charCodeAt(0)
      if (code >= 0xD800 && code <= 0xDBFF) {
        expect(unit.length).toBe(2) // paired, not orphaned
      }
    }
    expect(out).not.toContain('�')
  })

  it('exposes the same cap the wire schema enforces', () => {
    // Regression guard: html-text and SubstackPostSchema.bodyHtml must not
    // drift apart — both read MAX_HTML_CHARS from src/lib/limits.ts.
    expect(MAX_HTML_CHARS).toBe(500_000)
  })
})
