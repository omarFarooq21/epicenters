import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('GitHub Pages and the build inputs agree on the open-source domain', () => {
  const host = 'preview.epicenterslabs.com'
  for (const [assets, html] of [['public', 'index.html'], ['docs', 'docs/index.html']]) {
    assert.equal(read(assets + '/CNAME').trim(), host)
    assert.ok(read(html).includes(`rel="canonical" href="https://${host}/"`))
    assert.ok(read(assets + '/robots.txt').includes(`Sitemap: https://${host}/sitemap.xml`))
    assert.ok(read(assets + '/sitemap.xml').includes(`<loc>https://${host}/</loc>`))
  }
})
