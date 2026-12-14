import { useEffect, useState } from "react";
import { imageForName, imageForProduct } from "../productImages.js";

export default function ProductImage({
  product,
  name,
  src,
  className = "",
  alt,
  eager = false,
}) {
  const resolved = src || imageForProduct(product) || imageForName(name || product?.name);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  const label = alt || product?.name || name || "Product";
  const initials = label
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

  if (!resolved || failed) {
    return (
      <div className={`product-image placeholder ${className}`} aria-label={label} role="img">
        <span>{initials}</span>
      </div>
    );
  }

  return (
    <img
      className={`product-image ${className}`}
      src={resolved}
      alt={label}
      loading={eager ? "eager" : "lazy"}
      onError={() => setFailed(true)}
    />
  );
}
