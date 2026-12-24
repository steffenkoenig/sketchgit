/**
 * styleNonce – lets a library insert `<style>` elements under our Content
 * Security Policy, which only allows those with the nonce of the page.
 */

let activeCalls = 0;

/** Runs `render` and gives the `<style>` elements created meanwhile the nonce of the page. */
export async function withStyleNonce<T>(render: () => Promise<T>): Promise<T> {
  const nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce;
  if (!nonce) return render();

  activeCalls += 1;
  // An own property hides the method of the prototype until it is deleted again.
  document.createElement = (tagName: string, options?: ElementCreationOptions) => {
    const element = Document.prototype.createElement.call(document, tagName, options);
    if (element instanceof HTMLStyleElement) element.nonce = nonce;
    return element;
  };
  try {
    return await render();
  } finally {
    activeCalls -= 1;
    if (activeCalls === 0) Reflect.deleteProperty(document, 'createElement');
  }
}
