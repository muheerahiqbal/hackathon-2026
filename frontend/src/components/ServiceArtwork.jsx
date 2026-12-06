import { useState } from "react";

export default function ServiceArtwork({ service, className, toneClass = "" }) {
  const [failedImageUrl, setFailedImageUrl] = useState("");
  const imageUrl = service?.imageUrl;
  const showImage = imageUrl && failedImageUrl !== imageUrl;

  return (
    <div className={`${className}${toneClass ? ` ${toneClass}` : ""}`}>
      {showImage ? (
        <img
          src={imageUrl}
          alt={service.name}
          loading="lazy"
          onError={() => setFailedImageUrl(imageUrl)}
          style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", borderRadius: "inherit" }}
        />
      ) : (
        <span aria-hidden="true">{service?.category?.slice(0, 2).toUpperCase()}</span>
      )}
    </div>
  );
}
