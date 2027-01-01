import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshBasicMaterial } from "three";
import { contactShadowPixels } from "../math/contactShadow";

/** The owner releases both the material and its generated texture. */
export function createContactMaterial(opacity: number) {
  const size = 128;
  const texture = new DataTexture(contactShadowPixels(size), size, size);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  const material = new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    opacity,
    fog: false,
  });
  return { texture, material };
}
