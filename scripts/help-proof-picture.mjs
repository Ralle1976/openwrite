/**
 * scripts/help-proof-picture.mjs — the evidence of a film in a screenshot
 *
 * The film checks of the help center proof (help-center-films.mjs) run in the
 * page; these two are about the screenshot that is left of them. A screenshot
 * is the proof a reader sees, so it is made after the browser drew what the
 * checks found, and it is read back.
 */
/**
 * Brings a film into view and waits until the browser presented one of its
 * frames there: a frame presented while the film was outside the view is not
 * in the picture yet, and a screenshot taken at once shows the empty box.
 * Returns where the film is in the page, for `showsPicture`.
 */
export async function showFilm(page, selector) {
  const film = page.locator(selector).first();
  await film.scrollIntoViewIfNeeded();
  await film.evaluate((video) => new Promise((done) => video.requestVideoFrameCallback(done)));
  await page.waitForTimeout(300);
  return film.boundingBox();
}

/**
 * Whether a screenshot shows the picture of the film that lies at `box` in
 * it. The proof reads its own evidence: a film that plays in the checks and
 * shows an empty box in the screenshot proves nothing. The picture of a film
 * differs from its left edge across most of its rows; an empty box, with
 * only the shade of the controls, is the same from left to right. The browser
 * reads the image, on a page of its own: the repository carries no decoder.
 */
export async function showsPicture(browser, png, box) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(
      async ({ url, box }) => {
        const image = new Image();
        await new Promise((done, fail) => {
          image.onload = done;
          image.onerror = fail;
          image.src = url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        // The band of a film above its caption and the shade of its controls.
        const left = Math.ceil(box.x + box.width * 0.05);
        const width = Math.floor(box.width * 0.9);
        const top = Math.ceil(box.y + box.height * 0.2);
        const height = Math.floor(box.height * 0.4);
        const { data } = context.getImageData(left, top, width, height);
        let varied = 0;
        for (let y = 0; y < height; y += 1) {
          let differing = 0;
          const first = y * width * 4;
          for (let x = 1; x < width; x += 1) {
            const at = first + x * 4;
            if (
              Math.abs(data[at] - data[first]) +
                Math.abs(data[at + 1] - data[first + 1]) +
                Math.abs(data[at + 2] - data[first + 2]) >
              36
            ) {
              differing += 1;
            }
          }
          if (differing > width * 0.02) varied += 1;
        }
        return varied >= height * 0.1;
      },
      { url: `data:image/png;base64,${png.toString('base64')}`, box },
    );
  } finally {
    await page.close();
  }
}
