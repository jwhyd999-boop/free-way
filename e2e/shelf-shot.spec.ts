import { test } from '@playwright/test'

/* The shelf at its real size, then the same five icons at 4× (active + resting),
   cloned from the live DOM so the zoom shows the real shapes, not a redraw. */

test('screenshot: the shelf, real size and 4x', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/next.html#/tasks')
  await page.getByText('المهام').first().waitFor()

  const shelf = page.locator('.fw-shelf')
  await shelf.screenshot({ path: '/tmp/shelf-1x.png' })

  await page.evaluate(() => {
    const shelfEl = document.querySelector('.fw-shelf')!
    const icons = Array.from(shelfEl.querySelectorAll('a svg')) as SVGElement[]
    const box = document.createElement('div')
    box.id = 'fw-zoom'
    box.style.cssText =
      'position:fixed;inset:auto 0 auto 0;top:0;z-index:99999;background:#08090c;display:flex;gap:22px;justify-content:center;align-items:center;padding:26px 18px;'
    for (const icon of icons) {
      const clone = icon.cloneNode(true) as SVGElement
      clone.setAttribute('width', '104')
      clone.setAttribute('height', '104')
      box.appendChild(clone)
    }
    document.body.appendChild(box)
  })
  await page.locator('#fw-zoom').screenshot({ path: '/tmp/shelf-4x.png' })
})
