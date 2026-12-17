import { isProjectJpeg, isProjectPhotoUrl } from "./photo";

const scale = 2;
const load = async (url: string): Promise<HTMLImageElement> => {
  const image = new Image();
  image.referrerPolicy = "no-referrer";
  image.src = url;
  await image.decode();
  return image;
};

/** A PNG made from an SVG must not contain references to external resources. */
async function embedPhotos(svg: SVGSVGElement): Promise<void> {
  for (const node of svg.querySelectorAll("image")) {
    const src = node.getAttribute("href") ?? "";
    try {
      if (isProjectJpeg(src)) {
        await load(src);
        continue;
      }
      const logo = src === "/brand/pvcfc-logo.png";
      if (!logo && !isProjectPhotoUrl(src)) throw new Error();
      const response = await fetch(src, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (!/^image\/(png|jpeg|webp|gif)$/i.test(blob.type) || blob.size > 25 * 1024 * 1024) throw new Error();
      const url = URL.createObjectURL(blob);
      try {
        const image = await load(url);
        const canvas = document.createElement("canvas");
        const ratio = Math.min(1, 1440 / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * ratio));
        canvas.height = Math.max(1, Math.round(image.height * ratio));
        const ctx = canvas.getContext("2d")!;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        node.setAttribute("href", canvas.toDataURL("image/png"));
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {
      const title = node.querySelector("title")?.textContent;
      throw new Error(title
        ? `Không thể nhúng ảnh “${title}”. Hãy chọn ảnh từ máy ở mục 7 hoặc dùng link ảnh cho phép tải từ web rồi gửi lại.`
        : "Không tải được logo hoặc ảnh dự án. Kiểm tra kết nối và thử lại.");
    }
  }
}

// Encode one continuous PNG stream in strips so even very long reports fit a mobile canvas.
const uint32 = (value: number): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
};

function chunk(type: string, data: Uint8Array<ArrayBuffer>): Blob {
  const name = new TextEncoder().encode(type);
  let crc = 0xffffffff;
  for (const bytes of [name,data]) {
    for (const b of bytes) {
      crc ^= b;
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return new Blob([uint32(data.length),name,data,uint32(~crc)]);
}

async function renderStrip(svg: SVGSVGElement, ctx: CanvasRenderingContext2D, y: number, rows: number) {
  const width = ctx.canvas.width;
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(rows));
  svg.setAttribute("viewBox", `0 ${y / scale} ${width / scale} ${rows / scale}`);
  const xml = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = await load(url);
    ctx.drawImage(image, 0, 0);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function reportPng(source: SVGSVGElement): Promise<Blob> {
  const svg = source.cloneNode(true) as SVGSVGElement;
  await embedPhotos(svg);
  const width = svg.viewBox.baseVal.width * scale;
  const height = svg.viewBox.baseVal.height * scale;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  const native = width * height <= 15_000_000 || typeof CompressionStream === "undefined";
  canvas.height = native ? height : 1024;
  const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: !native });
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ tạo ảnh.");
  if (native) {
    await renderStrip(svg,ctx,0,height);
    return new Promise((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) :
      reject(new Error("Báo cáo dài. Hãy mở bằng Chrome phiên bản mới để xuất ảnh.")), "image/png"));
  }

  // PNG 8-bit RGBA, filter type 0 (no predictor) at the beginning of each scanline.
  const stride = width * 4;
  let y = 0;
  const raster = new ReadableStream<Uint8Array<ArrayBuffer>>({
    async pull(controller) {
      const rows = Math.min(canvas.height, height - y);
      await renderStrip(svg, ctx, y, rows);
      const pixels = ctx.getImageData(0, 0, width, rows).data;
      const bytes = new Uint8Array((stride + 1) * rows);
      for (let r = 0; r < rows; r++) {
        bytes.set(pixels.subarray(r * stride, (r + 1) * stride), r * (stride + 1) + 1);
      }
      controller.enqueue(bytes);
      y += rows;
      if (y === height) controller.close();
    }
  });
  const deflated = raster.pipeThrough(new CompressionStream("deflate"));
  const compressed = new Uint8Array(await new Response(deflated).arrayBuffer());
  const header = new Uint8Array([...uint32(width), ...uint32(height), 8, 6, 0, 0, 0]);
  return new Blob([
    new Uint8Array([137,80,78,71,13,10,26,10]),
    chunk("IHDR",header), chunk("IDAT",compressed), chunk("IEND",new Uint8Array())
  ], {type: "image/png"});
}
