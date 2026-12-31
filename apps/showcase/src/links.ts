/**
 * The Studio and the docs are published beside this app; a local server has only this app, and a build has no address.
 * The site begins where "/showcase/" does, however deep the page is: the page of Ask is one folder further down.
 */
const site = () => (typeof location !== "undefined" && location.protocol === "https:" ? `${location.origin}${location.pathname.split("/showcase/")[0]!.replace(/\/$/, "")}/` : "https://parergon.ostriumlabs.org/");
export const homeUrl = () => site();
export const studioUrl = () => `${site()}studio/`;
export const docsUrl = () => `${site()}docs/`;
