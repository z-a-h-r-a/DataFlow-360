const IMAGE_BY_SLUG = {
  "aurora-wireless-headphones": "/images/products/aurora-wireless-headphones.jpg",
  "nimbus-mechanical-keyboard": "/images/products/nimbus-mechanical-keyboard.jpg",
  "pulse-smartwatch-2": "/images/products/pulse-smartwatch-2.webp",
  "volt-65w-gan-charger": "/images/products/volt-65w-gan-charger.jpg",
  "atlas-trail-jacket": "/images/products/atlas-trail-jacket.jpg",
  "everyday-canvas-sneakers": "/images/products/everyday-canvas-sneakers.jpg",
  "merino-crew-sweater": "/images/products/merino-crew-sweater.avif",
  "copper-pour-over-kettle": "/images/products/copper-pour-over-kettle.jpg",
  "cast-iron-skillet-12": "/images/products/cast-iron-skillet-12.webp",
  "linen-duvet-set": "/images/products/linen-duvet-set.jpg",
  "streaming-systems-handbook": "/images/products/streaming-systems-handbook.jpg",
  "designing-data-intensive-apps": "/images/products/designing-data-intensive-apps.jpg",
  "summit-yoga-mat": "/images/products/summit-yoga-mat.jpg",
  "ridge-30l-daypack": "/images/products/ridge-30l-daypack.jpg",
  "botanical-face-serum": "/images/products/botanical-face-serum.jpg",
  "mineral-sunscreen-spf50": "/images/products/mineral-sunscreen-spf50.jpg",
};

export function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function imageForName(name) {
  return IMAGE_BY_SLUG[slugify(name)] || "";
}

export function imageForProduct(product) {
  if (!product) return "";
  const url = product.image_url;
  if (url && !url.endsWith(".svg")) return url;
  return IMAGE_BY_SLUG[product.slug] || imageForName(product.name);
}
