/**
 * fabricResourceGuard – the last stop for every resource Fabric loads on the
 * server.
 *
 * `fabric/node` draws images through a jsdom window. All image elements of
 * that window, whichever Fabric class creates them, get their bytes from its
 * one resource loader, so this is where the rule "only embedded images" is
 * enforced. toRenderableCanvas() already removes everything else beforehand;
 * this keeps the rule in force should a future Fabric version read an image
 * from somewhere that function does not know about.
 *
 * Import this module before rendering anything with `fabric/node`.
 */
import { getEnv } from "fabric/node";
import { inspectImageBytes, isEmbeddedImageUrl } from "./embeddedImage";

type FetchResource = (url: string, options?: unknown) => Promise<Buffer> | null;

const loader = (getEnv().window as unknown as { _resourceLoader?: { fetch?: FetchResource } })._resourceLoader;

// The loader is not a public API. If an update moves it, exports must fail
// instead of running without the guard.
if (typeof loader?.fetch !== "function") {
  throw new Error("fabricResourceGuard: the resource loader of fabric/node was not found");
}

const fetchEmbedded = loader.fetch.bind(loader) as FetchResource;

async function loadEmbeddedImage(url: string, options?: unknown): Promise<Buffer> {
  if (!isEmbeddedImageUrl(url)) throw new Error("Only embedded images can be rendered");
  const bytes = await fetchEmbedded(url, options);
  if (!bytes || !inspectImageBytes(bytes)) throw new Error("Unsupported or oversized image");
  return bytes;
}

loader.fetch = loadEmbeddedImage;
