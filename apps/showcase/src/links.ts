/** The Studio and the docs are published beside this app; a local server has only this app, and a build has no address. */
const beside = (name: string) => (typeof location !== "undefined" && location.protocol === "https:" ? new URL(`../${name}/`, location.href.split("#")[0]).href : `https://parergon.ostriumlabs.org/${name}/`);
export const homeUrl = () => new URL("../", beside("docs")).href;
export const studioUrl = () => beside("studio");
export const docsUrl = () => beside("docs");
