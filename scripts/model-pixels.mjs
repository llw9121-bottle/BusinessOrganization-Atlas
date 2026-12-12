export async function modelPixels(page, canvas = page.locator('#bridge-diagram canvas')) {
    const png = await canvas.screenshot();
    return page.evaluate(async data => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(image, 0, 0);
        const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
        let colored = 0, clipped = 0;
        for (let i = 0; i < pixels.length; i += 4) {
            if (Math.abs(pixels[i] - pixels[i + 2]) < 65) continue;
            colored++;
            const x = (i / 4) % image.width, y = Math.floor(i / 4 / image.width);
            if (!x || !y || x === image.width - 1 || y === image.height - 1) clipped++;
        }
        return { colored, clipped };
    }, png.toString("base64"));
}
